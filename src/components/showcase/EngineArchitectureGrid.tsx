'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Cpu,
  Binary,
  Database,
  Globe,
  CheckCircle2,
  ChevronRight,
  BadgeCheck,
  ArrowUpRight,
} from 'lucide-react';

interface LiveRouteLink {
  label: string;
  href: string;
  tag: string;
}

interface EngineDetail {
  id: string;
  name: string;
  pillar: string;
  category: string;
  icon: React.ElementType;
  badgeBg: string;
  description: string;
  coreConcepts: string[];
  keyFiles: string[];
  liveRoutes: LiveRouteLink[];
  metrics: { label: string; value: string }[];
}

const ENGINES: EngineDetail[] = [
  {
    id: 'engine-01',
    name: 'Pillar 01: Escrow FSM & Concurrency Scheduler',
    pillar: 'State Concurrency',
    category: 'Concurrency & FSM',
    icon: Cpu,
    badgeBg: 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-400',
    description:
      'Governs milestone lifecycles through a deterministic Finite State Machine paired with KeyedMutex serialization and a 48-hour automated review timeout watchdog.',
    coreConcepts: [
      'Deterministic Finite State Machine (FSM)',
      'Asynchronous KeyedMutex Concurrency Control',
      'Timeout Watchdog with Grace Period Expiry',
      'Non-Bypassable State Invariant Guards',
    ],
    keyFiles: [
      'src/core/engine-01-os/escrow-fsm.ts',
      'src/core/engine-01-os/mutex.ts',
      'src/core/engine-01-os/watchdog.ts',
    ],
    liveRoutes: [
      { label: 'Workspace Milestone FSM', href: '/dashboard', tag: '/dashboard' },
      { label: 'Active Escrow Contracts', href: '/contracts', tag: '/contracts' },
    ],
    metrics: [
      { label: 'States Defined', value: '11 States' },
      { label: 'Race Safety', value: 'KeyedMutex' },
      { label: 'Watchdog SLA', value: '48h Limit' },
    ],
  },
  {
    id: 'engine-02',
    name: 'Pillar 02: Cryptographic Evidence & Verification',
    pillar: 'Data Integrity',
    category: 'Merkle & Integrity',
    icon: Binary,
    badgeBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-400',
    description:
      'Captures tamper-evident deliverable proofs via SHA-256 checksums, Merkle Evidence Trees, and an interactive Requirements Traceability Matrix (RTM).',
    coreConcepts: [
      'NIST FIPS 180-4 SHA-256 Digesting',
      'Tamper-Evident Merkle Evidence Tree',
      'Cryptographic Leaf & Root Verification',
      'Live Requirements Traceability Matrix (RTM)',
    ],
    keyFiles: [
      'src/core/engine-02-dsa-se/evidence-tree.ts',
      'src/core/engine-02-dsa-se/rtm.ts',
      'src/lib/crypto-hash.ts',
    ],
    liveRoutes: [
      { label: 'Dispute Evidence Inspector', href: '/disputes', tag: '/disputes' },
      { label: 'Requirements Matrix', href: '/rtm', tag: '/rtm' },
    ],
    metrics: [
      { label: 'Hash Standard', value: 'SHA-256' },
      { label: 'Requirements', value: '14/14 Live' },
      { label: 'Integrity', value: 'Tamper-Evident' },
    ],
  },
  {
    id: 'engine-03',
    name: 'Pillar 03: Relational Ledger & Treasury Settlement',
    pillar: 'Balance Invariant',
    category: 'ACID & Ledgers',
    icon: Database,
    badgeBg: 'bg-blue-500/10 border-blue-500/30 text-blue-800 dark:text-blue-400',
    description:
      'Enforces BCNF relational integrity with ACID transactions, double-entry conservation invariants (ΔTotal = 0), and an append-only ledger audit log.',
    coreConcepts: [
      'ACID Relational Transactions & Isolation',
      'Double-Entry Conservation Invariant (ΔTotal = 0)',
      'Append-Only Immutable Ledger Audit Trail',
      'UPI Deposit & Payout Settlement Reconciliation',
    ],
    keyFiles: [
      'src/core/engine-03-dbms/ledger.ts',
      'src/core/engine-03-dbms/contract-manager.ts',
      'src/core/engine-03-dbms/payments/settlement-service.ts',
    ],
    liveRoutes: [
      { label: 'Immutable Ledger Audit', href: '/audit', tag: '/audit' },
      { label: 'Treasury & Settlements', href: '/admin/finance', tag: '/admin/finance' },
    ],
    metrics: [
      { label: 'Fund Leakage', value: '0.00 INR' },
      { label: 'Schema Form', value: 'Strict BCNF' },
      { label: 'Ledger Mode', value: 'Append-Only' },
    ],
  },
  {
    id: 'engine-04',
    name: 'Pillar 04: Role-Based Workflow & Dispute Portal',
    pillar: 'Access Control',
    category: 'RBAC & Console',
    icon: Globe,
    badgeBg: 'bg-purple-500/10 border-purple-500/30 text-purple-800 dark:text-purple-400',
    description:
      'Next.js 16 App Router workspace supporting isolated RBAC personas (Client, Freelancer, Reviewer, Admin), live telemetry, and interactive dispute workflows.',
    coreConcepts: [
      'Multi-Role RBAC Session Enforcement',
      'Next.js 16 App Router Architecture',
      'Light-First Design System with Dark Toggle',
      'Real-Time Dispute & Settlement Dashboards',
    ],
    keyFiles: [
      'src/core/engine-04-web/rbac.ts',
      'src/core/engine-04-web/session.ts',
      'src/components/layout/AppShell.tsx',
    ],
    liveRoutes: [
      { label: 'Operator Login Gateway', href: '/login', tag: '/login' },
      { label: 'Role Workflow Dashboard', href: '/dashboard', tag: '/dashboard' },
    ],
    metrics: [
      { label: 'RBAC Roles', value: '4 Personas' },
      { label: 'Paint Mode', value: 'FOUC-Free' },
      { label: 'Numbers', value: 'Tabular-Nums' },
    ],
  },
];

