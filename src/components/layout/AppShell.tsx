'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import {
  LayoutDashboard,
  Layers,
  AlertTriangle,
  ShieldCheck,
  Settings,
  ChevronDown,
  Check,
  LogOut,
  Landmark,
  Wallet,
  Menu,
  X,
  BadgeCheck,
  Briefcase,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useRole, Role } from './RoleContext';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { ThemePalettePicker } from '@/components/theme/ThemePalettePicker';
import { useToast } from '@/components/ui/Toast';
import { NotificationPopover, useActivityNotifications } from './NotificationPopover';
import { CommandPalette } from './CommandPalette';

const WORKSPACE_OPTIONS: { role: Role; label: string; sublabel: string; initial: string; badgeColor: string }[] = [
  {
    role: 'CLIENT',
    label: 'Client Workspace',
    sublabel: 'Alice Client',
    initial: 'C',
    badgeColor: 'text-blue-700 dark:text-blue-400 bg-blue-500/12 border-blue-500/30',
  },
  {
    role: 'FREELANCER',
    label: 'Engineer Workspace',
    sublabel: 'Charlie Developer',
    initial: 'E',
    badgeColor: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/30',
  },
  {
    role: 'REVIEWER',
    label: 'Reviewer Workspace',
    sublabel: 'Judge Reviewer',
    initial: 'R',
    badgeColor: 'text-amber-700 dark:text-amber-400 bg-amber-500/12 border-amber-500/30',
  },
  {
    role: 'ADMIN',
    label: 'Admin Console',
    sublabel: 'Vaibhav Chavanpatil (VAIBHAV)',
    initial: 'V',
    badgeColor: 'text-purple-700 dark:text-purple-400 bg-purple-500/12 border-purple-500/30',
  },
];

const ROLE_BADGE_STYLES: Record<Role, string> = {
  CLIENT: 'text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/30',
  FREELANCER: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  REVIEWER: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30',
  ADMIN: 'text-purple-700 dark:text-purple-400 bg-purple-500/10 border-purple-500/30',
};

