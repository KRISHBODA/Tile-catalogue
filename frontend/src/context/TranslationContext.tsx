"use client";

import React, { createContext, useContext, useState, useMemo, ReactNode } from "react";
import { en, Locale, translations, TranslationKey } from "../translations";

interface TranslationContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey | string, params?: Record<string, string | number>) => string;
}

const TranslationContext = createContext<TranslationContextType | undefined>(undefined);

export function TranslationProvider({
  children,
  defaultLocale = "en",
}: {
  children: ReactNode;
  defaultLocale?: Locale;
}) {
  const [locale, setLocale] = useState<Locale>(defaultLocale);

  const value = useMemo(() => {
    const currentDict = translations[locale] || en;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lookup = (path: string): any => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let found: any = currentDict;
      for (const k of path.split(".")) {
        if (found && typeof found === "object" && k in found) found = found[k];
        else return undefined;
      }
      return found;
    };

    const t = (key: TranslationKey | string, params?: Record<string, string | number>): string => {
      // A text with a count can have a "_one" version for exactly 1, e.g. "pageCount_one": "{count} page".
      const single = params?.count === 1 ? lookup(`${key}_one`) : undefined;
      const result = typeof single === "string" ? single : lookup(key);
      if (result === undefined) return key; // fallback to key itself if not found

      if (typeof result !== "string") {
        return key;
      }

      // Replace template params e.g. {count}
      if (params) {
        return Object.entries(params).reduce(
          (acc, [paramKey, paramValue]) =>
            acc.replace(new RegExp(`\\{${paramKey}\\}`, "g"), String(paramValue)),
          result
        );
      }

      return result;
    };

    return {
      locale,
      setLocale,
      t,
    };
  }, [locale]);

  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
}

export function useTranslation(): TranslationContextType {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error("useTranslation must be used within a TranslationProvider");
  }
  return context;
}
