import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getFundraisingAdminRole } from "@/modules/fundraising";
import { FundraisingPreferenceControls, FundraisingPreferencesProvider } from "@/components/fundraising/FundraisingPreferences";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";

export const dynamic = "force-dynamic";

export default async function FundraisingAdminLayout({ children }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const role = await getFundraisingAdminRole(userId);
  if (!role) redirect("/");
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const theme = (await cookies()).get("fundraising_theme")?.value === "dark" ? "dark" : "light";
  const messages = getFundraisingMessages(locale);

  return (
    <FundraisingPreferencesProvider initialLocale={locale} initialTheme={theme}><main className="min-h-screen bg-[#f7f8f4] px-4 py-6 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">NexaAfriqa · Trust &amp; Safety</p><h1 className="mt-1 text-2xl font-bold">{messages.fundraising} administration</h1></div>
          <div className="flex items-center gap-3"><span className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold capitalize text-white">{role.replaceAll("_", " ")}</span><FundraisingPreferenceControls /></div>
        </header>
        <nav aria-label="Fundraising administration" className="mb-6 flex flex-wrap gap-2">
          {["finance", "super_admin"].includes(role) && <><Link href="/fundraising-admin/payouts" className="rounded-lg border bg-white px-4 py-2 font-semibold">Payouts</Link><Link href="/fundraising-admin/disputes" className="rounded-lg border bg-white px-4 py-2 font-semibold">Disputes</Link><Link href="/fundraising-admin/reports" className="rounded-lg border bg-white px-4 py-2 font-semibold">Reports</Link></>}
          {[...(role === "finance" ? [] : [["Campaign queue", "/fundraising-admin"]]), ["Creator KYC", "/fundraising-admin/kyc"], ...(role === "super_admin" ? [["Staff access", "/fundraising-admin/access"]] : [])].map(([label, href]) => (
            <Link key={href} href={href} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:border-emerald-700 hover:text-emerald-900">{label}</Link>
          ))}
          <Link href="/admin" className="ml-auto inline-flex min-h-10 items-center text-sm font-semibold text-slate-500 hover:text-slate-900">Marketplace admin</Link>
        </nav>
        {children}
      </div>
    </main></FundraisingPreferencesProvider>
  );
}
