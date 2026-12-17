'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  ArrowRight,
  Palette,
  Sun,
  Moon,
  Users,
  Compass,
  X,
} from 'lucide-react';
import { Role } from './RoleContext';
import { THEME_PALETTES, ThemePalette, useTheme } from '@/components/theme/ThemeContext';

export interface CommandRouteItem {
  label: string;
  href: string;
  category?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  navItems: CommandRouteItem[];
  onSwitchRole: (role: Role) => void;
  activeRole: Role;
}

interface PaletteEntry {
  id: string;
  group: 'Navigation' | 'Workspace Role' | 'Appearance';
  title: string;
  subtitle: string;
  keywords: string;
  badge?: string;
  onSelect: () => void;
}

const ROLE_COMMANDS: { role: Role; title: string; subtitle: string }[] = [
  { role: 'CLIENT', title: 'Switch to Client Workspace', subtitle: 'Alice Client · Manage funds & review deliverables' },
  { role: 'FREELANCER', title: 'Switch to Engineer Workspace', subtitle: 'Charlie Developer · Bid on projects & submit work' },
  { role: 'REVIEWER', title: 'Switch to Reviewer Workspace', subtitle: 'Judge Reviewer · Inspect disputes & rule arbiters' },
  { role: 'ADMIN', title: 'Switch to Admin Console', subtitle: 'System Admin · Finance settlements & audit chain' },
];

export function CommandPalette({
  isOpen,
  onClose,
  navItems,
  onSwitchRole,
  activeRole,
}: CommandPaletteProps) {
  const router = useRouter();
  const { palette, setPalette, theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const routeEntries: PaletteEntry[] = navItems.map((item) => ({
      id: `route-${item.href}`,
      group: 'Navigation',
      title: item.label,
      subtitle: item.href,
      keywords: `${item.label} ${item.href} navigate page`,
      onSelect: () => {
        router.push(item.href);
        onClose();
      },
    }));

    const roleEntries: PaletteEntry[] = ROLE_COMMANDS.map((r) => ({
      id: `role-${r.role}`,
      group: 'Workspace Role',
      title: r.title,
      subtitle: r.subtitle,
      keywords: `${r.role} ${r.title} ${r.subtitle} rbac persona`,
      badge: activeRole === r.role ? 'Active' : undefined,
      onSelect: () => {
        onSwitchRole(r.role);
        onClose();
      },
    }));

    const themeEntries: PaletteEntry[] = [
      ...THEME_PALETTES.map((p) => ({
        id: `palette-${p.id}`,
        group: 'Appearance' as const,
        title: `Theme: ${p.name}`,
        subtitle: p.tagline,
        keywords: `theme color palette ${p.name} ${p.id}`,
        badge: palette === p.id ? 'Selected' : undefined,
        onSelect: () => {
          setPalette(p.id as ThemePalette);
          onClose();
        },
      })),
      {
        id: 'toggle-color-mode',
        group: 'Appearance',
        title: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`,
        subtitle: `Currently running ${theme} surface mode`,
        keywords: 'dark light mode theme contrast',
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    return [...routeEntries, ...roleEntries, ...themeEntries];
  }, [navItems, activeRole, palette, theme, router, onSwitchRole, setPalette, toggleTheme, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.keywords.toLowerCase().includes(q)
    );
  }, [entries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
        );
      } else if (e.key === 'Enter') {
        const chosen = filtered[selectedIndex];
        if (chosen) {
          e.preventDefault();
          chosen.onSelect();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  const grouped = (['Navigation', 'Workspace Role', 'Appearance'] as const)
    .map((groupName) => ({
      groupName,
      items: filtered.filter((item) => item.group === groupName),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl bg-surface border border-line-strong rounded-2xl shadow-2xl overflow-hidden animate-in">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line bg-surface-elevated/40">
          <Search className="w-4 h-4 text-brand-base shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace page, switch RBAC role, or change theme..."
            aria-label="Search commands"
            className="flex-1 bg-transparent text-sm text-paper placeholder:text-paper-faint focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded-md text-paper-faint hover:text-paper hover:bg-surface-elevated cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs text-paper-muted font-mono2">
              No matching commands found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.groupName} className="space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-mono2 uppercase tracking-wider font-bold text-paper-faint flex items-center gap-1.5">
                  {section.groupName === 'Navigation' && <Compass className="w-3 h-3" aria-hidden="true" />}
                  {section.groupName === 'Workspace Role' && <Users className="w-3 h-3" aria-hidden="true" />}
                  {section.groupName === 'Appearance' && (
                    <Palette className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{section.groupName}</span>
                </div>
                {section.items.map((item) => {
                  const flatIndex = filtered.findIndex((f) => f.id === item.id);
                  const isActive = flatIndex === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(flatIndex)}
                      onClick={item.onSelect}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-brand-tint text-paper border border-brand-base/30'
                          : 'border border-transparent hover:bg-surface-elevated'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-paper truncate">{item.title}</span>
                          {item.badge && (
                            <span className="badge badge-brand text-[9px]! py-0! px-1.5!">{item.badge}</span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono2 text-paper-muted truncate">{item.subtitle}</p>
                      </div>
                      {item.id === 'toggle-color-mode' ? (
                        theme === 'dark' ? (
                          <Sun className="w-3.5 h-3.5 text-paper-faint shrink-0" aria-hidden="true" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-paper-faint shrink-0" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-paper-faint shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-line bg-surface-elevated/30 flex items-center justify-between text-[10px] font-mono2 text-paper-faint">
          <span>↑↓ Navigate · ↵ Execute · Esc Dismiss</span>
          <span>GigaFlow Command Deck</span>
        </div>
      </div>
    </div>
  );
}
