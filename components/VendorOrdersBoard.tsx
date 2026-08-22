'use client';

import { buildWhatsAppLink } from '@/lib/whatsapp-link';

export default function VendorOrdersBoard({ orders = [] }: { orders?: Array<any> }) {
  return (
    <div className="space-y-4">
      {orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">
          No incoming vendor orders.
        </div>
      ) : (
        orders.map((order) => {
          const phone = order.vendor?.whatsappNumber || order.vendor?.phoneNumber;
          const whatsappLink = phone ? buildWhatsAppLink(phone, `New order for ${order.serviceName}. Client: ${order.client?.name || 'customer'}. Notes: ${order.notes || 'None'}`) : null;

          return (
            <div key={order.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{order.serviceName}</p>
                  <p className="text-xs text-slate-500">Client: {order.client?.name || 'Customer'} · Status: {order.status}</p>
                </div>

                {whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100"
                  >
                    Open WhatsApp Order Brief
                  </a>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