function formatWalletInr(amount: number | null, isLoading: boolean): string {
  if (amount === null) return isLoading ? 'Syncing...' : '₹—';
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function UserProfileDropdown() {
  const { role, currentPersona, walletBalance, isBalanceLoading } = useRole();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      localStorage.removeItem('activeRole');
      window.location.href = '/login';
    } catch {
      window.location.href = '/login';
    } finally {
      setIsLoggingOut(false);
      setIsOpen(false);
    }
  };

  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="User account menu"
        className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-surface-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-base cursor-pointer"
      >
        <div className="w-7 h-7 rounded-full bg-brand-base/15 border border-brand-base/35 flex items-center justify-center text-[11px] font-bold text-brand-dark dark:text-brand-light">
          {getInitials(currentPersona.name)}
        </div>
        <div className="hidden lg:flex flex-col text-left">
          <span className="text-xs font-semibold text-paper leading-tight truncate max-w-[125px]">
            {currentPersona.name}
          </span>
          <span className="text-[9px] text-paper-muted font-mono2 uppercase">
            {role}
          </span>
        </div>
        <ChevronDown
          className={`hidden lg:block w-3.5 h-3.5 text-paper-muted transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-brand-base' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="User profile options"
          className="absolute right-0 mt-2 w-64 bg-surface border border-line-strong rounded-xl shadow-md z-50 p-2 animate-in fade-in duration-150"
        >
          <div className="px-3 py-2.5 border-b border-line">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className={`text-[10px] font-mono2 font-bold px-1.5 py-0.5 rounded border ${ROLE_BADGE_STYLES[role]}`}>
                {role}
              </span>
              <span className="text-[11px] font-mono2 font-semibold text-paper tabular-nums">
                {formatWalletInr(walletBalance, isBalanceLoading)}
              </span>
            </div>
            <p className="text-sm font-bold text-paper truncate">{currentPersona.name}</p>
            <p className="text-xs text-paper-muted truncate font-mono2">{currentPersona.email}</p>
          </div>

          <div className="py-1">
            <Link
              href="/dashboard"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-paper-muted hover:text-paper hover:bg-surface-elevated transition-colors"
            >
              <LayoutDashboard className="w-4 h-4 text-paper-muted" aria-hidden="true" />
              Workspace Dashboard
            </Link>
            <Link
              href="/rtm"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-paper-muted hover:text-paper hover:bg-surface-elevated transition-colors"
            >
              <BadgeCheck className="w-4 h-4 text-brand-base" aria-hidden="true" />
              Traceability Matrix
            </Link>
            {role === 'ADMIN' && (
              <Link
                href="/audit"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-paper-muted hover:text-paper hover:bg-surface-elevated transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-paper-muted" aria-hidden="true" />
                Audit Logs
              </Link>
            )}
          </div>

          <div role="separator" aria-orientation="horizontal" className="border-t border-line my-1" />

          <button
            type="button"
            role="menuitem"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-danger dark:text-danger-light hover:bg-danger-tint transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-4 h-4 text-danger dark:text-danger-light" aria-hidden="true" />
            <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { role, setRole, currentPersona, walletBalance, isBalanceLoading } = useRole();
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const notifications = useActivityNotifications();

  const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsRoleDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsRoleDropdownOpen(false);
      }
    }
    if (isRoleDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isRoleDropdownOpen]);

  useEffect(() => {
    const onCmdKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onCmdKey);
    return () => window.removeEventListener('keydown', onCmdKey);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleEscape);
    };
  }, [mobileMenuOpen]);

  const handleRoleSwitch = (nextRole: Role) => {
    const targetOption = WORKSPACE_OPTIONS.find((opt) => opt.role === nextRole) || WORKSPACE_OPTIONS[0];
    setRole(nextRole);
    setIsRoleDropdownOpen(false);
    router.refresh?.();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gigaflow:role-changed', { detail: { role: nextRole } }));
    }
    toast.info(`Switched to ${targetOption.label}`, `Active persona: ${targetOption.sublabel}`);
  };

  const getNavItems = () => {
    switch (role) {
      case 'CLIENT':
        return [
          { icon: LayoutDashboard, label: 'Overview', href: '/dashboard' },
          { icon: Layers, label: 'Projects', href: '/projects' },
          { icon: Briefcase, label: 'Gigs', href: '/gigs' },
          { icon: ShieldCheck, label: 'Contracts', href: '/contracts' },
          { icon: AlertTriangle, label: 'Disputes', href: '/disputes' },
          { icon: BadgeCheck, label: 'Traceability Matrix', href: '/rtm' },
          { icon: Settings, label: 'Wallet & Settings', href: '/settings' },
        ];
      case 'FREELANCER':
        return [
          { icon: LayoutDashboard, label: 'Overview', href: '/dashboard' },
          { icon: Briefcase, label: 'Projects', href: '/projects' },
          { icon: Layers, label: 'Gigs', href: '/gigs' },
          { icon: ShieldCheck, label: 'My Contracts', href: '/contracts' },
          { icon: AlertTriangle, label: 'Disputes', href: '/disputes' },
          { icon: BadgeCheck, label: 'Traceability Matrix', href: '/rtm' },
          { icon: Settings, label: 'Wallet & Settings', href: '/settings' },
        ];
      case 'REVIEWER':
        return [
          { icon: LayoutDashboard, label: 'Overview', href: '/dashboard' },
          { icon: AlertTriangle, label: 'Dispute Cases', href: '/disputes' },
          { icon: ShieldCheck, label: 'Contracts', href: '/contracts' },
          { icon: Landmark, label: 'Ledger Audit', href: '/audit' },
          { icon: BadgeCheck, label: 'Traceability Matrix', href: '/rtm' },
          { icon: Settings, label: 'Settings', href: '/settings' },
        ];
      case 'ADMIN':
        return [
          { icon: LayoutDashboard, label: 'Overview', href: '/dashboard' },
          { icon: Landmark, label: 'Finance & Settlements', href: '/admin/finance' },
          { icon: ShieldCheck, label: 'Ledger Audit', href: '/audit' },
          { icon: Layers, label: 'All Projects', href: '/projects' },
          { icon: Briefcase, label: 'Gigs', href: '/gigs' },
          { icon: ShieldCheck, label: 'Contracts', href: '/contracts' },
          { icon: AlertTriangle, label: 'All Disputes', href: '/disputes' },
          { icon: BadgeCheck, label: 'Traceability Matrix', href: '/rtm' },
          { icon: Settings, label: 'System', href: '/settings' },
        ];
      default:
        return [];
    }
  };

  const isRouteActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
  };

  const getRouteLabel = (path: string): string => {
    if (!path || path === '/' || path === '/dashboard') return 'Overview';
    if (path.startsWith('/projects')) return 'Projects Marketplace';
    if (path.startsWith('/gigs')) return 'Service Gigs';
    if (path.startsWith('/contracts')) return 'Contracts Pipeline';
    if (path.startsWith('/disputes')) return 'Dispute Arbitration';
    if (path.startsWith('/audit')) return 'Ledger Audit';
    if (path.startsWith('/rtm')) return 'Traceability Matrix';
    if (path.startsWith('/settings')) return 'Wallet & Settings';
    if (path.startsWith('/admin/finance')) return 'Finance & Settlements';
    return 'Workspace';
  };

  const navItems = getNavItems();
  const currentOption = WORKSPACE_OPTIONS.find((opt) => opt.role === role) || WORKSPACE_OPTIONS[0];
  const formattedBalance = formatWalletInr(walletBalance, isBalanceLoading);
  const currentRouteLabel = getRouteLabel(pathname || '');

  return (
    <div className="min-h-screen bg-charcoal text-paper flex flex-col">
      {/* Sticky Architectural Two-Tier Top Command Chrome (Desktop) */}
      <div className="hidden md:block sticky top-0 z-40 bg-surface/92 backdrop-blur-md border-b border-line">
        {/* Tier 1: Global Command Bar */}
        <header className="h-14 border-b border-line/70">
          <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            {/* Left: Brand Lockup / Role Workspace Switcher */}
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/"
                className="flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-base rounded-lg py-1 pr-1 shrink-0"
              >
                <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center p-0.5 bg-surface-elevated border border-line shadow-xs shrink-0">
                  <Image
                    src="/assets/gigaflow-mark.png"
                    alt="GigaFlow Logo"
                    width={28}
                    height={28}
                    className="w-full h-full object-contain"
                    priority
                  />
                </div>
                <span className="font-display font-bold text-base tracking-tight text-paper leading-none">
                  GigaFlow
                </span>
              </Link>

              <span className="text-line-strong font-light select-none" aria-hidden="true">/</span>

              {/* Compact Workspace Role Switcher Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsRoleDropdownOpen((prev) => !prev)}
                  aria-expanded={isRoleDropdownOpen}
                  aria-haspopup="listbox"
                  aria-label="Switch workspace role"
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-surface-elevated/80 border border-line hover:border-brand-base/45 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-base cursor-pointer"
                >
                  <span className={`w-5 h-5 rounded flex items-center justify-center font-mono2 text-[10px] font-bold shrink-0 border ${currentOption.badgeColor}`}>
                    {currentOption.initial}
                  </span>
                  <span className="text-xs font-semibold text-paper whitespace-nowrap">{currentOption.label}</span>
                  <span className="hidden xl:inline text-[11px] font-mono2 text-paper-muted">
                    · {currentOption.sublabel}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-paper-muted transition-transform duration-150 ${isRoleDropdownOpen ? 'rotate-180 text-brand-base' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {isRoleDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="Available workspace roles"
                    className="absolute left-0 mt-2 w-68 bg-surface border border-line-strong rounded-xl shadow-md z-50 py-1.5 px-1.5 overflow-hidden animate-in fade-in duration-100"
                  >
                    <div className="px-2.5 py-1 text-[10px] font-mono2 uppercase tracking-wider font-bold text-paper-faint border-b border-line mb-1">
                      RBAC Workspace Switcher
                    </div>
                    {WORKSPACE_OPTIONS.map((opt) => {
                      const isSelected = opt.role === role;
                      return (
                        <button
                          key={opt.role}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleRoleSwitch(opt.role)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-surface-elevated transition-colors cursor-pointer ${
                            isSelected ? 'bg-surface-elevated' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-6 h-6 rounded flex items-center justify-center font-mono2 text-[10px] font-bold shrink-0 border ${opt.badgeColor}`}>
                              {opt.initial}
                            </div>
                            <div className="min-w-0">
                              <p className={`text-xs font-semibold truncate leading-snug ${isSelected ? 'text-brand-dark dark:text-brand-light' : 'text-paper'}`}>
                                {opt.label}
                              </p>
                              <p className="text-[10px] text-paper-faint truncate font-mono2">{opt.sublabel}</p>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-brand-base shrink-0 ml-2" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <span className="hidden lg:inline-block text-[11px] font-mono2 text-paper-faint truncate">
                {currentRouteLabel}
              </span>
            </div>

            {/* Right: Command Launcher + Wallet + Theme + Notifications + User Menu */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsCommandOpen(true)}
                aria-label="Open command palette"
                className="hidden lg:inline-flex items-center gap-2.5 h-8 px-3 rounded-lg border border-line bg-surface-elevated/70 text-xs text-paper-muted hover:text-paper hover:border-brand-base/45 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-paper-faint" aria-hidden="true" />
                <span>Quick Jump</span>
                <kbd className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-mono2 text-paper-faint">
                  ⌘K
                </kbd>
              </button>

              <Link
                href="/settings"
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-surface-elevated border border-line hover:border-brand-base/45 text-xs font-mono2 tabular-nums transition-colors"
              >
                <Wallet className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
                <strong className="text-paper font-semibold">{formattedBalance}</strong>
              </Link>

              <ThemePalettePicker size="sm" />
              <ThemeToggle size="sm" />
              <NotificationPopover notifications={notifications} />
              <div className="h-5 w-px bg-line mx-0.5" aria-hidden="true" />
              <UserProfileDropdown />
            </div>
          </div>
        </header>

        {/* Tier 2: Horizontal Module Tab Strip */}
        <div className="h-11 bg-charcoal/45">
          <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <nav
              aria-label="Workspace Navigation"
              className="flex items-center gap-1 h-full overflow-x-auto no-scrollbar min-w-0"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative h-full inline-flex items-center gap-2 px-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-paper font-semibold'
                        : 'text-paper-muted hover:text-paper'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-brand-base' : 'text-paper-faint'}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        className="absolute bottom-0 left-2 right-2 h-[2px] rounded-t-full bg-brand-base"
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="hidden xl:flex items-center gap-2 text-[11px] font-mono2 text-paper-faint shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span>Audit Engine · SHA-256</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between gap-2 px-3 py-2.5 border-b border-line bg-surface/95 backdrop-blur-md z-40 sticky top-0">
        <div className="flex items-center space-x-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-surface-elevated border border-line text-paper hover:border-line-strong cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <Link href="/" className="flex items-center space-x-2 min-w-0">
            <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center p-0.5 bg-surface-elevated border border-line shrink-0">
              <Image
                src="/assets/gigaflow-mark.png"
                alt="GigaFlow Logo"
                width={28}
                height={28}
                className="w-full h-full object-contain"
              />
            </div>
            <span className="hidden sm:inline font-display font-bold text-paper text-sm truncate">GigaFlow</span>
          </Link>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemePalettePicker size="sm" compact />
          <ThemeToggle size="sm" />
          <NotificationPopover notifications={notifications} onNavigate={() => setMobileMenuOpen(false)} />
          <div className="flex items-center relative">
            <select
              value={role}
              onChange={(e) => handleRoleSwitch(e.target.value as Role)}
              aria-label="Switch workspace role"
              className="bg-surface-elevated border border-line text-xs font-mono2 rounded-lg pl-2.5 pr-6 py-1.5 text-paper appearance-none focus:outline-none focus:ring-2 focus:ring-brand-base cursor-pointer h-8.5"
            >
              <option value="CLIENT" className="bg-surface text-paper">Client</option>
              <option value="FREELANCER" className="bg-surface text-paper">Engineer</option>
              <option value="REVIEWER" className="bg-surface text-paper">Reviewer</option>
              <option value="ADMIN" className="bg-surface text-paper">Admin</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-paper-faint absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          </div>
          <UserProfileDropdown />
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation drawer">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-surface border-r border-line p-5 flex flex-col justify-between shadow-xl z-10 animate-in slide-in-from-left duration-200 overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center p-0.5 bg-surface-elevated border border-line shrink-0">
                    <Image
                      src="/assets/gigaflow-mark.png"
                      alt="GigaFlow Logo"
                      width={28}
                      height={28}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <span className="font-display font-bold text-paper text-sm block leading-none">GigaFlow</span>
                    <span className="text-[10px] font-mono2 text-paper-faint uppercase">Escrow Protocol</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-paper-muted hover:text-paper hover:bg-surface-elevated cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-surface-elevated border border-line space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono2 uppercase text-paper-faint">Demo Persona</span>
                  <span className={`text-[10px] font-mono2 font-bold px-1.5 py-0.5 rounded border ${ROLE_BADGE_STYLES[role]}`}>
                    {role}
                  </span>
                </div>
                <p className="text-xs font-bold text-paper">{currentOption.label}</p>
                <p className="text-[11px] text-paper-muted font-mono2 truncate">{currentPersona.name}</p>
                <p className="text-sm font-display font-bold text-paper tabular-nums pt-0.5">
                  {formattedBalance}
                </p>
              </div>

              <nav className="space-y-1" aria-label="Mobile Navigation">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-surface-elevated text-paper font-semibold border border-line shadow-xs'
                          : 'text-paper-muted hover:text-paper hover:bg-surface-elevated/60'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand-base' : ''}`} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-line pt-4 mt-6 text-xs font-mono2 text-paper-faint">
              <p>Team 07 · KLE Tech Belagavi</p>
              <p className="text-[10px] text-paper-faint mt-0.5">Engine 01 · 02 · 03 · 04 Active</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Canvas */}
      <main className="flex-1 flex flex-col min-w-0 bg-charcoal">
        <div className="flex-1 max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-24 md:pb-12 overflow-x-clip">
          <div className="w-full animate-in fade-in duration-200 ease-out">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-line px-2 py-1.5 flex items-center justify-around shadow-md"
      >
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const isActive = isRouteActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-lg transition-colors min-w-[60px] ${
                isActive ? 'text-brand-dark dark:text-brand-light font-semibold' : 'text-paper-muted hover:text-paper'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-brand-base' : ''}`} aria-hidden="true" />
              <span className="text-[10px] font-mono2 mt-1 truncate max-w-[68px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Global Command Palette (⌘K / Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        navItems={navItems.map((n) => ({ label: n.label, href: n.href }))}
        onSwitchRole={handleRoleSwitch}
        activeRole={role}
      />
    </div>
  );
}
