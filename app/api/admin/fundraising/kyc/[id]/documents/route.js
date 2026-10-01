import { NextResponse } from "next/server";
import { appendFundraisingAuditLog, getFundraisingKycDocument, requireFundraisingAdminRole } from "@/modules/fundraising";
import { signKycDocumentDownload } from "@/lib/kycStorage";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const admin = await requireFundraisingAdminRole(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  const { id } = await params;
  const kind = new URL(request.url).searchParams.get("kind") || "";
  const storageKey = await getFundraisingKycDocument(id, kind);
  if (!storageKey) return NextResponse.json({ error: "KYC document not found" }, { status: 404 });
  const signedUrl = await signKycDocumentDownload(storageKey, `${id}-${kind}`);
  await appendFundraisingAuditLog({ actorId: admin.userId, action: "KYC_DOCUMENT_ACCESSED", entity: { type: "KYC_SUBMISSION", id }, after: { kind } });
  return NextResponse.redirect(signedUrl, { headers: { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer" } });
}