export function EngineArchitectureGrid() {
  const [selectedEngineId, setSelectedEngineId] = useState<string>('engine-01');

  const selectedEngine = ENGINES.find((e) => e.id === selectedEngineId) || ENGINES[0];
  const Icon = selectedEngine.icon;

  return (
    <div className="w-full space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
        <div>
          <span className="eyebrow text-brand-dark dark:text-brand-base block mb-1.5">
            4-Engine Protocol Architecture
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-paper tracking-tight">
            Four Isolated Engineering Pillars
          </h2>
          <p className="text-xs sm:text-sm text-paper-muted mt-1.5 max-w-2xl leading-relaxed">
            Every milestone transition passes through four decoupled verification layers spanning concurrency control, SHA-256 evidence proofs, double-entry accounting, and RBAC enforcement.
          </p>
        </div>

        <Link
          href="/rtm"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface hover:bg-surface-elevated border border-line hover:border-line-strong text-paper transition-colors shadow-xs shrink-0"
        >
          <BadgeCheck className="w-4 h-4 text-brand-base" aria-hidden="true" />
          <span>Inspect RTM Matrix</span>
          <ChevronRight className="w-3.5 h-3.5 text-paper-muted" aria-hidden="true" />
        </Link>
      </div>

      {/* Engine Selection Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" role="tablist" aria-label="4-Engine architecture selector">
        {ENGINES.map((engine, idx) => {
          const isSelected = engine.id === selectedEngineId;
          const TabIcon = engine.icon;
          return (
            <button
              key={engine.id}
              id={`engine-tab-${engine.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`engine-panel-${engine.id}`}
              onClick={() => setSelectedEngineId(engine.id)}
              className={`p-4 rounded-2xl border text-left transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'bg-surface border-brand-base shadow-sm ring-1 ring-brand-base/30'
                  : 'bg-surface/80 hover:bg-surface border-line text-paper-muted hover:text-paper shadow-xs'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                      isSelected
                        ? 'bg-brand-base border-brand-dark/20 text-brand-fg'
                        : 'bg-surface-elevated border-line text-paper-muted'
                    }`}
                  >
                    <TabIcon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono2 font-bold border ${engine.badgeBg}`}>
                    {engine.pillar}
                  </span>
                </div>
                <div className="text-xs font-bold text-paper">{engine.name.split(':')[0]}</div>
                <div className="text-[11px] text-paper-muted mt-0.5 truncate">{engine.category}</div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-between text-[10px] font-mono2 text-paper-faint tabular-nums">
                <span>ENGINE 0{idx + 1}</span>
                <span className={isSelected ? 'text-brand-dark dark:text-brand-base font-bold' : ''}>
                  {isSelected ? 'SELECTED' : 'INSPECT →'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Engine Deep-Dive Card */}
      <div
        role="tabpanel"
        id={`engine-panel-${selectedEngine.id}`}
        aria-labelledby={`engine-tab-${selectedEngine.id}`}
        className="bg-surface border border-line rounded-2xl p-5 sm:p-8 shadow-sm"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 pb-6 border-b border-line">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand-tint border border-brand-base/30 flex items-center justify-center text-brand-dark dark:text-brand-base shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-paper">{selectedEngine.name}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono2 font-bold border ${selectedEngine.badgeBg}`}>
                  {selectedEngine.category}
                </span>
              </div>
              <p className="text-xs text-paper-muted font-mono2">
                Domain: <strong className="text-paper font-semibold">{selectedEngine.pillar}</strong> · Live Application Subsystem
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 w-full lg:w-auto shrink-0">
            {selectedEngine.metrics.map((m) => (
              <div
                key={m.label}
                className="px-3 py-2 rounded-xl bg-surface-elevated border border-line text-center min-w-[92px]"
              >
                <span className="text-[10px] font-mono2 text-paper-faint block truncate">{m.label}</span>
                <span className="text-xs font-bold font-mono2 text-paper tabular-nums">{m.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Engine Body */}
        <div className="grid md:grid-cols-2 gap-6 sm:gap-8 pt-6">
          {/* Description & Concepts */}
          <div className="space-y-4">
            <div>
              <span className="eyebrow block mb-2">Subsystem Scope</span>
              <p className="text-xs sm:text-sm text-paper-muted leading-relaxed">
                {selectedEngine.description}
              </p>
            </div>

            <div>
              <span className="eyebrow block mb-2">Protocol Guarantees</span>
              <div className="space-y-2">
                {selectedEngine.coreConcepts.map((concept) => (
                  <div key={concept} className="flex items-center gap-2 text-xs text-paper">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>{concept}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Core Modules & Live Routes */}
          <div className="space-y-4">
            <div>
              <span className="eyebrow block mb-2">Core Implementation Modules</span>
              <div className="space-y-1.5 font-mono2 text-xs">
                {selectedEngine.keyFiles.map((file) => (
                  <div
                    key={file}
                    className="px-3 py-2 rounded-xl bg-surface-elevated border border-line flex items-center justify-between gap-2 text-paper-muted min-w-0"
                  >
                    <span className="truncate">{file}</span>
                    <span className="text-[10px] text-brand-dark dark:text-brand-base font-bold uppercase shrink-0">
                      SRC
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <span className="eyebrow block mb-2">Live Interactive Routes</span>
              <div className="space-y-1.5 text-xs">
                {selectedEngine.liveRoutes.map((route) => (
                  <Link
                    key={`${selectedEngine.id}-${route.href}`}
                    href={route.href}
                    className="group px-3 py-2.5 rounded-xl bg-surface-elevated/70 hover:bg-surface-elevated border border-line hover:border-brand-base/45 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-semibold text-paper group-hover:text-brand-dark dark:group-hover:text-brand-light truncate">
                        {route.label}
                      </span>
                      <span className="font-mono2 text-[11px] text-paper-faint shrink-0">{route.tag}</span>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-paper-faint group-hover:text-brand-base shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
