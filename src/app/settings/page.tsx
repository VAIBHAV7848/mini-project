'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useRole } from '@/components/layout/RoleContext';
import { THEME_PALETTES, useTheme } from '@/components/theme/ThemeContext';
import { PaymentHistoryTable } from '@/components/payments/PaymentHistoryTable';
import { UpiTopUpModal } from '@/components/payments/UpiTopUpModal';
import {
  Settings,
  Server,
  Shield,
  Activity,
  Wallet,
  RefreshCw,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  Palette,
  Sun,
  Moon,
  Check,
} from 'lucide-react';

export default function SettingsPage() {
  const { role, currentPersona } = useRole();
  const { theme, palette, setTheme, setPalette } = useTheme();
  const [balance, setBalance] = useState<number>(0);
  const [balanceLoading, setBalanceLoading] = useState<boolean>(true);
  const [isTopUpOpen, setIsTopUpOpen] = useState<boolean>(false);
  const [topUpSuccessMsg, setTopUpSuccessMsg] = useState<string | null>(null);
  const [activeSettingsTab, setActiveSettingsTab] = useState<'wallet' | 'appearance' | 'engines'>('wallet');

  const fetchBalance = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', {
        headers: { 'x-user-id': currentPersona.id },
      });
      if (res.ok) {
        const data = await res.json();
        setBalance(data.data?.balance || 0);
      }
    } catch {
      // fallback
    } finally {
      setBalanceLoading(false);
    }
  }, [currentPersona.id]);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  const handleTopUpSuccess = (newBalance: number) => {
    setBalance(newBalance);
    setTopUpSuccessMsg('UPI Top-Up successful! Funds have been credited to your escrow wallet.');
    setTimeout(() => setTopUpSuccessMsg(null), 4000);
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-10">
        {/* Header */}
        <div className="border-b border-line pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Platform Administration</p>
            <h1 className="font-display text-2xl font-bold text-paper tracking-tight flex items-center gap-2">
              <Settings className="w-5 h-5 text-brand-dark dark:text-brand-light" aria-hidden="true" />
              Settings &amp; Ledger Operations
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium">
              Manage client wallet balance, dual-rail transaction ledger, theme appearance, and engine health.
            </p>
          </div>
          <div role="tablist" aria-label="Settings sections" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-elevated border border-line shrink-0">
            {(
              [
                { id: 'wallet', label: 'Wallet & Ledger' },
                { id: 'appearance', label: 'Appearance Studio' },
                { id: 'engines', label: 'Core Engines' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeSettingsTab === tab.id}
                onClick={() => setActiveSettingsTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeSettingsTab === tab.id
                    ? 'bg-surface text-paper shadow-xs border border-line'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* SECTION 1: Wallet & Transaction Ledger */}
        {activeSettingsTab === 'wallet' && (
        <section id="settings-wallet" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">Financial Settlement</p>
              <h2 className="font-display text-lg font-bold text-paper flex items-center gap-2">
                <Wallet className="w-4 h-4 text-brand-dark dark:text-brand-light" />
                Wallet & Transaction Ledger
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchBalance()}
                className="btn btn-sm btn-secondary"
                title="Refresh balance"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${balanceLoading ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
              <button
                type="button"
                onClick={() => setIsTopUpOpen(true)}
                className="btn btn-sm btn-primary"
              >
                <QrCode className="w-3.5 h-3.5 mr-1" />
                <span>Top-Up via UPI</span>
              </button>
            </div>
          </div>

          {topUpSuccessMsg && (
            <div className="p-3.5 rounded-xl bg-success-tint border border-success/30 text-xs text-success dark:text-success-light flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{topUpSuccessMsg}</span>
            </div>
          )}

          {/* Connected Balance Strip */}
          <div className="bento-strip grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line">
            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
                <span>Available Escrow Balance</span>
                <span className="badge badge-brand text-[10px]">Active</span>
              </div>
              <div className="font-display text-3xl font-extrabold text-paper tabular-nums">
                ₹{balanceLoading ? '...' : balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-paper-muted mt-1 font-mono2">
                Available for milestone allocation and instant orders
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
                <span>Active Persona</span>
                <span className="badge badge-default text-[10px]">{role}</span>
              </div>
              <div className="font-display text-xl font-bold text-paper truncate">
                {currentPersona.name}
              </div>
              <p className="text-[11px] text-paper-muted mt-1 font-mono2 truncate">
                {currentPersona.email || `id: ${currentPersona.id.slice(0, 12)}...`}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
                <span>Settlement Protocol</span>
                <ShieldCheck className="w-4 h-4 text-success dark:text-success-light" />
              </div>
              <div className="font-display text-xl font-bold text-success dark:text-success-light">
                Dual-Rail V&V
              </div>
              <p className="text-[11px] text-paper-muted mt-1 font-mono2">
                ACID Ledger & NPCI Standard QR
              </p>
            </div>
          </div>

          <PaymentHistoryTable />
        </section>
        )}

        {/* SECTION 2: Appearance & Theme Studio */}
        {activeSettingsTab === 'appearance' && (
        <section id="settings-theme" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">Design System</p>
              <h2 className="font-display text-lg font-bold text-paper flex items-center gap-2">
                <Palette className="w-4 h-4 text-brand-dark dark:text-brand-light" aria-hidden="true" />
                Appearance &amp; Theme Studio
              </h2>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-elevated border border-line self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'bg-surface text-paper shadow-xs border border-line'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-surface text-paper shadow-xs border border-line'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {THEME_PALETTES.map((item) => {
              const selected = palette === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPalette(item.id)}
                  aria-pressed={selected}
                  className={`card p-4 text-left flex flex-col justify-between gap-3 cursor-pointer h-full ${
                    selected ? 'border-brand-base ring-2 ring-brand-base/20' : ''
                  }`}
                >
                  <div
                    className="h-14 w-full rounded-xl p-2.5 flex items-end justify-between border border-black/10 dark:border-white/10"
                    style={{
                      background: `linear-gradient(135deg, ${theme === 'dark' ? item.darkSurface : item.lightSurface} 0%, ${item.swatch}33 100%)`,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-5 h-5 rounded-full border border-white/60 shadow-xs"
                        style={{ backgroundColor: item.swatch }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/50 shadow-xs"
                        style={{ backgroundColor: item.secondarySwatch }}
                      />
                    </div>
                    {selected && (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-white shadow-xs"
                        style={{ backgroundColor: item.swatch }}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-paper">{item.name}</span>
                      {item.id === 'atelier' && (
                        <span className="badge badge-brand text-[9px]! py-0! px-1.5!">Default</span>
                      )}
                    </div>
                    <p className="text-xs text-paper-muted mt-0.5">{item.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
        )}

        {/* SECTION 3: System Architecture & Engine Health */}
        {activeSettingsTab === 'engines' && (
        <section id="settings-engines" className="space-y-4">
          <div>
            <p className="eyebrow mb-1">System Architecture</p>
            <h2 className="font-display text-lg font-bold text-paper flex items-center gap-2">
              <Server className="w-4 h-4 text-brand-dark dark:text-brand-light" />
              Runtime & Core Engines
            </h2>
          </div>

          <div className="bento-strip grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line">
            {/* Card 1: System Info */}
            <div className="p-5">
              <h3 className="font-display text-sm font-bold text-paper mb-4 flex items-center gap-2">
                <Server className="w-4 h-4 text-brand-dark dark:text-brand-light" aria-hidden="true" />
                Runtime Environment
              </h3>
              <dl className="space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Framework</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Next.js 16 (App Router)</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Runtime</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Node.js (Linux)</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Database</dt>
                  <dd className="text-[13px] font-mono2 text-paper">SQLite (WAL Mode)</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">ORM</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Prisma 5.22</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Auth</dt>
                  <dd className="text-[13px] font-mono2 text-paper">HMAC-SHA256 Sessions</dd>
                </div>
              </dl>
            </div>

            {/* Card 2: Security Configuration */}
            <div className="p-5">
              <h3 className="font-display text-sm font-bold text-paper mb-4 flex items-center gap-2">
                <Shield className="w-4 h-4 text-brand-dark dark:text-brand-light" aria-hidden="true" />
                Security Policies
              </h3>
              <dl className="space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">RBAC Enforcement</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Strict Role Guards</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Session Validation</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Server-Side</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Input Validation</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Zod Schema Bounds</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Audit Chain</dt>
                  <dd className="text-[13px] font-mono2 text-paper">Cryptographic SHA-256</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Timing-Safe Comparison</dt>
                  <dd className="text-[13px] font-mono2 text-paper">crypto.timingSafeEqual</dd>
                </div>
              </dl>
            </div>

            {/* Card 3: Engine Status */}
            <div className="p-5">
              <h3 className="font-display text-sm font-bold text-paper mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-brand-dark dark:text-brand-light" aria-hidden="true" />
                Engine Health
              </h3>
              <dl className="space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Engine 01 (OS FSM)</dt>
                  <dd className="text-[13px] font-mono2 text-paper flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    Online
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Engine 02 (DSA/SE)</dt>
                  <dd className="text-[13px] font-mono2 text-paper flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    Online
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Engine 03 (DBMS)</dt>
                  <dd className="text-[13px] font-mono2 text-paper flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    Online
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[13px] text-paper-muted">Engine 04 (Web Dashboard)</dt>
                  <dd className="text-[13px] font-mono2 text-paper flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    Online
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
        )}

        {/* UPI Top-Up Modal */}
        <UpiTopUpModal
          isOpen={isTopUpOpen}
          onClose={() => setIsTopUpOpen(false)}
          onSuccess={handleTopUpSuccess}
        />
      </div>
    </AppShell>
  );
}
