'use client';

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { translateFundraising } from "@/lib/fundraisingMessages";

const PreferencesContext = createContext(null);

export function FundraisingPreferencesProvider({ children, initialLocale = "en", initialTheme = "light" }) {
  const [locale, setLocale] = useState(initialLocale);
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    try {
      const savedLocale = window.localStorage.getItem("fundraising-locale");
      const savedTheme = window.localStorage.getItem("fundraising-theme");
      if (savedLocale === "en" || savedLocale === "sw") setLocale(savedLocale);
      if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
    } catch {
      // Cookies preserve the server-rendered preference if storage is blocked.
    }
  }, []);

  useEffect(() => {
    document.cookie = `fundraising_locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.cookie = `fundraising_theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.dataset.fundraisingLocale = locale;
    document.documentElement.dataset.fundraisingTheme = theme;
    try {
      window.localStorage.setItem("fundraising-locale", locale);
      window.localStorage.setItem("fundraising-theme", theme);
    } catch {
      // Preferences remain active for this page view.
    }
  }, [locale, theme]);

  const value = {
    locale,
    theme,
    t: (key, values) => translateFundraising(locale, key, values),
    setLocale,
    setTheme,
  };

  return <PreferencesContext.Provider value={value}><div className="fundraising-theme" data-theme={theme}>{children}</div></PreferencesContext.Provider>;
}

export function useFundraisingPreferences() {
  return useContext(PreferencesContext) || { locale: "en", theme: "light", t: (key) => key, setLocale() {}, setTheme() {} };
}

export function FundraisingPreferenceControls() {
  const router = useRouter();
  const { locale, theme, t, setLocale, setTheme } = useFundraisingPreferences();
  function chooseLocale(nextLocale) {
    document.cookie = `fundraising_locale=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;
    window.localStorage.setItem("fundraising-locale", nextLocale);
    setLocale(nextLocale);
    router.refresh();
  }
  return <div className="flex items-center gap-2" aria-label="Fundraising preferences">
    <div className="inline-flex rounded border border-slate-300 bg-white p-0.5" role="group" aria-label={t("languageLabel")}>
      <button type="button" aria-pressed={locale === "en"} onClick={() => chooseLocale("en")} className="min-h-8 rounded px-2 text-xs font-semibold aria-pressed:bg-slate-900 aria-pressed:text-white">EN</button>
      <button type="button" aria-pressed={locale === "sw"} onClick={() => chooseLocale("sw")} className="min-h-8 rounded px-2 text-xs font-semibold aria-pressed:bg-slate-900 aria-pressed:text-white">SW</button>
    </div>
    <button type="button" aria-label={theme === "dark" ? t("lightMode") : t("darkMode")} title={theme === "dark" ? t("lightMode") : t("darkMode")} onClick={() => { const nextTheme = theme === "dark" ? "light" : "dark"; document.cookie = `fundraising_theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`; setTheme(nextTheme); }} className="grid size-9 place-items-center rounded border border-slate-300 bg-white text-slate-800">
      {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  </div>;
}