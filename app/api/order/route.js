import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const allowedPaymentMethods = ["STRIPE", "PAYPAL", "CREDIT_CARD", "MPESA"];

const isValidItem = (item) => {
  if (!item || typeof item !== 'object') return false;
  const { productId, quantity } = item;
  if (typeof productId !== 'string' || !productId.trim()) return false;
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0 || qty > 100) return false;
  return true;
};

export async function POST(request) {
  try {
    const { userId } = getAuth(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { items, paymentMethod, deliveryType, pickupLocation, eventLocation, eventDate, buyerNotes } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Invalid items" }, { status: 400 });
    }

    const sanitizedItems = items.filter(isValidItem);
    if (sanitizedItems.length === 0) {
      return NextResponse.json({ error: "No valid items" }, { status: 400 });
    }

    const productIds = sanitizedItems.map(item => item.productId.trim());
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, isAvailable: true },
      select: { id: true, price: true, type: true, maxCapacity: true, name: true, storeId: true }
    });

    if (products.length !== productIds.length) {
      return NextResponse.json({ error: "One or more products are unavailable or invalid" }, { status: 400 });
    }

    for (const item of sanitizedItems) {
      const product = products.find(p => p.id === item.productId);
      if (!product) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
      if (product.type === "IN_PERSON_SESSION") {
        const maxCapacity = Number(product.maxCapacity) || 0;
        const ticketsSold = Number(product.ticketsSold) || 0;
        if (maxCapacity <= 0) {
          return NextResponse.json({ error: `Product "${product.name}" is not configured for ticket sales` }, { status: 400 });
        }
        const availableTickets = maxCapacity - ticketsSold;
        if (availableTickets < item.quantity) {
          return NextResponse.json({ error: `Not enough tickets available for "${product.name}". Only ${availableTickets} tickets left.` }, { status: 400 });
        }
      }
    }

    const total = sanitizedItems.reduce((sum, item) => {
      const product = products.find(p => p.id === item.productId);
      return sum + (Number(product?.price) || 0) * item.quantity;
    }, 0);

    if (total <= 0) {
      return NextResponse.json({ error: "Invalid order total" }, { status: 400 });
    }

    const ordersByStore = {};
    sanitizedItems.forEach(item => {
      const product = products.find(p => p.id === item.productId);
      if (!product?.storeId) return;
      if (!ordersByStore[product.storeId]) ordersByStore[product.storeId] = [];
      ordersByStore[product.storeId].push({
        productId: item.productId,
        quantity: item.quantity,
        price: Number(product.price)
      });
    });

    if (Object.keys(ordersByStore).length === 0) {
      return NextResponse.json({ error: "No valid items" }, { status: 400 });
    }

    const createdOrders = [];
    for (const storeId of Object.keys(ordersByStore)) {
      const orderItems = ordersByStore[storeId];
      const orderTotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

      const order = await prisma.order.create({
        data: {
          userId,
          storeId,
          total: orderTotal,
          paymentMethod: allowedPaymentMethods.includes(paymentMethod) ? paymentMethod : "STRIPE",
          deliveryType,
          pickupLocation,
          eventLocation,
          eventDate: eventDate ? new Date(eventDate) : undefined,
          buyerNotes,
          orderItems: {
            create: orderItems.map(item => ({
              productId: item.productId,
              quantity: item.quantity,
              price: item.price
            }))
          }
        },
        include: { orderItems: true }
      });

      for (const item of orderItems) {
        const product = products.find(p => p.id === item.productId);
        if (product && product.type === "IN_PERSON_SESSION" && Number(product.maxCapacity) > 0) {
          await prisma.product.update({
            where: { id: product.id },
            data: { ticketsSold: { increment: item.quantity } }
          });
        }
      }

      createdOrders.push(order);
    }

    await prisma.user.update({
      where: { id: userId },
      data: { cart: "{}" }
    });

    return NextResponse.json({ message: "Orders created successfully", orders: createdOrders }, { status: 201 });
  } catch (error) {
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}