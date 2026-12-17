'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Activity,
  ShieldCheck,
  Layers,
  Lock,
  GitBranch,
  Scale,
  BadgeCheck,
} from 'lucide-react';
import { TeamShowcaseHeader } from '@/components/showcase/TeamShowcaseHeader';
import { EngineArchitectureGrid } from '@/components/showcase/EngineArchitectureGrid';
import type { ProtocolTelemetrySnapshot } from '@/lib/telemetry';

const DEFAULT_TELEMETRY: ProtocolTelemetrySnapshot = {
  fsmState: 'LOCKED',
  fsmTone: 'emerald',
  frames: [
    { label: 'LOCKED', tone: 'emerald', count: 0 },
    { label: 'ESCROW_SYNC', tone: 'cyan', count: 0 },
    { label: 'ESCROWS:0', tone: 'emerald', count: 0 },
  ],
  hashes: ['0x9f7a..3c2e'],
  dbLatencyMs: 1.2,
  source: 'fallback',
  checkedAt: '',
};

export default function LandingPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [telemetry, setTelemetry] = useState<ProtocolTelemetrySnapshot>(DEFAULT_TELEMETRY);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || typeof window === 'undefined' || !window.matchMedia) return;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      if (motionQuery.matches) {
        videoEl.pause();
      } else {
        void videoEl.play().catch(() => {});
      }
    };
    syncMotion();
    motionQuery.addEventListener?.('change', syncMotion);
    return () => motionQuery.removeEventListener?.('change', syncMotion);
  }, []);

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    let active = true;
    fetch('/api/telemetry')
      .then((res) => (res?.ok ? res.json() : null))
      .then((payload) => {
        if (active && payload?.data?.fsmState) {
          setTelemetry(payload.data as ProtocolTelemetrySnapshot);
        }
      })
      .catch(() => {
        // Fallback snapshot already initialized
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== 'Enter' ||
        e.repeat ||
        e.shiftKey ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented
      ) {
        return;
      }
      if (document.activeElement !== document.body) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      router.push('/login');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

  const fsmChipClass =
    telemetry.fsmTone === 'amber'
      ? 'badge-fsm-submitted'
      : telemetry.fsmTone === 'cyan'
      ? 'badge-fsm-progress'
      : 'badge-fsm-approved';

  return (
    <div className="min-h-dvh w-full flex flex-col overflow-x-hidden bg-surface dark:bg-[#060913] text-paper relative font-sans transition-colors duration-200">
      {/* 1. Asymmetric Two-Column Hero Stage */}
      <section className="relative min-h-[min(100dvh,840px)] w-full flex flex-col justify-between overflow-hidden">
        {/* Ambient Video Backdrop */}
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
          <video
            ref={videoRef}
            src="/assets/desktop-header.webm"
            poster="/assets/hero-poster.jpg"
            width={1920}
            height={1080}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            className="w-full h-full object-cover scale-[1.02] opacity-[0.42] brightness-[1.12] contrast-[1.06] saturate-[0.88] dark:opacity-75 dark:brightness-[0.72] dark:contrast-[1.08] will-change-transform transition-[opacity,filter] duration-300"
            aria-hidden="true"
          />
          {/* Architectural Scrim Overlays */}
          <div className="absolute inset-0 bg-gradient-to-r from-charcoal/95 via-charcoal/82 to-charcoal/65 dark:from-[#060913]/95 dark:via-[#060913]/85 dark:to-[#060913]/68" />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal via-transparent to-charcoal/70 dark:from-[#060913] dark:to-[#060913]/75" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(15,23,42,0.08)_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.055)_1px,transparent_1px)] [background-size:26px_26px] opacity-40" />
        </div>

        {/* Transparent Top Header Navigation */}
        <div className="relative z-30 flex-none">
          <TeamShowcaseHeader />
        </div>

        {/* Asymmetric Editorial Hero + Live Protocol Bento Deck */}
        <main className="relative z-20 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center py-8 sm:py-12">
          <div className="w-full grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-7 text-left space-y-6">
              <div className="inline-flex flex-wrap items-center gap-2.5 px-3 py-1 rounded-lg bg-surface/90 dark:bg-surface-elevated/90 border border-line-strong text-[11px] font-mono2 tracking-wider text-paper-muted uppercase shadow-xs backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-base animate-pulse" aria-hidden="true" />
                <span className="text-paper font-semibold">0xESCROW</span>
                <span className="text-line-strong" aria-hidden="true">/</span>
                <span>SPEC_4.2.0</span>
                <span className="text-line-strong" aria-hidden="true">/</span>
                <span className="text-brand-dark dark:text-brand-light font-semibold">HIGH_ASSURANCE</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[58px] font-black text-paper tracking-[-0.04em] leading-[1.03]">
                Milestone-Based Escrow &amp;{' '}
                <span className="block sm:inline text-brand-dark dark:text-brand-base">
                  Evidence-Based Dispute Resolution.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-paper-muted max-w-xl leading-relaxed font-medium">
                Deterministic KeyedMutex concurrency locks, SHA-256 Merkle deliverable proofs, dual-rail ACID ledgers, and hybrid RAG milestone negotiation — engineered for high-trust freelance contracts.
              </p>

              {/* CTA Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/login" className="btn btn-primary btn-lg">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Enter Demo Workspace</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <a
                  href="#architecture"
                  className="btn btn-secondary btn-lg bg-surface/90! dark:bg-surface/85! backdrop-blur-sm border-line-strong!"
                >
                  <Layers className="w-4 h-4 text-brand-base shrink-0" aria-hidden="true" />
                  <span>Explore 4 Engines</span>
                </a>
                <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-mono2 text-paper-faint ml-2">
                  <kbd className="px-2 py-0.5 rounded bg-surface border border-line text-paper font-semibold shadow-2xs">
                    ↵ Enter
                  </kbd>
                  <span>to launch gateway</span>
                </span>
              </div>

              {/* Connected 3-Cell Hairline Invariant Strip */}
              <div className="bento-strip grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line bg-surface/85 dark:bg-surface/75 backdrop-blur-md">
                <div className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono2 uppercase tracking-wider text-paper-faint">
                    <Lock className="w-3 h-3 text-brand-base" aria-hidden="true" /> Concurrency
                  </div>
                  <p className="text-xs font-bold text-paper mt-1">KeyedMutex Lock FSM</p>
                </div>
                <div className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono2 uppercase tracking-wider text-paper-faint">
                    <GitBranch className="w-3 h-3 text-brand-base" aria-hidden="true" /> Evidence Integrity
                  </div>
                  <p className="text-xs font-bold text-paper mt-1">SHA-256 Merkle Trees</p>
                </div>
                <div className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono2 uppercase tracking-wider text-paper-faint">
                    <Scale className="w-3 h-3 text-brand-base" aria-hidden="true" /> AI &amp; Arbitration
                  </div>
                  <p className="text-xs font-bold text-paper mt-1">Hybrid RAG + 4-Role RBAC</p>
                </div>
              </div>
            </div>

            {/* Right Live Protocol Monitor Bento Card */}
            <div className="lg:col-span-5">
              <div
                aria-label="Live protocol telemetry"
                className="bento-strip bg-surface/95 dark:bg-[#0c1120]/90 backdrop-blur-xl border-line-strong shadow-md divide-y divide-line"
              >
                {/* Header */}
                <div className="px-5 py-4 flex items-center justify-between gap-3 bg-surface-elevated/55">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono2 text-xs font-bold text-paper uppercase tracking-wider truncate">
                      Protocol State Monitor
                    </span>
                  </div>
                  <span className={`badge ${fsmChipClass} text-[10px]! py-0.5! px-2!`}>
                    {telemetry.fsmState}
                  </span>
                </div>

                {/* Live Custody Pipeline Track */}
                <div className="p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono2 text-paper-muted">
                      <span>ESCROW STATE PIPELINE</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                        {telemetry.dbLatencyMs.toFixed(1)} ms latency
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-lg bg-brand-tint border border-brand-base/30">
                        <span className="text-[9px] font-mono2 uppercase text-paper-faint block">01 Funded</span>
                        <span className="text-xs font-bold text-brand-dark dark:text-brand-light">Custody Lock</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-surface-elevated border border-line">
                        <span className="text-[9px] font-mono2 uppercase text-paper-faint block">02 Deliverable</span>
                        <span className="text-xs font-bold text-paper">Hash Exhibit</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-surface-elevated border border-line">
                        <span className="text-[9px] font-mono2 uppercase text-paper-faint block">03 Released</span>
                        <span className="text-xs font-bold text-paper">ACID Payout</span>
                      </div>
                    </div>
                  </div>

                  {/* Frame Pills + Merkle Digest */}
                  <div className="p-3 rounded-xl bg-surface-elevated/80 border border-line space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {telemetry.frames.slice(0, 3).map((frame) => (
                        <span
                          key={frame.label}
                          className="px-2 py-0.5 rounded bg-surface border border-line text-[10px] font-mono2 font-semibold text-paper tabular-nums"
                        >
                          {frame.label}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-line text-[11px] font-mono2">
                      <span className="text-paper-faint">Merkle Root:</span>
                      <span className="text-paper font-semibold truncate">
                        {telemetry.hashes[0] ?? '0x9f7a..3c2e'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Direct Jump Links */}
                <div className="grid grid-cols-2 divide-x divide-y divide-line bg-surface-elevated/35 text-xs">
                  <Link
                    href="/login"
                    className="p-3.5 hover:bg-surface-elevated transition-colors flex items-center justify-between gap-2 group"
                  >
                    <span className="font-semibold text-paper">Client / Dev Portal</span>
                    <ArrowRight className="w-3.5 h-3.5 text-brand-base group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/rtm"
                    className="p-3.5 hover:bg-surface-elevated transition-colors flex items-center justify-between gap-2 group"
                  >
                    <span className="font-semibold text-paper flex items-center gap-1.5">
                      <BadgeCheck className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
                      RTM Spec
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-paper-faint group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </main>
      </section>

      {/* 2. Scannable 4-Engine Protocol Architecture Preview */}
      <section
        id="architecture"
        aria-label="Four Engine Protocol Architecture"
        className="relative z-20 w-full bg-charcoal border-t border-line py-14 sm:py-20 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-[1440px] mx-auto">
          <EngineArchitectureGrid />
        </div>
      </section>

      {/* 3. Institutional Engineering Footer */}
      <footer className="relative z-30 h-12 flex-none border-t border-line px-4 sm:px-6 lg:px-8 text-[11px] font-mono2 text-paper-muted flex items-center justify-between bg-surface transition-colors duration-200">
        <div className="w-full max-w-[1440px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center gap-1.5 truncate">
              <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
              <span className="text-paper font-medium truncate">GigaFlow Protocol v2.4</span>
            </span>
            <span className="hidden md:inline text-line-strong" aria-hidden="true">/</span>
            <span className="hidden md:inline text-paper-faint truncate">
              Team 07 · KLE Technological University Belagavi
            </span>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-paper hover:text-brand-dark dark:hover:text-brand-base transition-colors font-semibold whitespace-nowrap shrink-0"
          >
            <span>Operator Terminal</span>
            <span className="text-brand-dark dark:text-brand-base" aria-hidden="true">→</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
