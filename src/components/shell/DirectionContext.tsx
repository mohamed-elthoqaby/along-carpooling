"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Dictionary, Language, translations } from "@/lib/i18n";

export type Direction = "ltr" | "rtl";

interface DirectionContextValue {
  dir: Direction;
  lang: Language;
  isRTL: boolean;
  t: Dictionary;
  toggleDirection: () => void;
  setDirection: (next: Direction) => void;
  setLanguage: (next: Language) => void;
}

const DirectionContext = createContext<DirectionContextValue>({
  dir: "rtl",
  lang: "ar",
  isRTL: true,
  t: translations.ar,
  toggleDirection: () => {},
  setDirection: () => {},
  setLanguage: () => {},
});

export function DirectionProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("ar");

  const dir: Direction = lang === "ar" ? "rtl" : "ltr";
  const isRTL = dir === "rtl";

  useEffect(() => {
    const savedLang = window.localStorage.getItem("along_lang");
    const savedDir = window.localStorage.getItem("along_dir");

    let initialLang: Language = "ar";
    if (savedLang === "ar" || savedLang === "en") {
      initialLang = savedLang;
    } else if (savedDir === "ltr") {
      initialLang = "en";
    } else if (savedDir === "rtl") {
      initialLang = "ar";
    }

    setLangState(initialLang);
    const nextDir: Direction = initialLang === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = nextDir;
    document.documentElement.lang = initialLang;
  }, []);

  function setLanguage(next: Language) {
    const nextDir: Direction = next === "ar" ? "rtl" : "ltr";
    setLangState(next);
    window.localStorage.setItem("along_lang", next);
    window.localStorage.setItem("along_dir", nextDir);
    document.documentElement.dir = nextDir;
    document.documentElement.lang = next;
  }

  function setDirection(next: Direction) {
    setLanguage(next === "rtl" ? "ar" : "en");
  }

  function toggleDirection() {
    setLanguage(lang === "ar" ? "en" : "ar");
  }

  return (
    <DirectionContext.Provider
      value={{
        dir,
        lang,
        isRTL,
        t: translations[lang],
        toggleDirection,
        setDirection,
        setLanguage,
      }}
    >
      {children}
    </DirectionContext.Provider>
  );
}

export function useDirection() {
  return useContext(DirectionContext);
}
