import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const allowedPaymentMethods = ["STRIPE", "PAYPAL", "CREDIT_CARD", "MPESA"];

const isValidItem = (item) => {
  if (!item || typeof item !== "object") return false;
  const { productId, quantity } = item;
  if (typeof productId !== "string" || !productId.trim()) return false;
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
    console.log("Incoming order body:", body);

    const {
      items,
      paymentMethod,
      deliveryType,
      pickupLocation,
      eventLocation,
      eventDate,
      buyerNotes,
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      console.warn("Invalid items array:", items);
      return NextResponse.json({ error: "Invalid items" }, { status: 400 });
    }

    const sanitizedItems = items
      .map((item) => ({
        productId: String(item.productId).trim(),
        quantity: Number(item.quantity),
      }))
      .filter(isValidItem);

    console.log("Sanitized items:", sanitizedItems);

    if (sanitizedItems.length === 0) {
      console.warn("No valid items after sanitization");
      return NextResponse.json({ error: "No valid items" }, { status: 400 });
    }

    const productIds = sanitizedItems.map((item) => item.productId);
    console.log("Product IDs:", productIds);

    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, isAvailable: true },
      select: {
        id: true,
        price: true,
        type: true,
        maxCapacity: true,
        name: true,
        storeId: true,
        ticketsSold: true,
      },
    });

    console.log("Products found:", products);

    if (products.length !== productIds.length) {
      console.warn("Product mismatch: expected vs found", {
        expected: productIds.length,
        found: products.length,
      });
      return NextResponse.json(
        { error: "One or more products are unavailable or invalid" },
        { status: 400 }
      );
    }

    const createdOrders = [];

    for (const item of sanitizedItems) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) {
        console.warn("Product not found:", item.productId);
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }

      if (product.type === "IN_PERSON_SESSION") {
        const maxCapacity = Number(product.maxCapacity) || 0;
        const ticketsSold = Number(product.ticketsSold) || 0;
        const availableTickets = maxCapacity - ticketsSold;

        console.log("Ticket check:", {
          product: product.name,
          maxCapacity,
          ticketsSold,
          availableTickets,
          requested: item.quantity,
        });

        if (maxCapacity <= 0) {
          return NextResponse.json(
            { error: `Product "${product.name}" is not configured for ticket sales` },
            { status: 400 }
          );
        }
        if (availableTickets < item.quantity) {
          return NextResponse.json(
            {
              error: `Not enough tickets available for "${product.name}". Only ${availableTickets} tickets left.`,
            },
            { status: 400 }
          );
        }
      }

      if (product.storeId) {
        const order = await prisma.order.create({
          data: {
            userId,
            storeId: product.storeId,
            total: (Number(product.price) || 0) * item.quantity,
            paymentMethod: allowedPaymentMethods.includes(paymentMethod)
              ? paymentMethod
              : "STRIPE",
            deliveryType,
            pickupLocation,
            eventLocation,
            eventDate: eventDate ? new Date(eventDate) : undefined,
            buyerNotes,
            orderItems: {
              create: [
                {
                  productId: item.productId,
                  quantity: item.quantity,
                  price: product.price, // trusted DB price
                },
              ],
            },
          },
          include: { orderItems: true },
        });
        createdOrders.push(order);
      }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { cart: "{}" },
    });

    return NextResponse.json(
      { message: "Orders created successfully", orders: createdOrders },
      { status: 201 }
    );
  } catch (error) {
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
