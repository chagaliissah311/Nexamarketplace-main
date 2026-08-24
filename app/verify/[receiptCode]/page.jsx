import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { receiptCode } = await params;
  return { title: `Verify receipt ${receiptCode} | Nexa Marketplace` };
}

export default async function VerifyReceiptPage({ params }) {
  const { receiptCode } = await params;
  const order = await prisma.order.findUnique({
    where: { invoiceCode: receiptCode },
    select: {
      invoiceCode: true,
      invoiceNumber: true,
      isPaid: true,
      total: true,
      generatedAt: true,
      store: { select: { name: true } },
      orderItems: {
        select: { product: { select: { name: true } }, quantity: true, price: true },
      },
    },
  });

  if (!order) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center px-6">
        <section className="w-full rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <h1 className="text-xl font-semibold text-red-800">Receipt not found</h1>
          <p className="mt-2 text-sm text-red-700">This receipt code is not registered with Nexa Marketplace.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16">
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className={`text-sm font-semibold uppercase tracking-wider ${order.isPaid ? "text-green-600" : "text-amber-600"}`}>
          {order.isPaid ? "Verified payment" : "Payment pending"}
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Nexa Marketplace receipt</h1>
        <dl className="mt-6 space-y-3 text-sm text-slate-600">
          <div className="flex justify-between gap-4"><dt>Receipt code</dt><dd className="font-medium text-slate-900">{order.invoiceCode}</dd></div>
          <div className="flex justify-between gap-4"><dt>Receipt number</dt><dd className="font-medium text-slate-900">{order.invoiceNumber || "N/A"}</dd></div>
          <div className="flex justify-between gap-4"><dt>Seller</dt><dd className="font-medium text-slate-900">{order.store?.name || "Nexa Marketplace"}</dd></div>
          <div className="flex justify-between gap-4"><dt>Total</dt><dd className="font-medium text-slate-900">KES {Number(order.total || 0).toLocaleString()}</dd></div>
          <div className="flex justify-between gap-4"><dt>Date</dt><dd className="font-medium text-slate-900">{order.generatedAt ? new Date(order.generatedAt).toLocaleDateString("en-GB") : "N/A"}</dd></div>
        </dl>
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Items</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {order.orderItems.map((item, index) => <li key={index}>{item.product?.name || "Item"} x {item.quantity}</li>)}
          </ul>
        </div>
      </section>
    </main>
  );
}
