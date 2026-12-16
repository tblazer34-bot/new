// App language (English or Arabic). English text is the key: t("Save") returns the Arabic
// entry from i18n-ar.ts when Arabic is chosen, and the text itself otherwise.
import { useMemo, useSyncExternalStore } from "react";
import { format } from "date-fns";
import { ar as arabicDates } from "date-fns/locale/ar";
import { ar } from "./i18n-ar";

export type Lang = "en" | "ar";
export type Vars = Record<string, string | number>;
export type Translate = (text: string, vars?: Vars) => string;

const STORAGE_KEY = "stockroom-language";
const listeners = new Set<() => void>();
let chosen: Lang | undefined;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

export function translate(lang: Lang, text: string, vars?: Vars): string {
  return fill(lang === "ar" ? (ar[text] ?? text) : text, vars);
}

/** Leaves the text in English; the default for wording that is also saved or exported. */
export const english: Translate = (text, vars) => fill(text, vars);

export function currentLang(): Lang {
  if (typeof window === "undefined") return "en";
  if (chosen === undefined) {
    try {
      chosen = window.localStorage.getItem(STORAGE_KEY) === "ar" ? "ar" : "en";
    } catch {
      chosen = "en";
    }
  }
  return chosen;
}

export function setLang(next: Lang) {
  chosen = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage can be blocked; the choice then lasts until the page is reloaded.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** The server always renders English; the saved choice applies right after the page loads. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, currentLang, () => "en");
}

export function useT(): Translate {
  const lang = useLang();
  return useMemo<Translate>(() => (text, vars) => translate(lang, text, vars), [lang]);
}

/** For code outside components (error messages, toasts from hooks). Browser only. */
export const tNow: Translate = (text, vars) => translate(currentLang(), text, vars);

export function formatDate(date: Date, pattern: string): string {
  return currentLang() === "ar" ? format(date, pattern, { locale: arabicDates }) : format(date, pattern);
}
