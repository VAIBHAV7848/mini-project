'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useRole } from '@/components/layout/RoleContext';
import { getFsmBadgeMeta } from '@/lib/fsm-badges';
import {
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Database,
  Hash,
  Search,
  Copy,
  Check,
  RefreshCw,
  Lock,
  ArrowRight,
  Filter,
  Sparkles,
  Send,
} from 'lucide-react';

interface AuditLog {
  id: string;
  actorId: string;
  entityName: string;
  entityId: string;
  action: string;
  previousState: string | null;
  newState: string | null;
  prevHash: string;
  verificationHash: string;
  timestamp: string;
}

interface IntegrityInfo {
  isValid?: boolean;
  valid?: boolean;
  totalVerified?: number;
  totalChecked?: number;
  tamperedRecordIds?: string[];
  brokenAt?: number;
}

interface AuditData {
  integrity: IntegrityInfo;
  totalRecords: number;
  logs: AuditLog[];
}

interface AuditCopilotResult {
  question: string;
  answer: string;
  citations: Array<{
    sourceType: string;
    sourceId: string;
    title: string;
    similarityScore: number;
  }>;
  generationMode: 'GROQ_RAG' | 'DETERMINISTIC_FALLBACK';
}

// Roles that have API access
const AUDITOR_ROLES = ['ADMIN', 'REVIEWER'];

