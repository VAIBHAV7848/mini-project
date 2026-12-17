'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, RefreshCw, ArrowUpRight, Inbox } from 'lucide-react';
import { useRole } from './RoleContext';
import { getFsmBadgeClass } from '@/lib/fsm-badges';

export interface ActivityNotification {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  status?: string;
  amountInr?: number;
  timestamp: string;
  category: 'contract' | 'milestone' | 'dispute' | 'finance';
}

export interface ActivityNotificationsState {
  items: ActivityNotification[];
  unreadCount: number;
  isLoading: boolean;
  readIds: Set<string>;
  refresh: () => Promise<void>;
  markAllRead: () => void;
  markOneRead: (id: string) => void;
}

function formatInrCompact(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export function useActivityNotifications(): ActivityNotificationsState {
  const { role, currentPersona } = useRole();
  const [isLoading, setIsLoading] = useState(false);
  const [items, setItems] = useState<ActivityNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const storageKey = `gf_notifications_read_${currentPersona.id}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setReadIds(new Set(parsed.filter((v): v is string => typeof v === 'string')));
          return;
        }
      }
      setReadIds(new Set());
    } catch {
      setReadIds(new Set());
    }
  }, [storageKey]);

  const persistReadIds = useCallback(
    (next: Set<string>) => {
      setReadIds(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next).slice(-100)));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const refresh = useCallback(async () => {
    if (typeof fetch !== 'function') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setIsLoading(true);
    try {
      const headers = { 'x-user-id': currentPersona.id };
      const init = { headers, signal: controller.signal };
      const requests: Promise<Response | null>[] = [
        fetch('/api/contracts', init).catch(() => null),
        fetch('/api/disputes', init).catch(() => null),
      ];

      if (role === 'ADMIN') {
        requests.push(fetch('/api/admin/deposits', init).catch(() => null));
        requests.push(fetch('/api/admin/settlements', init).catch(() => null));
      }

      const [contractsRes, disputesRes, depositsRes, settlementsRes] = await Promise.all(requests);
      if (seq !== seqRef.current || controller.signal.aborted) return;

      const nextItems: ActivityNotification[] = [];

      if (contractsRes?.ok) {
        const payload = await contractsRes.json();
        const contracts = Array.isArray(payload?.data) ? payload.data : [];
        for (const c of contracts) {
          const projectTitle = c?.project?.title || 'Escrow Contract';
          const fallbackTs = c?.createdAt || new Date().toISOString();

          if (c?.status === 'AWAITING_DEPOSIT' && (role === 'CLIENT' || role === 'ADMIN')) {
            nextItems.push({
              id: `contract-deposit-${c.id}`,
              title: 'Escrow Deposit Required',
              subtitle: projectTitle,
              href: '/contracts',
              status: 'AWAITING_DEPOSIT',
              amountInr: typeof c.totalAmount === 'number' ? c.totalAmount : undefined,
              timestamp: fallbackTs,
              category: 'contract',
            });
          }

          const milestones = Array.isArray(c?.milestones) ? c.milestones : [];
          for (const m of milestones) {
            const actionable =
              (role === 'CLIENT' && ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REVIEW_TIMEOUT', 'DISPUTED'].includes(m.status)) ||
              (role === 'FREELANCER' && ['FUNDED', 'IN_PROGRESS', 'APPROVED', 'RELEASED', 'REVIEW_TIMEOUT', 'DISPUTED'].includes(m.status)) ||
              (role === 'REVIEWER' && ['DISPUTED', 'REVIEW_TIMEOUT'].includes(m.status)) ||
              (role === 'ADMIN' && ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'SETTLING', 'REVIEW_TIMEOUT', 'DISPUTED'].includes(m.status));

            if (!actionable) continue;

            const actionHint =
              m.status === 'SUBMITTED' || m.status === 'UNDER_REVIEW'
                ? role === 'CLIENT'
                  ? 'Review deliverable & approve escrow release'
                  : 'Deliverable queued for client review'
                : m.status === 'FUNDED'
                ? 'Escrow locked — ready to start work'
                : m.status === 'APPROVED'
                ? 'Approved — pending settlement release'
                : m.status === 'REVIEW_TIMEOUT'
                ? 'Review window expired — auto-claim eligible'
                : m.status === 'DISPUTED'
                ? 'Milestone frozen under dispute'
                : `${m.title}`;

            nextItems.push({
              id: `milestone-${m.id}-${m.status}`,
              title: m.title || 'Milestone Update',
              subtitle: `${projectTitle} · ${actionHint}`,
              href: m.status === 'DISPUTED' ? '/disputes' : '/dashboard',
              status: m.status,
              amountInr: typeof m.amount === 'number' ? m.amount : undefined,
              timestamp: m?.deliverable?.submittedAt || m?.reviewDeadline || fallbackTs,
              category: 'milestone',
            });
          }
        }
      }

      if (disputesRes?.ok) {
        const payload = await disputesRes.json();
        const disputes = Array.isArray(payload?.data) ? payload.data : [];
        for (const d of disputes) {
          const milestoneTitle = d?.milestone?.title || 'Disputed Milestone';
          const isOpen = d?.status === 'OPEN' || d?.status === 'UNDER_REVIEW';
          nextItems.push({
            id: `dispute-${d.id}-${d.status}`,
            title: isOpen ? 'Arbitration Case Active' : 'Dispute Ruling Finalized',
            subtitle: `${milestoneTitle} · ${d?.reason || d?.status}`,
            href: '/disputes',
            status: d?.milestone?.status || (isOpen ? 'DISPUTED' : 'RELEASED'),
            amountInr: typeof d?.milestone?.amount === 'number' ? d.milestone.amount : undefined,
            timestamp: d?.createdAt || new Date().toISOString(),
            category: 'dispute',
          });
        }
      }

      if (role === 'ADMIN' && depositsRes?.ok) {
        const payload = await depositsRes.json();
        const deposits = Array.isArray(payload?.data) ? payload.data : [];
        for (const dep of deposits) {
          nextItems.push({
            id: `deposit-${dep.id}-${dep.status}`,
            title: 'Pending UPI Verification',
            subtitle: `${dep.clientName || 'Client'} · UTR ${dep.clientUtr || dep.orderId}`,
            href: '/admin/finance',
            status: dep.status === 'PENDING_REVIEW' ? 'UNDER_REVIEW' : 'AWAITING_DEPOSIT',
            amountInr: typeof dep.amount === 'number' ? dep.amount : undefined,
            timestamp: dep.createdAt || new Date().toISOString(),
            category: 'finance',
          });
        }
      }

      if (role === 'ADMIN' && settlementsRes?.ok) {
        const payload = await settlementsRes.json();
        const settlements = Array.isArray(payload?.data) ? payload.data : [];
        for (const st of settlements) {
          nextItems.push({
            id: `settlement-${st.id}-${st.status}`,
            title: 'Settlement Queue Item',
            subtitle: `${st.freelancerName || 'Freelancer'} · ${st.milestoneTitle || st.projectTitle}`,
            href: '/admin/finance',
            status: st.milestoneStatus || 'SETTLING',
            amountInr: typeof st.netDisbursed === 'number' ? st.netDisbursed : undefined,
            timestamp: st.createdAt || new Date().toISOString(),
            category: 'finance',
          });
        }
      }

      if (seq !== seqRef.current || controller.signal.aborted) return;
      nextItems.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      setItems(nextItems.slice(0, 12));
    } catch {
      // Fail quietly if API is unreachable or aborted
    } finally {
      if (seq === seqRef.current && !controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [currentPersona.id, role]);

  useEffect(() => {
    setItems([]);
    refresh();
    return () => {
      abortRef.current?.abort();
    };
  }, [refresh]);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds]
  );

  const markAllRead = useCallback(() => {
    const next = new Set(readIds);
    for (const item of items) {
      next.add(item.id);
    }
    persistReadIds(next);
  }, [items, persistReadIds, readIds]);

  const markOneRead = useCallback(
    (id: string) => {
      if (!readIds.has(id)) {
        const next = new Set(readIds);
        next.add(id);
        persistReadIds(next);
      }
    },
    [persistReadIds, readIds]
  );

  return { items, unreadCount, isLoading, readIds, refresh, markAllRead, markOneRead };
}

interface NotificationPopoverProps {
  notifications: ActivityNotificationsState;
  onNavigate?: () => void;
}

export function NotificationPopover({ notifications, onNavigate }: NotificationPopoverProps) {
  const { role, currentPersona } = useRole();
  const { items, unreadCount, isLoading, readIds, refresh, markAllRead, markOneRead } = notifications;
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !isOpen;
          setIsOpen(nextOpen);
          if (nextOpen) {
            refresh();
          }
        }}
        aria-label="Notifications"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-line bg-surface-elevated text-paper-muted hover:text-paper hover:border-brand-base/50 transition-[color,border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-base cursor-pointer"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-base text-brand-fg text-[10px] font-mono2 font-bold flex items-center justify-center border border-surface shadow-xs tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Recent protocol activity"
          className="fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 w-auto sm:w-96 max-w-none sm:max-w-[24rem] bg-surface border border-line-strong rounded-2xl shadow-md z-50 overflow-hidden animate-in fade-in duration-150"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-surface-elevated/60">
            <div>
              <h3 className="font-display text-sm font-bold text-paper leading-tight">
                Activity Feed
              </h3>
              <p className="text-[11px] font-mono2 text-paper-faint tabular-nums">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} · {role}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={refresh}
                disabled={isLoading}
                aria-label="Refresh notifications"
                className="p-1.5 rounded-lg text-paper-muted hover:text-paper hover:bg-surface-highlight transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
              {items.length > 0 && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-brand-dark dark:text-brand-light hover:bg-brand-tint transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {/* Notification Items */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-line">
            {isLoading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-paper-faint font-mono2">
                Syncing escrow telemetry...
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <div className="w-10 h-10 rounded-full bg-surface-elevated border border-line mx-auto mb-3 flex items-center justify-center text-paper-faint">
                  <Inbox className="w-4 h-4" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-paper">No pending alerts</p>
                <p className="text-xs text-paper-muted mt-1">
                  Contract, milestone, and dispute updates for {currentPersona.name} will appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      markOneRead(item.id);
                      setIsOpen(false);
                      onNavigate?.();
                    }}
                    className={`block px-4 py-3 hover:bg-surface-elevated/80 transition-colors ${
                      isUnread ? 'bg-brand-tint/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {isUnread && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-brand-base shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <p className="text-xs font-semibold text-paper truncate">
                            {item.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-paper-muted mt-0.5 line-clamp-2">
                          {item.subtitle}
                        </p>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {item.status && (
                            <span className={`${getFsmBadgeClass(item.status)} text-[10px]! py-0! px-2!`}>
                              {item.status.replace(/_/g, ' ')}
                            </span>
                          )}
                          {typeof item.amountInr === 'number' && (
                            <span className="text-[11px] font-mono2 font-semibold text-paper tabular-nums">
                              {formatInrCompact(item.amountInr)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] font-mono2 text-paper-faint tabular-nums">
                          {formatRelativeTime(item.timestamp)}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-paper-faint" aria-hidden="true" />
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
