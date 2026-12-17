'use client';

import React, { createContext, useContext, useEffect, useState, useTransition } from 'react';

export type Theme = 'dark' | 'light';
export type ThemePalette = 'atelier' | 'emerald' | 'amethyst' | 'forge';

export interface ThemePaletteMeta {
  id: ThemePalette;
  name: string;
  tagline: string;
  swatch: string;
  secondarySwatch: string;
  lightSurface: string;
  darkSurface: string;
}

export const THEME_PALETTES: ReadonlyArray<ThemePaletteMeta> = [
  {
    id: 'atelier',
    name: 'Sapphire Atelier',
    tagline: 'Cobalt indigo & porcelain glass',
    swatch: '#4f46e5',
    secondarySwatch: '#818cf8',
    lightSurface: '#f5f7fc',
    darkSurface: '#060913',
  },
  {
    id: 'emerald',
    name: 'Mercury Emerald',
    tagline: 'Institutional emerald & warm ivory',
    swatch: '#059669',
    secondarySwatch: '#34d399',
    lightSurface: '#f4f7f5',
    darkSurface: '#060d0b',
  },
  {
    id: 'amethyst',
    name: 'Prism Velvet',
    tagline: 'Royal violet & studio obsidian',
    swatch: '#7c3aed',
    secondarySwatch: '#a78bfa',
    lightSurface: '#f7f6fb',
    darkSurface: '#090711',
  },
  {
    id: 'forge',
    name: 'GigaFlow Forge',
    tagline: 'Classic burnt orange & charcoal',
    swatch: '#fc6c00',
    secondarySwatch: '#ff9d47',
    lightSurface: '#f8fafc',
    darkSurface: '#0a0a0a',
  },
];

export const DEFAULT_PALETTE: ThemePalette = 'atelier';

function isValidPalette(val: string | null): val is ThemePalette {
  return val === 'atelier' || val === 'emerald' || val === 'amethyst' || val === 'forge';
}

interface ThemeContextType {
  theme: Theme;
  palette: ThemePalette;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setPalette: (palette: ThemePalette) => void;
  isMounted: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  const [palette, setPaletteState] = useState<ThemePalette>(DEFAULT_PALETTE);
  const [isMounted, setIsMounted] = useState(false);
  const [, startTransition] = useTransition();

  const applyTheme = (targetTheme: Theme, targetPalette: ThemePalette) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (targetTheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    root.setAttribute('data-palette', targetPalette);
  };

  useEffect(() => {
    setIsMounted(true);
    try {
      const storedTheme = localStorage.getItem('theme') as Theme | null;
      const storedPalette = localStorage.getItem('themePalette');
      const initialTheme: Theme = storedTheme === 'dark' ? 'dark' : 'light';
      const initialPalette: ThemePalette = isValidPalette(storedPalette)
        ? storedPalette
        : DEFAULT_PALETTE;
      setThemeState(initialTheme);
      setPaletteState(initialPalette);
      applyTheme(initialTheme, initialPalette);
    } catch {
      applyTheme('light', DEFAULT_PALETTE);
    }

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
        setThemeState(e.newValue);
        const currentPalette =
          (document.documentElement.getAttribute('data-palette') as ThemePalette | null) ||
          DEFAULT_PALETTE;
        applyTheme(e.newValue, isValidPalette(currentPalette) ? currentPalette : DEFAULT_PALETTE);
      }
      if (e.key === 'themePalette' && isValidPalette(e.newValue)) {
        setPaletteState(e.newValue);
        const currentTheme: Theme = document.documentElement.classList.contains('dark')
          ? 'dark'
          : 'light';
        applyTheme(currentTheme, e.newValue);
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const setTheme = (newTheme: Theme) => {
    startTransition(() => {
      setThemeState(newTheme);
      applyTheme(newTheme, palette);
      try {
        localStorage.setItem('theme', newTheme);
      } catch {
        // Handle storage quota issues safely
      }
    });
  };

  const setPalette = (newPalette: ThemePalette) => {
    startTransition(() => {
      setPaletteState(newPalette);
      applyTheme(theme, newPalette);
      try {
        localStorage.setItem('themePalette', newPalette);
      } catch {
        // Handle storage quota issues safely
      }
    });
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{ theme, palette, toggleTheme, setTheme, setPalette, isMounted }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: 'light' as Theme,
      palette: DEFAULT_PALETTE,
      toggleTheme: () => {},
      setTheme: () => {},
      setPalette: () => {},
      isMounted: false,
    };
  }
  return context;
}
