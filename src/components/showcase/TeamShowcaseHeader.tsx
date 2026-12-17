'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { ThemePalettePicker } from '@/components/theme/ThemePalettePicker';

export function TeamShowcaseHeader() {
  return (
    <header className="h-14 sm:h-16 flex-none w-full border-b border-transparent bg-transparent sticky top-0 z-50 transition-colors duration-200">
      <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
        {/* Brand Lockup with Real GigaFlow Mark */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 sm:gap-3 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark dark:focus-visible:outline-brand-base rounded-xl p-1 transition-transform duration-150 active:scale-95"
          aria-label="GigaFlow Home"
        >
          <div className="relative w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl overflow-hidden flex items-center justify-center p-0.5 bg-surface/85 dark:bg-surface/60 backdrop-blur-sm border border-line-strong/80 group-hover:border-brand-base transition-colors shadow-xs">
            <Image
              src="/assets/gigaflow-mark.png"
              alt="GigaFlow Mark"
              width={36}
              height={36}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base sm:text-lg tracking-tight text-paper leading-none">
                GigaFlow
              </span>
              <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono2 font-semibold bg-surface/85 dark:bg-surface/60 backdrop-blur-sm border border-line text-paper-muted">
                v2.4
              </span>
            </div>
            <span className="hidden sm:block text-[10px] font-mono2 uppercase tracking-wider text-paper-muted truncate mt-0.5">
              Escrow &amp; Dispute Protocol
            </span>
          </div>
        </Link>

        {/* Center Live Status Badge (Desktop) */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-full bg-surface/85 dark:bg-surface/65 backdrop-blur-sm border border-line text-[11px] font-mono2 text-paper-muted shrink-0 shadow-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Multi-Engine RBAC</span>
          <span className="text-line-strong" aria-hidden="true">•</span>
          <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" aria-hidden="true" />
            Operational
          </span>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <ThemePalettePicker
            size="sm"
            className="[&>button]:bg-surface/85! dark:[&>button]:bg-surface/70! [&>button]:backdrop-blur-sm [&>button]:border-line-strong!"
          />
          <ThemeToggle size="sm" className="bg-surface/85! dark:bg-surface/70! backdrop-blur-sm border-line-strong!" />
          <Link
            href="/login"
            className="btn btn-sm btn-primary group px-3.5 sm:px-4 whitespace-nowrap shrink-0"
          >
            <span>Sign In</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