export default function AuditPage() {
  const { role, currentPersona } = useRole();
  const [data, setData] = useState<AuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [copilotQuestion, setCopilotQuestion] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [copilotResult, setCopilotResult] = useState<AuditCopilotResult | null>(null);

  const isAuditor = AUDITOR_ROLES.includes(role);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/audit-logs', {
        headers: { 'x-user-id': currentPersona.id }
      });
      if (res.status === 403) {
        setError('ACCESS_DENIED');
        return;
      }
      const result = await res.json();
      if (result.success) {
        setData(result.data);
      } else {
        setError(result.error?.message || 'Failed to load audit logs.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [currentPersona.id]);

  useEffect(() => {
    if (!isAuditor) {
      setLoading(false);
      setError('ACCESS_DENIED');
      return;
    }
    fetchData();
  }, [fetchData, isAuditor]);

  const handleCopy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      setTimeout(() => setCopiedHash(null), 2000);
    } catch { /* ignore */ }
  };

  const handleAskAuditCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = copilotQuestion.trim();
    if (q.length < 4) return;
    setCopilotLoading(true);
    setCopilotError(null);
    try {
      const res = await fetch('/api/audit-logs/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setCopilotError(json?.error?.message || 'Audit Copilot query failed.');
        return;
      }
      setCopilotResult(json.data as AuditCopilotResult);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Network error querying Audit Copilot.');
    } finally {
      setCopilotLoading(false);
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).format(date);
    } catch {
      return isoString;
    }
  };

  const truncateHash = (str: string, len: number) => {
    if (!str) return '';
    return str.substring(0, len) + (str.length > len ? '…' : '');
  };

  // Derive unique action types for filter
  const actionTypes = useMemo(() => {
    if (!data) return [];
    const unique = [...new Set(data.logs.map((l) => l.action))];
    return unique.sort();
  }, [data]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    if (!data) return [];
    return data.logs.filter((log) => {
      const matchesAction = actionFilter === 'ALL' || log.action === actionFilter;
      const matchesSearch =
        searchQuery === '' ||
        log.entityName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.entityId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.actorId.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesAction && matchesSearch;
    });
  }, [data, searchQuery, actionFilter]);

  const integrityValid = data ? (data.integrity.isValid ?? data.integrity.valid) : false;

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        <div className="border-b border-line pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">System Administration</p>
            <h1 className="font-display text-2xl font-bold text-paper tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-dark dark:text-brand-light" aria-hidden="true" />
              Hash-Chained Audit Trail
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium">
              Append-only immutable action log with SHA-256 chain integrity verification.
            </p>
          </div>
          {isAuditor && !loading && data && (
            <button type="button" onClick={() => { setLoading(true); fetchData(); }} className="btn btn-sm btn-secondary self-start">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          )}
        </div>

        {/* Access Denied Guard — CLIENT/FREELANCER */}
        {error === 'ACCESS_DENIED' ? (
          <div className="flex flex-col items-center gap-4 p-8 rounded-panel bg-surface border border-line text-center">
            <div className="w-12 h-12 rounded-xl bg-warning-tint border border-warning/30 flex items-center justify-center">
              <Lock className="w-6 h-6 text-warning dark:text-warning-light" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-paper">Restricted to Auditors</h3>
              <p className="text-sm text-paper-muted mt-1 max-w-md mx-auto">
                The Hash-Chained Audit Trail is accessible only to <strong>Reviewer</strong> and <strong>Admin</strong> roles.
                Switch to an authorized role using the Demo Role Switcher in the sidebar to inspect the audit log.
              </p>
            </div>
            <span className="badge badge-warning">Current Role: {role}</span>
          </div>
        ) : loading ? (
          /* Skeleton Loading */
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card p-4">
                  <div className="h-3 w-24 bg-surface-highlight rounded animate-pulse mb-3" />
                  <div className="h-7 w-16 bg-surface-highlight rounded animate-pulse" />
                </div>
              ))}
            </div>
            <div className="card p-0 overflow-hidden">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="p-4 border-b border-line flex items-center gap-4">
                  <div className="h-4 w-10 bg-surface-highlight rounded animate-pulse" />
                  <div className="h-4 w-32 bg-surface-highlight rounded animate-pulse flex-1" />
                  <div className="h-4 w-20 bg-surface-highlight rounded animate-pulse" />
                  <div className="h-4 w-28 bg-surface-highlight rounded animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : !data ? (
          <div className="flex items-center gap-4 p-5 rounded-panel bg-danger-tint border border-danger/30">
            <AlertTriangle className="w-5 h-5 text-danger dark:text-danger-light shrink-0" />
            <div className="flex-1">
              <h3 className="font-display text-sm font-bold text-paper">Failed to load audit logs</h3>
              <p className="text-xs text-paper-muted mt-0.5">{error || 'Unknown error.'}</p>
            </div>
            <button type="button" onClick={() => { setLoading(true); fetchData(); }} className="btn btn-sm btn-secondary">
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Hash-Chain Integrity Banner */}
            {integrityValid ? (
              <div className="flex items-center gap-3 p-4 rounded-panel bg-success-tint border border-success/30">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-success dark:text-success-light" aria-hidden="true" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-paper">
                    Chain Integrity: VERIFIED ✓
                  </p>
                  <p className="text-xs text-paper-muted mt-0.5 font-mono2 tabular-nums">
                    {data.integrity.totalVerified ?? data.integrity.totalChecked ?? data.logs.length} records verified · Zero tampering detected · Genesis → Tip intact
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 p-4 rounded-panel bg-danger-tint border border-danger/30">
                <AlertTriangle className="w-5 h-5 shrink-0 text-danger dark:text-danger-light" aria-hidden="true" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-paper">
                    Chain Integrity: BROKEN
                  </p>
                  <p className="text-xs text-paper-muted mt-0.5">
                    Tampered records detected ({data.integrity.tamperedRecordIds?.length || 1} issues)
                  </p>
                </div>
              </div>
            )}

            {/* Connected Summary Stats Strip */}
            <div className="bento-strip grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line shadow-xs">
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-1.5 text-paper-faint text-[11px] font-mono2 uppercase tracking-wider font-semibold">
                  <Database className="w-3.5 h-3.5" />
                  <span>Total Records</span>
                </div>
                <div className="font-display text-2xl font-bold text-paper tabular-nums">
                  {data.totalRecords}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-1.5 text-paper-faint text-[11px] font-mono2 uppercase tracking-wider font-semibold">
                  <Hash className="w-3.5 h-3.5" />
                  <span>Chain Status</span>
                </div>
                <div className={`font-display text-2xl font-bold ${integrityValid ? 'text-success dark:text-success-light' : 'text-danger dark:text-danger-light'}`}>
                  {integrityValid ? 'Valid' : 'Broken'}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-1.5 text-paper-faint text-[11px] font-mono2 uppercase tracking-wider font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Latest Entry</span>
                </div>
                <div className="font-display text-base font-bold text-paper font-mono2 tabular-nums">
                  {data.logs.length > 0 ? formatDate(data.logs[0].timestamp) : 'N/A'}
                </div>
              </div>
            </div>

            {/* Audit RAG Copilot */}
            <div className="bg-surface rounded-panel border border-line p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-base" aria-hidden="true" />
                  <h2 className="text-xs font-mono2 uppercase tracking-wider font-bold text-paper">
                    Audit &amp; Ledger RAG Copilot
                  </h2>
                </div>
                <span className="text-[11px] font-mono2 text-paper-faint">
                  Grounded in hash-chained audit logs &amp; escrow policy
                </span>
              </div>

              <form onSubmit={handleAskAuditCopilot} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={copilotQuestion}
                  onChange={(e) => setCopilotQuestion(e.target.value)}
                  placeholder="Ask about audit events, disputes, settlements, or chain integrity..."
                  className="flex-1 px-3 py-2 bg-surface-elevated border border-line rounded-lg text-sm text-paper placeholder:text-paper-faint focus:outline-none focus:border-brand-base"
                />
                <button
                  type="submit"
                  disabled={copilotLoading || copilotQuestion.trim().length < 4}
                  className="btn btn-sm btn-primary shrink-0"
                >
                  {copilotLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ask Copilot</span>
                    </>
                  )}
                </button>
              </form>

              {copilotError && (
                <p className="text-xs text-danger dark:text-danger-light">{copilotError}</p>
              )}

              {copilotResult && (
                <div className="p-3.5 rounded-xl bg-surface-elevated border border-line space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="badge badge-brand">
                      {copilotResult.generationMode === 'GROQ_RAG' ? 'Groq RAG Synthesis' : 'Deterministic Summary'}
                    </span>
                    <span className="text-[11px] font-mono2 text-paper-faint">
                      {copilotResult.citations.length} source(s) cited
                    </span>
                  </div>
                  <p className="text-xs text-paper leading-relaxed whitespace-pre-wrap">{copilotResult.answer}</p>
                  {copilotResult.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {copilotResult.citations.map((c) => (
                        <span
                          key={`${c.sourceType}-${c.sourceId}`}
                          className="px-2 py-0.5 rounded bg-surface border border-line text-[10px] font-mono2 text-paper-muted"
                        >
                          [{c.sourceType}] {c.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Search & Filter Bar */}
            <div className="bg-surface rounded-panel border border-line p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-paper-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by entity, action, actor ID..."
                  className="w-full pl-9 pr-4 py-2 bg-surface-elevated border border-line rounded-lg text-sm text-paper placeholder:text-paper-faint focus:outline-none focus:border-brand-base"
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-paper-faint" />
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="px-3 py-2 bg-surface-elevated border border-line rounded-lg text-xs font-mono2 text-paper focus:outline-none focus:border-brand-base cursor-pointer"
                >
                  <option value="ALL">All Actions</option>
                  {actionTypes.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            {filteredLogs.length === 0 ? (
               <div className="flex items-center gap-4 p-5 rounded-panel bg-surface border border-line">
                 <div className="w-8 h-8 rounded-md bg-surface-elevated border border-line flex items-center justify-center shrink-0">
                   <ShieldCheck className="w-4 h-4 text-paper-faint" aria-hidden="true" />
                 </div>
                 <div>
                   <h3 className="font-display text-sm font-bold text-paper">No matching logs</h3>
                   <p className="text-[13px] text-paper-muted">
                     {data.logs.length === 0 ? 'The audit trail is currently empty.' : 'No logs match the active filter criteria.'}
                   </p>
                 </div>
               </div>
            ) : (
              <div className="rounded-panel border border-line overflow-hidden bg-surface">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse divide-y divide-line text-left">
                    <thead>
                      <tr>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">#</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">Timestamp</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">Actor ID</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">Entity</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">Action</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">State Transition</th>
                        <th scope="col" className="px-4 py-3 bg-surface-elevated text-paper-faint font-mono2 text-[11px] uppercase tracking-wider font-semibold">Hash Chain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredLogs.map((log, index) => {
                        const prevBadge = log.previousState ? getFsmBadgeMeta(log.previousState) : null;
                        const newBadge = log.newState ? getFsmBadgeMeta(log.newState) : null;
                        return (
                          <tr key={log.id} className="hover:bg-surface-elevated/50 transition-colors">
                            <td className="px-4 py-3 text-sm text-paper-muted font-mono2 tabular-nums">{data.totalRecords - index}</td>
                            <td className="px-4 py-3 text-sm text-paper-muted font-mono2 whitespace-nowrap tabular-nums">{formatDate(log.timestamp)}</td>
                            <td className="px-4 py-3 text-sm text-paper-muted font-mono2" title={log.actorId}>
                              {truncateHash(log.actorId, 8)}
                            </td>
                            <td className="px-4 py-3 text-sm text-paper-muted">
                              {log.entityName} <span className="font-mono2 text-paper-faint">({truncateHash(log.entityId, 8)})</span>
                            </td>
                            <td className="px-4 py-3 text-sm text-paper font-medium">{log.action}</td>
                            <td className="px-4 py-3 text-sm text-paper-muted">
                              {log.previousState ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={prevBadge?.className || 'badge badge-default'}>{prevBadge?.label || log.previousState}</span>
                                  <ArrowRight className="w-3 h-3 text-paper-faint shrink-0" />
                                  <span className={newBadge?.className || 'badge badge-default'}>{newBadge?.label || log.newState}</span>
                                </div>
                              ) : (
                                <span className={newBadge?.className || ''}>{newBadge?.label || log.newState || '—'}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm text-paper-muted font-mono2">
                              <div className="flex items-center gap-1">
                                <span title={log.verificationHash} className="tabular-nums">{truncateHash(log.verificationHash, 12)}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(log.verificationHash)}
                                  className="p-0.5 rounded hover:bg-surface-highlight transition-colors"
                                  title="Copy full hash"
                                >
                                  {copiedHash === log.verificationHash ? (
                                    <Check className="w-3 h-3 text-success dark:text-success-light" />
                                  ) : (
                                    <Copy className="w-3 h-3 text-paper-faint" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
