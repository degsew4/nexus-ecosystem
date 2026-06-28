import { createContext, useContext, useEffect, useState, useMemo } from "react";

export const THEMES = [
  { id: "neon", label: "Neon", he: "ניאון", swatch: "#22d3ee" },
  { id: "matrix", label: "Matrix", he: "מטריקס", swatch: "#22c55e" },
  { id: "synthwave", label: "Synthwave", he: "סינת'וייב", swatch: "#e879f9" },
  { id: "amber", label: "Amber HUD", he: "ענבר", swatch: "#f59e0b" },
  { id: "light", label: "Light", he: "בהיר", swatch: "#0ea5e9" },
];

export const FONTS = [
  { id: "Rajdhani", label: "Rajdhani" },
  { id: "Orbitron", label: "Orbitron" },
  { id: "'Share Tech Mono'", label: "Share Tech Mono" },
  { id: "'IBM Plex Mono'", label: "IBM Plex Mono" },
  { id: "'Noto Sans Ethiopic'", label: "Noto Sans Ethiopic" },
];

export const SIZES = [
  { id: "small", label: "ትንሽ / קטן" },
  { id: "normal", label: "መካከለኛ / רגיל" },
  { id: "large", label: "ትልቅ / גדול" },
];

const SettingsContext = createContext(null);
export const useSettings = () => useContext(SettingsContext);

const read = (k, d) => localStorage.getItem(k) || d;

export function SettingsProvider({ children }) {
  const [theme, setThemeState] = useState(() => read("ayine.theme", "neon"));
  const [font, setFontState] = useState(() => read("ayine.font", "Rajdhani"));
  const [size, setSizeState] = useState(() => read("ayine.size", "normal"));

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ayine.theme", theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.style.setProperty("--app-font", font);
    localStorage.setItem("ayine.font", font);
  }, [font]);
  useEffect(() => {
    document.documentElement.setAttribute("data-size", size);
    localStorage.setItem("ayine.size", size);
  }, [size]);

  const value = useMemo(
    () => ({ theme, font, size, setTheme: setThemeState, setFont: setFontState, setSize: setSizeState }),
    [theme, font, size]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}
