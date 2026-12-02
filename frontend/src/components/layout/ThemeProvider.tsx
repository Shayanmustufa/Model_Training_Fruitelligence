"use client";

import * as React from "react";

export type ThemeName = "orchard" | "orchard-dark";
const STORAGE_KEY = "fruitelligence_theme";
const CHANGE_EVENT = "fruitelligence-theme-change";

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  toggle: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);
const getServerSnapshot = (): ThemeName => "orchard-dark";
const getSnapshot = (): ThemeName => document.documentElement.dataset.theme === "orchard" ? "orchard" : "orchard-dark";

function applyTheme(theme: ThemeName) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === "orchard-dark" ? "dark" : "light";
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      applyTheme(event.newValue === "orchard" ? "orchard" : "orchard-dark");
    }
  };
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setTheme = React.useCallback((next: ThemeName) => {
    applyTheme(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* Theme remains usable without storage. */ }
  }, []);
  const toggle = React.useCallback(() => {
    setTheme(getSnapshot() === "orchard" ? "orchard-dark" : "orchard");
  }, [setTheme]);
  return <ThemeContext.Provider value={{ theme, setTheme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = React.useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
