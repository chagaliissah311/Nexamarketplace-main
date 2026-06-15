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
    const { userId } = await getAuth(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 🛡️ ALIGNMENT GUARD: Prevent Admin/Store-Owner account from making self-purchases
    const checkingUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    const body = await request.json();
    const {
      items,
      paymentMethod,
      deliveryType,
      pickupLocation,
      eventLocation,
      eventDate,
      buyerNotes,
      checkoutRequestId,
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Invalid items" }, { status: 400 });
    }

    const sanitizedItems = items
      .map((item) => ({
        productId: String(item.productId).trim(),
        quantity: Number(item.quantity),
      }))
      .filter(isValidItem);

    if (sanitizedItems.length === 0) {
      return NextResponse.json({ error: "No valid items" }, { status: 400 });
    }

    const productIds = sanitizedItems.map((item) => item.productId);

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

    if (products.length !== productIds.length) {
      return NextResponse.json(
        { error: "One or more products are unavailable or invalid" },
        { status: 400 }
      );
    }

    // Pre-fetch store owners so the guard below compares the correct fields
    const storeIds = [...new Set(products.map((p) => p.storeId))];
    const storeOwners = await prisma.store.findMany({
      where: { id: { in: storeIds } },
      select: { id: true, userId: true },
    });
    const storeOwnerMap = Object.fromEntries(storeOwners.map((s) => [s.id, s.userId]));

    const createdOrders = [];
    const ticketUpdates = [];

    for (const item of sanitizedItems) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }

      const storeOwnerId = storeOwnerMap[product.storeId];
      if (checkingUser?.role === "ADMIN" || storeOwnerId === userId) {
        return NextResponse.json(
          { error: "Order Blocked: System detected an administrative account or store owner attempting to checkout inventory. Please use a distinct customer account to test buyer checkout paths." },
          { status: 403 }
        );
      }

      // 🔎 Validate IN_PERSON_SESSION capacity
      if (product.type === "IN_PERSON_SESSION") {
        const maxCapacity = Number(product.maxCapacity) || 0;
        const ticketsSold = Number(product.ticketsSold) || 0;
        const availableTickets = maxCapacity - ticketsSold;

        if (maxCapacity <= 0) {
          return NextResponse.json(
            { error: `Product "${product.name}" is not configured for ticket sales` },
            { status: 400 }
          );
        }
        if (availableTickets < item.quantity) {
          return NextResponse.json(
            { error: `Not enough tickets available for "${product.name}". Only ${availableTickets} left.` },
            { status: 400 }
          );
        }
        
        ticketUpdates.push(
          prisma.product.update({
            where: { id: product.id },
            data: { ticketsSold: { increment: item.quantity } },
          })
        );
      }

      // ✅ Validate storeId for all products
      if (!product.storeId) {
        return NextResponse.json(
          { error: `Product "${product.name}" is missing storeId and cannot be ordered.` },
          { status: 400 }
        );
      }

      // Create order safely
      const order = await prisma.order.create({
        data: {
          userId,
          storeId: product.storeId,
          total: (Number(product.price) || 0) * item.quantity,
          paymentMethod: allowedPaymentMethods.includes(paymentMethod) ? paymentMethod : "STRIPE",
          checkoutRequestId: checkoutRequestId || undefined,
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
                price: product.price,
              },
            ],
          },
        },
        include: { orderItems: true },
      });
      createdOrders.push(order);
    }

    if (createdOrders.length > 0) {
      const batchTransactions = [
        prisma.user.update({
          where: { id: userId },
          data: { cart: "{}" },
        }),
        ...ticketUpdates
      ];

      await prisma.$transaction(batchTransactions);
    }

    return NextResponse.json(
      { message: "Orders created successfully", orders: createdOrders },
      { status: 201 }
    );
  } catch (error) {
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}