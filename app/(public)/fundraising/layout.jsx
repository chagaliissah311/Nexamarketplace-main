import Link from "next/link";
import { cookies } from "next/headers";
import { FundraisingPreferenceControls, FundraisingPreferencesProvider } from "@/components/fundraising/FundraisingPreferences";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";

export default async function FundraisingLayout({ children }) {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const theme = (await cookies()).get("fundraising_theme")?.value === "dark" ? "dark" : "light";
  const messages = getFundraisingMessages(locale);
  return <FundraisingPreferencesProvider initialLocale={locale} initialTheme={theme}>
    <header className="fundraising-theme-header flex min-h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8">
      <Link href="/fundraising" className="text-sm font-bold text-emerald-900">{messages.fundraising}</Link>
      <FundraisingPreferenceControls />
    </header>
    {children}
  </FundraisingPreferencesProvider>;
}