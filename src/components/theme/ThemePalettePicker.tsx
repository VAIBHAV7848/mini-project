'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check, ChevronDown } from 'lucide-react';
import { THEME_PALETTES, ThemePalette, useTheme } from './ThemeContext';

interface ThemePalettePickerProps {
  size?: 'sm' | 'md';
  compact?: boolean;
  className?: string;
}

export function ThemePalettePicker({
  size = 'sm',
  compact = false,
  className = '',
}: ThemePalettePickerProps) {
  const { palette, setPalette, theme, isMounted } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const activeMeta = THEME_PALETTES.find((p) => p.id === palette) || THEME_PALETTES[0];
  const heightCls = size === 'sm' ? 'h-8 px-2.5' : 'h-9 px-3';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        id="theme-palette-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Switch color theme palette"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title={`Theme: ${activeMeta.name}`}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated text-paper-muted hover:text-paper hover:border-brand-base/50 transition-[border-color,color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-base cursor-pointer select-none ${heightCls}`}
      >
        <span
          className="w-3 h-3 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
          style={{
            background: `linear-gradient(135deg, ${activeMeta.swatch} 0%, ${activeMeta.secondarySwatch} 100%)`,
          }}
          aria-hidden="true"
        />
        {!compact && (
          <span className="hidden sm:inline text-xs font-medium text-paper truncate max-w-[118px]">
            {isMounted ? activeMeta.name : 'Sapphire Atelier'}
          </span>
        )}
        <Palette className="w-3.5 h-3.5 text-paper-faint sm:hidden" aria-hidden="true" />
        <ChevronDown
          className={`w-3 h-3 text-paper-faint transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Available UI themes"
          className="absolute right-0 mt-2 w-68 rounded-2xl bg-surface border border-line-strong shadow-md p-2 z-50 animate-in"
        >
          <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-line mb-1.5">
            <span className="text-[10px] font-mono2 uppercase tracking-wider font-bold text-paper-faint">
              Visual Theme
            </span>
            <span className="text-[10px] font-mono2 text-paper-muted capitalize">
              {theme} mode
            </span>
          </div>
          <div className="space-y-1">
            {THEME_PALETTES.map((item) => {
              const selected = item.id === palette;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setPalette(item.id as ThemePalette);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-[background-color,border-color] duration-150 cursor-pointer border ${
                    selected
                      ? 'bg-brand-tint border-brand-base/40'
                      : 'border-transparent hover:bg-surface-elevated'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center border border-black/10 dark:border-white/15 shadow-xs"
                    style={{
                      background: `linear-gradient(135deg, ${item.swatch} 0%, ${item.secondarySwatch} 100%)`,
                    }}
                    aria-hidden="true"
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow-xs" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-paper truncate">
                        {item.name}
                      </span>
                      {item.id === 'atelier' && (
                        <span className="text-[9px] font-mono2 uppercase px-1.5 py-0.5 rounded bg-surface-elevated border border-line text-paper-muted">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-paper-muted truncate">{item.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
