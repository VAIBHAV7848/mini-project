'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useRole } from '@/components/layout/RoleContext';
import { AdminDepositVerification } from '@/components/admin/AdminDepositVerification';
import { AdminSettlementDashboard } from '@/components/admin/AdminSettlementDashboard';
import {
  Landmark,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
} from 'lucide-react';

export default function AdminFinancePage() {
  const { role, currentPersona } = useRole();
  const [activeTab, setActiveTab] = useState<'deposits' | 'settlements'>('deposits');
  const [depositCount, setDepositCount] = useState<number>(0);
  const [settlementCount, setSettlementCount] = useState<number>(0);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // Fetch summary counts for KPI strip
  useEffect(() => {
    if (role !== 'ADMIN') return;
    async function loadKpiCounts() {
      try {
        const [depRes, setRes] = await Promise.all([
          fetch('/api/admin/deposits', { headers: { 'x-user-id': currentPersona.id } }),
          fetch('/api/admin/settlements', { headers: { 'x-user-id': currentPersona.id } }),
        ]);
        const depData = await depRes.json();
        const setData = await setRes.json();
        if (depData.success) setDepositCount(depData.data?.length || 0);
        if (setData.success) setSettlementCount(setData.data?.length || 0);
      } catch {
        // non-blocking
      }
    }
    loadKpiCounts();
  }, [role, currentPersona.id, refreshTrigger]);

  if (role !== 'ADMIN') {
    return (
      <AppShell>
        <div className="py-24 text-center max-w-md mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-danger-tint border border-danger/30 flex items-center justify-center text-danger dark:text-danger-light mx-auto mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="font-display font-bold text-xl text-paper">Restricted to Administrators</h1>
          <p className="text-sm text-paper-muted mt-2">
            The Financial Ledger & Settlement Operations portal is restricted to Administrator personas.
            Switch to the <strong>Admin</strong> persona in the sidebar to review incoming deposits and payouts.
          </p>
          <div className="mt-4">
            <span className="badge badge-warning">Current Role: {role}</span>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6 pb-16">
        {/* Header */}
        <div className="border-b border-line pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-tint border border-brand-base/40 flex items-center justify-center text-brand-dark dark:text-brand-light font-bold shrink-0 mt-0.5">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <p className="eyebrow mb-1">Engine 03 (DBMS) & Engine 04 (Web)</p>
              <h1 className="font-display font-bold text-2xl text-paper">
                Financial Ledger & Settlement Operations
              </h1>
              <p className="text-xs text-paper-muted font-mono2 mt-0.5">
                Dual-Rail UPI Deposit Reconciliation & External Freelancer Payout Disbursement
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRefreshTrigger((n) => n + 1)}
            className="btn btn-sm btn-secondary self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh All
          </button>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface rounded-panel border border-line p-4">
            <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
              <span className="flex items-center gap-1.5">
                <ArrowDownLeft className="w-3.5 h-3.5 text-warning dark:text-warning-light" />
                Pending Client Deposits
              </span>
              <span className="badge badge-warning text-[10px] tabular-nums">{depositCount}</span>
            </div>
            <p className="font-display text-2xl font-bold text-paper tabular-nums">
              {depositCount} Incoming
            </p>
            <p className="text-[11px] text-paper-muted font-mono2 mt-1">
              Awaiting manual 12-digit bank UTR matching
            </p>
          </div>

          <div className="bg-surface rounded-panel border border-line p-4">
            <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
              <span className="flex items-center gap-1.5">
                <ArrowUpRight className="w-3.5 h-3.5 text-brand-dark dark:text-brand-light" />
                Pending Payout Settlements
              </span>
              <span className="badge badge-brand text-[10px] tabular-nums">{settlementCount}</span>
            </div>
            <p className="font-display text-2xl font-bold text-paper tabular-nums">
              {settlementCount} Payouts
            </p>
            <p className="text-[11px] text-paper-muted font-mono2 mt-1">
              Approved milestones ready for bank disbursement
            </p>
          </div>

          <div className="bg-surface rounded-panel border border-line p-4">
            <div className="flex items-center justify-between text-xs text-paper-muted mb-2 font-mono2">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-success dark:text-success-light" />
                Idempotency Protocol
              </span>
              <span className="badge badge-success text-[10px]">Active</span>
            </div>
            <p className="font-display text-xl font-bold text-success dark:text-success-light">
              Replay Protected
            </p>
            <p className="text-[11px] text-paper-muted font-mono2 mt-1">
              Zero double-debit & UTR collision prevention
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('deposits')}
            className={`py-2 px-4 rounded-xl text-xs font-bold font-mono2 transition-all flex items-center gap-2 border cursor-pointer ${
              activeTab === 'deposits'
                ? 'bg-brand-tint border-brand-base/40 text-brand-dark dark:text-brand-light font-extrabold shadow-xs'
                : 'bg-surface hover:bg-surface-elevated text-paper-muted border-line'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Incoming UPI Deposits ({depositCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settlements')}
            className={`py-2 px-4 rounded-xl text-xs font-bold font-mono2 transition-all flex items-center gap-2 border cursor-pointer ${
              activeTab === 'settlements'
                ? 'bg-brand-tint border-brand-base/40 text-brand-dark dark:text-brand-light font-extrabold shadow-xs'
                : 'bg-surface hover:bg-surface-elevated text-paper-muted border-line'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Freelancer Payout Settlements ({settlementCount})</span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'deposits' ? (
          <AdminDepositVerification key={`dep-${refreshTrigger}`} />
        ) : (
          <AdminSettlementDashboard key={`set-${refreshTrigger}`} />
        )}
      </div>
    </AppShell>
  );
}
