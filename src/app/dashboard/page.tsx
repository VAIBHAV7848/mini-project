'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Dialog } from '@/components/ui/Dialog';
import { useRole } from '@/components/layout/RoleContext';
import { useToast } from '@/components/ui/Toast';
import { getFsmBadgeClass } from '@/lib/fsm-badges';
import { getMilestoneLifecycleActions, getWaitingStatusLabel } from '@/lib/dashboard-lifecycle';
import {
  ShieldCheck,
  Lock,
  Unlock,
  AlertTriangle,
  FileCheck2,
  RefreshCw,
  Clock,
  Layers,
  CheckCircle2,
  ArrowRight,
  Loader2,
  CheckCircle,
  XCircle,
  FileText,
  Upload,
  Wallet,
  PlusCircle,
  Copy,
  Check,
  Landmark,
  Activity,
} from 'lucide-react';
import { UpiTopUpModal } from '@/components/payments/UpiTopUpModal';
import { calculateFileSha256, formatBytes } from '@/lib/crypto-hash';
import { uploadDeliverableArtifact, type DeliverableUploadProgress } from '@/lib/deliverable-upload';
import { MilestoneFsmGraph } from '@/components/milestones/MilestoneFsmGraph';
import { DeliverableInspector } from '@/components/evidence/DeliverableInspector';
import { ProjectProgressCard } from '@/components/milestones/ProjectProgressCard';

interface MilestoneItem {
  id: string;
  title: string;
  amount: number;
  status: string;
  sequenceOrder: number;
  reviewDeadline?: string | null;
  deliverable?: {
    id: string;
    fileName: string;
    fileUrl: string;
    sha256Checksum: string;
    submissionNotes?: string | null;
    submittedAt?: string;
  } | null;
}

interface ContractItem {
  id: string;
  project: { title: string; budget: number };
  client: { name: string };
  freelancer: { name: string };
  totalAmount: number;
  escrowBalance: number;
  status: string;
  milestones: MilestoneItem[];
}

interface AttentionItem {
  contractId: string;
  milestoneId?: string;
  title: string;
  milestone: string;
  amount: number;
  detail: string;
  action?: string;
  actionLabel?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  link?: string;
}

const TERMINAL = new Set(['RELEASED', 'REFUNDED']);

function isDone(status: string) {
  return status === 'APPROVED' || status === 'RELEASED' || status === 'REFUNDED';
}

function isCurrent(status: string) {
  return (
    status === 'IN_PROGRESS' ||
    status === 'SUBMITTED' ||
    status === 'UNDER_REVIEW' ||
    status === 'REVIEW_TIMEOUT' ||
    status === 'FUNDED'
  );
}

function formatSyncTime(date: Date | null): string {
  if (!date) return '—';
  return date.toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading escrow workspace">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="bg-surface border border-line rounded-2xl p-4 shadow-xs animate-pulse space-y-2.5"
          >
            <div className="h-3 w-24 bg-surface-highlight rounded" />
            <div className="h-7 w-32 bg-surface-elevated rounded" />
            <div className="h-2.5 w-20 bg-surface-elevated rounded" />
          </div>
        ))}
      </div>
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="bg-surface border border-line rounded-2xl p-6 shadow-xs animate-pulse space-y-4"
        >
          <div className="flex justify-between items-center">
            <div className="space-y-2">
              <div className="h-5 w-60 bg-surface-highlight rounded" />
              <div className="h-3.5 w-40 bg-surface-elevated rounded" />
            </div>
            <div className="h-6 w-24 bg-surface-elevated rounded-full" />
          </div>
          <div className="h-24 w-full bg-surface-elevated rounded-xl" />
          <div className="h-14 w-full bg-surface-elevated rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { role, currentPersona, walletBalance: contextBalance, refreshSession } = useRole();
  const toast = useToast();

  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'error' | 'paused';
    lastSyncedAt: Date | null;
    errorMessage: string | null;
  }>({ status: 'idle', lastSyncedAt: null, errorMessage: null });

  const [activePollContractId, setActivePollContractId] = useState<string | null>(null);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number>(0);

  const contractsAbortRef = useRef<AbortController | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const submittingTxRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [copiedChecksum, setCopiedChecksum] = useState(false);

  useEffect(() => {
    if (typeof contextBalance === 'number') {
      setWalletBalance(contextBalance);
    }
  }, [contextBalance]);

  useEffect(() => {
    return () => {
      contractsAbortRef.current?.abort();
      pollAbortRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const fetchWalletBalance = useCallback(async () => {
    if (!currentPersona?.id) return;
    try {
      const res = await fetch('/api/auth/session', {
        headers: { 'x-user-id': currentPersona.id },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.data?.balance !== undefined) {
        setWalletBalance(data.data.balance);
      }
    } catch {
      // Non-blocking fallback
    }
  }, [currentPersona?.id]);

  useEffect(() => {
    fetchWalletBalance();
  }, [fetchWalletBalance]);

  const [transactionState, setTransactionState] = useState<{
    isOpen: boolean;
    action: string;
    contractId: string | null;
    milestoneId: string | null;
    status: 'idle' | 'processing' | 'success' | 'error';
    message?: string;
    sha256Checksum?: string;
  }>({ isOpen: false, action: '', contractId: null, milestoneId: null, status: 'idle' });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileChecksum, setFileChecksum] = useState<string>('');
  const [isHashing, setIsHashing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<DeliverableUploadProgress | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [disputeReason, setDisputeReason] = useState('');

  const processSelectedFile = async (file: File) => {
    setSelectedFile(file);
    setFileChecksum('');
    setCopiedChecksum(false);
    setIsHashing(true);
    try {
      const hash = await calculateFileSha256(file);
      setFileChecksum(hash);
    } catch (err) {
      console.error('Hashing failed:', err);
      toast.error('Hash Computation Failed', 'Could not digest selected file via Web Crypto API.');
    } finally {
      setIsHashing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleFileDropOnZone = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleCopyChecksum = (value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedChecksum(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedChecksum(false), 1500);
  };

  const fetchContracts = useCallback(
    async (silent = false) => {
      if (!currentPersona?.id) return;
      contractsAbortRef.current?.abort();
      const controller = new AbortController();
      contractsAbortRef.current = controller;

      if (!silent) {
        setLoading(true);
      }
      setFetchError(null);
      setSyncState((prev) => ({ ...prev, status: 'syncing', errorMessage: null }));

      try {
        const res = await fetch('/api/contracts', {
          headers: { 'x-user-id': currentPersona.id },
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (!res.ok || !data.success) {
          const msg = data?.error?.message || `Failed to load contracts (HTTP ${res.status}).`;
          setFetchError(msg);
          setSyncState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
          return;
        }

        setContracts(data.data || []);
        setSyncState({
          status: 'synced',
          lastSyncedAt: new Date(),
          errorMessage: null,
        });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Network error syncing contract ledger.';
        setFetchError(msg);
        setSyncState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [currentPersona?.id]
  );

  useEffect(() => {
    setActivePollContractId(null);
    fetchContracts(false);
  }, [role, fetchContracts]);

  // Smart visibility-aware 5s polling with AbortController & error surfacing
  useEffect(() => {
    if (!activePollContractId || !currentPersona?.id) return;

    const pollOnce = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        setSyncState((prev) => ({ ...prev, status: 'paused' }));
        return;
      }

      pollAbortRef.current?.abort();
      const controller = new AbortController();
      pollAbortRef.current = controller;

      setSyncState((prev) => ({ ...prev, status: 'syncing' }));
      try {
        const res = await fetch(`/api/contracts/${activePollContractId}/milestones`, {
          headers: { 'x-user-id': currentPersona.id },
          signal: controller.signal,
        });
        const result = await res.json();
        if (controller.signal.aborted) return;

        if (!res.ok || !result.success) {
          const msg = result?.error?.message || `Auto-sync error (HTTP ${res.status})`;
          setSyncState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
          return;
        }

        setContracts((prev) =>
          prev.map((c) =>
            c.id === activePollContractId
              ? {
                  ...c,
                  status: result.data.status,
                  escrowBalance: result.data.escrowBalance,
                  milestones: result.data.milestones,
                }
              : c
          )
        );
        setSyncState({
          status: 'synced',
          lastSyncedAt: new Date(),
          errorMessage: null,
        });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Auto-sync lost connection.';
        setSyncState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void pollOnce();
      } else {
        pollAbortRef.current?.abort();
        setSyncState((prev) => ({ ...prev, status: 'paused' }));
      }
    };

    const interval = setInterval(() => {
      void pollOnce();
    }, 5000);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      pollAbortRef.current?.abort();
    };
  }, [activePollContractId, currentPersona?.id]);

  const kpiStats = useMemo(() => {
    let escrowLocked = 0;
    let releasedInr = 0;
    let activeMilestones = 0;
    let openDisputes = 0;

    for (const c of contracts) {
      escrowLocked += c.escrowBalance || 0;
      for (const m of c.milestones ?? []) {
        if (m.status === 'RELEASED') {
          releasedInr += m.amount || 0;
        }
        if (!TERMINAL.has(m.status)) {
          activeMilestones += 1;
        }
        if (m.status === 'DISPUTED') {
          openDisputes += 1;
        }
      }
    }

    return { escrowLocked, releasedInr, activeMilestones, openDisputes };
  }, [contracts]);

  const attention: AttentionItem[] = useMemo(() => {
    const items: AttentionItem[] = [];
    for (const c of contracts) {
      const projectTitle = c.project?.title || 'Contract Agreement';
      if (role === 'CLIENT' && c.status === 'AWAITING_DEPOSIT') {
        items.push({
          contractId: c.id,
          title: projectTitle,
          milestone: 'Deposit required',
          amount: c.totalAmount,
          detail: 'Fund escrow to unlock milestone work.',
          action: 'DEPOSIT',
          actionLabel: 'Deposit escrow',
          variant: 'primary',
        });
      }

      for (const m of c.milestones ?? []) {
        const milestoneTag = `Milestone ${String(m.sequenceOrder).padStart(2, '0')} · ${m.title}`;
        if (role === 'CLIENT') {
          if (m.status === 'SUBMITTED' || m.status === 'UNDER_REVIEW') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Deliverable submitted — review SHA-256 proof.',
              action: 'APPROVE_MILESTONE',
              actionLabel: 'Review & approve',
              variant: 'primary',
            });
          } else if (m.status === 'APPROVED' || m.status === 'REVIEW_TIMEOUT') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail:
                m.status === 'REVIEW_TIMEOUT'
                  ? 'Review window expired — settle escrow.'
                  : 'Milestone approved — ready for release.',
              action: 'RELEASE_ESCROW',
              actionLabel: 'Release funds',
              variant: 'primary',
            });
          } else if (m.status === 'DISPUTED') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Dispute active — under reviewer arbitration.',
              link: '/disputes',
              actionLabel: 'View dispute',
              variant: 'secondary',
            });
          }
        } else if (role === 'FREELANCER') {
          if (m.status === 'FUNDED') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Funds locked — work can begin.',
              action: 'START_WORK',
              actionLabel: 'Start work',
              variant: 'primary',
            });
          } else if (m.status === 'IN_PROGRESS') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Work in progress — submit SHA-256 evidence.',
              action: 'SUBMIT_DELIVERABLE',
              actionLabel: 'Submit deliverable',
              variant: 'primary',
            });
          } else if (m.status === 'REVIEW_TIMEOUT') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: '7-day review window elapsed — claim escrow payout.',
              action: 'RELEASE_ESCROW',
              actionLabel: 'Claim timeout release',
              variant: 'primary',
            });
          } else if (m.status === 'DISPUTED') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Dispute active — submit counter-evidence if needed.',
              link: '/disputes',
              actionLabel: 'View dispute',
              variant: 'secondary',
            });
          }
        } else if (role === 'REVIEWER' && m.status === 'DISPUTED') {
          items.push({
            contractId: c.id,
            milestoneId: m.id,
            title: projectTitle,
            milestone: milestoneTag,
            amount: m.amount,
            detail: 'Dispute frozen — arbitration ruling required.',
            link: '/disputes',
            actionLabel: 'Open case file',
            variant: 'primary',
          });
        } else if (role === 'ADMIN') {
          if (m.status === 'APPROVED' || m.status === 'REVIEW_TIMEOUT') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Ready for escrow release authorization.',
              action: 'RELEASE_ESCROW',
              actionLabel: 'Release funds',
              variant: 'primary',
            });
          } else if (m.status === 'DISPUTED') {
            items.push({
              contractId: c.id,
              milestoneId: m.id,
              title: projectTitle,
              milestone: milestoneTag,
              amount: m.amount,
              detail: 'Dispute escalation active.',
              link: '/disputes',
              actionLabel: 'Open case file',
              variant: 'secondary',
            });
          }
        }
      }
    }
    return items;
  }, [contracts, role]);

  const initiateTransaction = (contractId: string, action: string, milestoneId?: string) => {
    setSelectedFile(null);
    setFileChecksum('');
    setIsHashing(false);
    setUploadProgress(null);
    setIsDraggingFile(false);
    setCopiedChecksum(false);
    setSubmissionNotes('');
    setDisputeReason('');
    setTransactionState({
      isOpen: true,
      action,
      contractId,
      milestoneId: milestoneId || null,
      status: 'idle',
    });
  };

  const executeTransaction = async () => {
    if (submittingTxRef.current || transactionState.status === 'processing') return;
    const { contractId, action, milestoneId } = transactionState;
    if (!contractId) return;

    submittingTxRef.current = true;
    setUploadProgress(null);
    setTransactionState((prev) => ({ ...prev, status: 'processing' }));

    try {
      const payload: Record<string, unknown> = {
        action,
      };
      if (milestoneId) {
        payload.milestoneId = milestoneId;
      }

      if (action === 'SUBMIT_DELIVERABLE') {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        if (selectedFile && milestoneId) {
          const uploaded = await uploadDeliverableArtifact({
            file: selectedFile,
            milestoneId,
            actorId: currentPersona.id,
            origin,
            onProgress: (prog) => setUploadProgress(prog),
          });
          payload.fileName = uploaded.fileName;
          payload.fileUrl = uploaded.fileUrl;
          payload.contentType = uploaded.contentType;
          payload.fileSize = uploaded.fileSize;
          if (uploaded.blobUrl) {
            payload.blobUrl = uploaded.blobUrl;
          }
          if (uploaded.uploadId) {
            payload.uploadId = uploaded.uploadId;
          }
        } else {
          payload.fileName = selectedFile?.name || 'deliverable-archive.zip';
          payload.fileUrl = origin && milestoneId
            ? `${origin}/api/deliverables/${milestoneId}`
            : `/api/deliverables/${milestoneId}`;
        }
        payload.sha256Checksum =
          fileChecksum || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
        payload.submissionNotes =
          submissionNotes || 'Deliverable source and artifacts submitted for review.';
      } else if (action === 'RAISE_DISPUTE') {
        payload.reason =
          disputeReason.trim() || 'Deliverable does not meet documented acceptance criteria.';
      }

      const res = await fetch(`/api/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': currentPersona.id },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setTransactionState((prev) => ({
          ...prev,
          status: 'success',
          message: 'Transaction verified and committed to ledger.',
        }));
        toast.success('Ledger Updated', getActionDetails(action).title);
        void fetchContracts(true);
        void fetchWalletBalance();
        void refreshSession();
      } else {
        setTransactionState((prev) => ({
          ...prev,
          status: 'error',
          message: data.error?.message || 'Transaction failed.',
        }));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown network error';
      setTransactionState((prev) => ({
        ...prev,
        status: 'error',
        message: `Network Error: ${message}`,
      }));
    } finally {
      submittingTxRef.current = false;
      setUploadProgress(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const className = getFsmBadgeClass(status);
    switch (status) {
      case 'AWAITING_DEPOSIT':
        return <span className={className}>Awaiting Deposit</span>;
      case 'FUNDED':
        return <span className={className}>Funded · Locked</span>;
      case 'IN_PROGRESS':
        return <span className={className}>In Progress</span>;
      case 'SUBMITTED':
      case 'UNDER_REVIEW':
        return <span className={className}>Under Review</span>;
      case 'APPROVED':
        return <span className={className}>Approved</span>;
      case 'RELEASED':
        return <span className={className}>Released</span>;
      case 'DISPUTED':
        return <span className={className}>Disputed · Frozen</span>;
      case 'REVIEW_TIMEOUT':
        return <span className={className}>Review Timeout</span>;
      case 'REFUNDED':
        return <span className={className}>Refunded</span>;
      default:
        return <span className={className}>{status}</span>;
    }
  };

  const getActionDetails = (action: string) => {
    switch (action) {
      case 'DEPOSIT':
        return {
          title: 'Deposit Escrow Funds',
          desc: 'Lock funds into escrow for this contract.',
          btn: 'Confirm Deposit',
        };
      case 'START_WORK':
        return {
          title: 'Commence Milestone',
          desc: 'Acknowledge funds are locked and begin work.',
          btn: 'Start Work',
        };
      case 'SUBMIT_DELIVERABLE':
        return {
          title: 'Submit Evidence & Hash',
          desc: 'Submit work with a SHA-256 cryptographic proof of the deliverable.',
          btn: 'Sign & Submit',
        };
      case 'APPROVE_MILESTONE':
        return {
          title: 'Approve Deliverable',
          desc: 'Accept the deliverable. This prepares funds for release.',
          btn: 'Approve Work',
        };
      case 'RELEASE_ESCROW':
        return {
          title: 'Release Escrow',
          desc: 'Transfer locked milestone funds to the freelancer. This action is irreversible.',
          btn: 'Release Funds',
        };
      case 'RAISE_DISPUTE':
        return {
          title: 'Raise Dispute',
          desc: 'Freeze the escrow milestone and escalate to an impartial reviewer.',
          btn: 'Freeze & Dispute',
        };
      default:
        return { title: 'Confirm Action', desc: 'Are you sure you want to proceed?', btn: 'Confirm' };
    }
  };

  const renderMilestoneActions = (contract: ContractItem, m: MilestoneItem) => {
    const actions = getMilestoneLifecycleActions(contract.status, m, role);
    if (actions.length === 0) return null;

    const isMutating = transactionState.status === 'processing';

    return (
      <div className="flex items-center gap-2 flex-wrap justify-end">
        {actions.map((item) => {
          if (item.href) {
            return (
              <Link
                key={`${m.id}-${item.label}`}
                href={item.href}
                className="btn btn-sm btn-secondary"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          }

          const act = item.action!;
          const Icon =
            act === 'DEPOSIT'
              ? Lock
              : act === 'START_WORK'
              ? ArrowRight
              : act === 'SUBMIT_DELIVERABLE'
              ? FileCheck2
              : act === 'APPROVE_MILESTONE'
              ? CheckCircle2
              : act === 'RELEASE_ESCROW'
              ? Unlock
              : AlertTriangle;

          const btnVariant =
            item.variant === 'primary'
              ? 'btn-primary'
              : item.variant === 'danger'
              ? 'btn-danger'
              : 'btn-secondary';

          return (
            <button
              key={`${m.id}-${act}`}
              type="button"
              disabled={isMutating}
              onClick={() => initiateTransaction(contract.id, act, m.id)}
              className={`btn btn-sm ${btnVariant}`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const actionInfo = getActionDetails(transactionState.action);
  const formatRupee = (amount: number) =>
    `₹${Number(amount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const totalProtected = kpiStats.escrowLocked;

  const hour = new Date().getHours();
  const daypart = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const firstName = currentPersona.name.split(' ')[0];

  const currentMilestoneOf = (c: ContractItem) =>
    (c.milestones ?? []).find((m) => !TERMINAL.has(m.status)) ??
    (c.milestones ?? [])[(c.milestones ?? []).length - 1];

  const isSubmitDisabled =
    transactionState.status === 'processing' ||
    (transactionState.action === 'SUBMIT_DELIVERABLE' && (!fileChecksum || isHashing)) ||
    (transactionState.action === 'RAISE_DISPUTE' && disputeReason.trim().length < 15);

  return (
    <AppShell>
      <div className="space-y-6 pb-10">
        {/* Overview Header + Inline Sync Telemetry */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="eyebrow mb-2">Escrow Operations</p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-paper">
              Good {daypart}, {firstName}
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium tabular-nums">
              <span className="font-mono2 font-semibold text-paper">{contracts.length}</span> active contract
              {contracts.length === 1 ? '' : 's'}
              <span className="mx-1.5 text-paper-faint">·</span>
              <span className="font-mono2 font-semibold text-paper">{formatRupee(totalProtected)}</span> protected
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Inline Sync Status Pill */}
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-mono2 tabular-nums ${
                syncState.status === 'error'
                  ? 'bg-danger-tint border-danger/35 text-danger dark:text-danger-light'
                  : syncState.status === 'paused'
                  ? 'bg-surface-elevated border-line text-paper-faint'
                  : 'bg-surface border-line text-paper-muted'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  syncState.status === 'error'
                    ? 'bg-danger'
                    : syncState.status === 'syncing'
                    ? 'bg-brand-base animate-pulse'
                    : syncState.status === 'paused'
                    ? 'bg-paper-faint'
                    : 'bg-emerald-500'
                }`}
                aria-hidden="true"
              />
              {syncState.status === 'error' ? (
                <span>Sync issue</span>
              ) : syncState.status === 'paused' ? (
                <span>Paused (tab hidden)</span>
              ) : syncState.status === 'syncing' ? (
                <span>Syncing ledger…</span>
              ) : (
                <span>Live · Synced {formatSyncTime(syncState.lastSyncedAt)}</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                void fetchContracts(false);
                void fetchWalletBalance();
              }}
              disabled={loading || syncState.status === 'syncing'}
              className="btn btn-sm btn-secondary"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading || syncState.status === 'syncing' ? 'animate-spin text-brand-base' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Non-Intrusive Inline Sync / Fetch Error Banner */}
        {(fetchError || syncState.errorMessage) && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-danger-tint border border-danger/35 text-xs text-danger dark:text-danger-light"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate font-medium">
                {fetchError || syncState.errorMessage}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchContracts(false)}
              className="btn btn-sm btn-danger shrink-0 self-start sm:self-auto"
            >
              Retry Sync
            </button>
          </div>
        )}

        {/* Loading Skeleton vs Active Workspace */}
        {loading && contracts.length === 0 ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* Connected Bento Portfolio Telemetry Matrix + Allocation Bar */}
            {(() => {
              const liquidVal = role === 'CLIENT' ? Number(walletBalance || 0) : 0;
              const lockedVal = Number(kpiStats.escrowLocked || 0);
              const releasedVal = Number(kpiStats.releasedInr || 0);
              const capTotal = Math.max(liquidVal + lockedVal + releasedVal, 1);
              const liquidPct = Math.round((liquidVal / capTotal) * 100);
              const lockedPct = Math.round((lockedVal / capTotal) * 100);
              const releasedPct = Math.max(0, 100 - liquidPct - lockedPct);

              return (
                <section aria-label="Escrow portfolio summary" className="bento-strip shadow-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line">
                    <div className="p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold">Escrow Locked</p>
                        <p className="font-display text-2xl font-bold text-paper tabular-nums mt-1.5">
                          {formatRupee(kpiStats.escrowLocked)}
                        </p>
                        <p className="text-[11px] font-mono2 text-paper-muted mt-1">Active custody balance</p>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-brand-tint border border-brand-base/25 flex items-center justify-center text-brand-dark dark:text-brand-light shrink-0">
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>

                    <div className="p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold">Released INR</p>
                        <p className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5">
                          {formatRupee(kpiStats.releasedInr)}
                        </p>
                        <p className="text-[11px] font-mono2 text-paper-muted mt-1">Settled milestones</p>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                        <Landmark className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>

                    <div className="p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold">Active Milestones</p>
                        <p className="font-display text-2xl font-bold text-paper tabular-nums mt-1.5">
                          {kpiStats.activeMilestones}
                        </p>
                        <p className="text-[11px] font-mono2 text-paper-muted mt-1">In pipeline / review</p>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-paper-muted shrink-0">
                        <Activity className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>

                    <div className="p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold">Open Disputes</p>
                        <p
                          className={`font-display text-2xl font-bold tabular-nums mt-1.5 ${
                            kpiStats.openDisputes > 0 ? 'text-danger dark:text-danger-light' : 'text-paper'
                          }`}
                        >
                          {kpiStats.openDisputes}
                        </p>
                        <p className="text-[11px] font-mono2 text-paper-muted mt-1">
                          {kpiStats.openDisputes > 0 ? 'Frozen for arbitration' : 'Zero active disputes'}
                        </p>
                      </div>
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                          kpiStats.openDisputes > 0
                            ? 'bg-danger-tint border-danger/30 text-danger dark:text-danger-light'
                            : 'bg-surface-elevated border-line text-paper-faint'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                  </div>

                  {/* Capital Allocation Progress Strip */}
                  <div className="px-5 py-3 border-t border-line bg-surface-elevated/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint font-bold shrink-0">
                        Capital Allocation
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-surface-highlight overflow-hidden flex min-w-[120px]">
                        {lockedVal > 0 && (
                          <div
                            className="h-full bg-brand-base transition-[width] duration-300"
                            style={{ width: `${lockedPct}%` }}
                            title={`Escrow Locked: ${lockedPct}%`}
                          />
                        )}
                        {releasedVal > 0 && (
                          <div
                            className="h-full bg-emerald-500 transition-[width] duration-300"
                            style={{ width: `${releasedPct}%` }}
                            title={`Released: ${releasedPct}%`}
                          />
                        )}
                        {liquidVal > 0 && (
                          <div
                            className="h-full bg-sky-500/75 transition-[width] duration-300"
                            style={{ width: `${liquidPct}%` }}
                            title={`Liquid Wallet: ${liquidPct}%`}
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono2 text-paper-muted shrink-0 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-brand-base" aria-hidden="true" />
                        Escrow {lockedPct}%
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-emerald-500" aria-hidden="true" />
                        Settled {releasedPct}%
                      </span>
                      {role === 'CLIENT' && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-xs bg-sky-500/80" aria-hidden="true" />
                          Liquid {liquidPct}%
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              );
            })()}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              {/* Left: attention + contracts */}
              <div className="space-y-6 min-w-0">
                {/* Needs attention */}
                <section>
                  <h2 className="eyebrow mb-3">Needs your attention</h2>
                  {attention.length === 0 ? (
                    <div className="text-center py-10 px-6 bg-surface border border-dashed border-line rounded-2xl">
                      <div className="w-11 h-11 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-3">
                        <CheckCircle className="w-5 h-5 text-paper-faint" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-base font-bold text-paper">All clear</h3>
                      <p className="text-sm text-paper-muted mt-1 max-w-sm mx-auto">
                        Nothing needs your immediate action right now.
                      </p>
                    </div>
                  ) : (
                    <ul className="panel p-0 list-none m-0 overflow-hidden">
                      {attention.map((item, idx) => (
                        <li
                          key={`${item.contractId}-${item.milestoneId ?? 'contract'}-${item.action ?? item.link}`}
                          className={`flex flex-col sm:flex-row sm:items-center gap-4 p-5 ${
                            idx !== attention.length - 1 ? 'border-b border-line' : ''
                          } hover:bg-surface-elevated/60 transition-colors`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-base shrink-0 hidden sm:block" aria-hidden="true" />
                          <div className="flex-1 min-w-0">
                            {item.action === 'DEPOSIT' ? (
                              <p className="font-mono2 text-[11px] text-brand-dark dark:text-brand-light uppercase tracking-wider mb-1 font-bold">
                                Awaiting deposit
                              </p>
                            ) : (
                              <p className="font-mono2 text-[11px] text-paper-faint uppercase tracking-wider mb-1 truncate">
                                {item.milestone}
                              </p>
                            )}
                            <p className="text-base font-bold text-paper truncate">{item.title}</p>
                            <p className="text-sm text-paper-muted mt-0.5 tabular-nums">
                              <span className="font-mono2 font-semibold text-paper">{formatRupee(item.amount)}</span>
                              <span className="mx-1.5 text-paper-faint">·</span>
                              {item.action === 'DEPOSIT' ? 'Escrow is not yet funded.' : item.detail}
                            </p>
                          </div>
                          {item.link ? (
                            <Link
                              href={item.link}
                              className="btn btn-sm btn-secondary shrink-0"
                              aria-label={`${item.actionLabel} for ${item.title}`}
                            >
                              {item.actionLabel}
                            </Link>
                          ) : (
                            item.action && (
                              <button
                                type="button"
                                disabled={transactionState.status === 'processing'}
                                onClick={() => initiateTransaction(item.contractId, item.action as string, item.milestoneId)}
                                className={`btn btn-sm shrink-0 ${
                                  item.variant === 'primary' ? 'btn-primary' : 'btn-secondary'
                                }`}
                                aria-label={`${item.actionLabel} for ${item.title}`}
                              >
                                {item.actionLabel}
                              </button>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Active contracts */}
                <section>
                  <h2 className="eyebrow mb-3">Active contracts</h2>
                  {contracts.length === 0 ? (
                    <div className="py-14 flex flex-col items-center justify-center border border-dashed border-line rounded-2xl bg-surface">
                      <div className="w-12 h-12 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-4">
                        <FileText className="w-5 h-5 text-paper-faint" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-base font-bold text-paper">No active contracts</h3>
                      <p className="text-sm text-paper-muted mt-1 max-w-sm text-center">
                        There are no escrow contracts assigned to your role right now.
                      </p>
                      {(role === 'CLIENT' || role === 'FREELANCER') && (
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                          <Link href="/projects" className="btn btn-sm btn-primary">
                            Browse Projects
                          </Link>
                          <Link href="/gigs" className="btn btn-sm btn-secondary">
                            Explore Gigs
                          </Link>
                        </div>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-6 list-none p-0 m-0">
                      {contracts.map((contract) => (
                        <li key={contract.id}>
                          <article className="card p-0 overflow-hidden">
                            <div className="p-5 sm:p-6 border-b border-line bg-surface-elevated/40">
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                <div className="min-w-0">
                                  <h3 className="font-display text-xl font-bold text-paper leading-snug">
                                    {contract.project?.title || 'Contract Agreement'}
                                  </h3>
                                  <p className="text-sm text-paper-muted mt-1 font-medium">
                                    {contract.client?.name}{' '}
                                    <span aria-hidden="true" className="mx-1 text-paper-faint">·</span>{' '}
                                    {contract.freelancer?.name}
                                  </p>
                                </div>
                                <div className="shrink-0">{getStatusBadge(contract.status)}</div>
                              </div>
                            </div>

                            <div className="p-5 sm:p-6">
                              <ProjectProgressCard
                                contractId={contract.id}
                                contractStatus={contract.status}
                                projectTitle={contract.project?.title || 'Contract Agreement'}
                                totalAmount={contract.totalAmount}
                                escrowBalance={contract.escrowBalance}
                                milestones={contract.milestones ?? []}
                                userRole={role}
                                onAction={(action, milestoneId) => initiateTransaction(contract.id, action, milestoneId)}
                              />

                              <h4 className="text-[11px] uppercase tracking-wider font-bold text-paper-faint mb-5 flex items-center gap-2">
                                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                                Milestone Progression &amp; Ledger Audit
                              </h4>
                              <ol className="list-none p-0 m-0">
                                {(contract.milestones ?? []).map((m, idx, arr) => {
                                  const done = isDone(m.status);
                                  const current = isCurrent(m.status);
                                  const last = idx === arr.length - 1;
                                  return (
                                    <li key={m.id} className="flex gap-4">
                                      <div className="flex flex-col items-center" aria-hidden="true">
                                        <span
                                          className={`w-3 h-3 rounded-full mt-1.5 shrink-0 transition-colors ${
                                            done
                                              ? 'bg-success'
                                              : current
                                              ? 'bg-brand-base ring-4 ring-brand-tint'
                                              : 'border-2 border-line-strong bg-surface'
                                          }`}
                                        />
                                        {!last && (
                                          <span className={`w-0.5 flex-1 my-1.5 min-h-6 ${done ? 'bg-success/35' : 'bg-line'}`} />
                                        )}
                                      </div>
                                      <div className={`flex-1 min-w-0 ${last ? '' : 'pb-6'}`}>
                                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <p className="font-mono2 text-[11px] text-paper-faint mb-1 tabular-nums">
                                              M-{String(m.sequenceOrder).padStart(2, '0')}
                                            </p>
                                            <p
                                              className={`text-base font-bold leading-snug ${
                                                done ? 'text-paper-muted line-through decoration-paper-faint/50' : 'text-paper'
                                              }`}
                                            >
                                              {done && <span className="sr-only">Completed: </span>}
                                              {m.title}
                                            </p>
                                            <p className="text-[13px] text-paper-muted mt-1 tabular-nums">
                                              <span className="font-mono2 font-bold text-paper">{formatRupee(m.amount)}</span>
                                              <span className="mx-1.5 text-paper-faint">·</span>
                                              {getWaitingStatusLabel(m.status)}
                                            </p>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                            {getStatusBadge(m.status)}
                                            {renderMilestoneActions(contract, m)}
                                          </div>
                                        </div>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ol>

                              {(() => {
                                const activeM = currentMilestoneOf(contract);
                                return activeM ? (
                                  <div className="mt-6 pt-5 border-t border-line">
                                    <MilestoneFsmGraph
                                      currentState={activeM.status}
                                      milestoneTitle={`Milestone ${String(activeM.sequenceOrder).padStart(2, '0')}: ${activeM.title}`}
                                      reviewDeadline={activeM.reviewDeadline}
                                      userRole={role}
                                    />
                                  </div>
                                ) : null;
                              })()}
                            </div>

                            <div className="px-5 sm:px-6 py-4 bg-surface-elevated/40 border-t border-line flex items-center justify-between gap-4">
                              <div className="flex items-center gap-2 text-sm text-paper-muted tabular-nums">
                                <ShieldCheck className="w-4 h-4 text-brand-base" aria-hidden="true" />
                                <span>
                                  Escrow{' '}
                                  <span className="font-mono2 font-bold text-paper ml-1">
                                    {formatRupee(contract.escrowBalance)}
                                  </span>{' '}
                                  protected
                                </span>
                              </div>
                              <button
                                type="button"
                                aria-label={activePollContractId === contract.id ? 'Disable auto-sync' : 'Enable auto-sync'}
                                aria-pressed={activePollContractId === contract.id}
                                onClick={() =>
                                  setActivePollContractId(activePollContractId === contract.id ? null : contract.id)
                                }
                                className={`btn btn-sm ${
                                  activePollContractId === contract.id
                                    ? 'btn-secondary border-brand-base/50 text-brand-dark dark:text-brand-light'
                                    : 'btn-ghost'
                                }`}
                              >
                                <Clock
                                  className={`w-3.5 h-3.5 ${activePollContractId === contract.id ? 'animate-pulse text-brand-base' : ''}`}
                                  aria-hidden="true"
                                />
                                <span>{activePollContractId === contract.id ? 'Auto-sync on' : 'Auto-sync'}</span>
                              </button>
                            </div>
                          </article>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Right: unified escrow custody & wallet rail */}
              <aside className="xl:sticky xl:top-28 self-start">
                <section className="panel p-0 overflow-hidden shadow-sm">
                  {role === 'CLIENT' && (
                    <div className="p-5 bg-brand-tint/45 border-b border-line space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="eyebrow flex items-center gap-1.5 text-brand-dark dark:text-brand-light font-bold">
                          <Wallet className="w-3.5 h-3.5" aria-hidden="true" /> Marketplace Wallet
                        </h2>
                        <span className="badge badge-brand text-[10px]">Liquid</span>
                      </div>
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-paper tabular-nums">
                            {formatRupee(walletBalance)}
                          </p>
                          <p className="text-[11px] text-paper-muted mt-0.5">
                            Available for milestone deposits
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsTopUpOpen(true)}
                        className="w-full btn btn-sm btn-primary"
                      >
                        <PlusCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Add Balance (UPI QR)</span>
                      </button>
                    </div>
                  )}

                  <div className="p-5 bg-surface-elevated/45 border-b border-line">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 className="eyebrow">Escrow Custody</h2>
                      <span className="text-[11px] font-mono2 font-semibold text-brand-dark dark:text-brand-light flex items-center gap-1">
                        <Lock className="w-3 h-3" aria-hidden="true" /> Protected
                      </span>
                    </div>
                    <p className="font-display text-2xl font-bold tracking-tight text-paper tabular-nums">
                      {formatRupee(totalProtected)}
                    </p>
                  </div>

                  <div className="p-5">
                    {contracts.length === 0 ? (
                      <p className="text-sm text-paper-muted">No funds under escrow.</p>
                    ) : (
                      <ul className="list-none p-0 m-0 divide-y divide-line">
                        {contracts.map((c) => {
                          const current = currentMilestoneOf(c);
                          return (
                            <li key={c.id} className="group py-3 first:pt-0 last:pb-0">
                              <div className="flex items-baseline justify-between gap-3 mb-1">
                                <p className="text-[13px] font-bold text-paper truncate group-hover:text-brand-dark dark:group-hover:text-brand-light transition-colors">
                                  {c.project?.title || 'Contract Agreement'}
                                </p>
                                <p className="text-[13px] font-mono2 font-bold text-paper tabular-nums shrink-0">
                                  {formatRupee(c.escrowBalance)}
                                </p>
                              </div>
                              {current && (
                                <p className="text-[11px] text-paper-muted leading-snug">
                                  M-{String(current.sequenceOrder).padStart(2, '0')} · {current.title}
                                  <span className="block text-paper-faint mt-0.5">
                                    {getWaitingStatusLabel(current.status)}
                                  </span>
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              </aside>
            </div>
          </>
        )}
      </div>

      {/* Transaction Dialog */}
      <Dialog
        isOpen={transactionState.isOpen}
        onClose={() => {
          if (transactionState.status !== 'processing') {
            setTransactionState({
              isOpen: false,
              action: '',
              contractId: null,
              milestoneId: null,
              status: 'idle',
            });
          }
        }}
        title={actionInfo.title}
        description={actionInfo.desc}
        footer={
          transactionState.status === 'idle' ||
          transactionState.status === 'processing' ||
          transactionState.status === 'error' ? (
            <>
              <button
                type="button"
                disabled={transactionState.status === 'processing'}
                onClick={() => setTransactionState((prev) => ({ ...prev, isOpen: false }))}
                className="btn btn-md btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeTransaction}
                disabled={isSubmitDisabled}
                className={`btn btn-md ${
                  transactionState.action === 'RAISE_DISPUTE' ? 'btn-danger-solid' : 'btn-primary'
                }`}
              >
                {transactionState.status === 'processing' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Processing…</span>
                  </>
                ) : (
                  actionInfo.btn
                )}
              </button>
            </>
          ) : transactionState.status === 'success' ? (
            <button
              type="button"
              onClick={() => setTransactionState((prev) => ({ ...prev, isOpen: false }))}
              className="btn btn-md btn-primary"
            >
              Done
            </button>
          ) : null
        }
      >
        <div className="py-2" aria-live="polite">
          {(transactionState.status === 'idle' || transactionState.status === 'processing') && (
            <div className="p-4 bg-surface-elevated border border-line rounded-xl text-sm text-paper-muted">
              <p>
                This action is recorded in the immutable audit log and triggers a state transition in the escrow engine.
              </p>

              {transactionState.action === 'SUBMIT_DELIVERABLE' && (
                <div className="mt-4 space-y-3">
                  <label htmlFor="deliverable-file" className="block text-xs font-semibold text-paper">
                    Deliverable File (SHA-256 Calculated Locally)
                  </label>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={handleFileDropOnZone}
                    className={`relative border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                      isDraggingFile
                        ? 'border-brand-base bg-brand-tint/40'
                        : 'border-line-strong hover:border-brand-base bg-surface'
                    }`}
                  >
                    <input
                      id="deliverable-file"
                      type="file"
                      disabled={transactionState.status === 'processing'}
                      onChange={handleFileChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <div className="flex flex-col items-center justify-center gap-1.5 pointer-events-none">
                      <Upload className="w-5 h-5 text-brand-base" aria-hidden="true" />
                      <p className="text-xs text-paper font-semibold">
                        {selectedFile ? selectedFile.name : 'Click or drop deliverable file here'}
                      </p>
                      <p className="text-[11px] text-paper-muted">
                        {selectedFile
                          ? `${formatBytes(selectedFile.size)} · Ready for SHA-256 sealing`
                          : 'Hashed locally via Web Crypto API before ledger submission'}
                      </p>
                    </div>
                  </div>

                  {isHashing && (
                    <div className="flex items-center gap-2 p-2.5 bg-surface border border-line rounded-xl text-xs text-brand-dark dark:text-brand-light font-mono2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-base" aria-hidden="true" />
                      <span>Computing SHA-256 checksum in browser memory...</span>
                    </div>
                  )}

                  {transactionState.status === 'processing' && uploadProgress && (
                    <div className="p-3 bg-surface border border-line rounded-xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono2">
                        <span className="text-brand-dark dark:text-brand-light font-semibold">
                          Uploading deliverable artifact…
                        </span>
                        <span className="text-paper-faint tabular-nums">
                          {formatBytes(uploadProgress.loaded)} / {formatBytes(uploadProgress.total)} ({uploadProgress.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-surface-elevated overflow-hidden">
                        <div
                          className="h-full bg-brand-base transition-all duration-150"
                          style={{ width: `${uploadProgress.percentage}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {fileChecksum && !isHashing && (
                    <div className="p-3 bg-surface border border-line-strong rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] uppercase tracking-wider text-paper-faint flex items-center gap-1.5 font-bold">
                          <ShieldCheck className="w-3.5 h-3.5 text-success dark:text-success-light" aria-hidden="true" />
                          Verified SHA-256 Proof (Engine 02)
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyChecksum(fileChecksum)}
                          className="inline-flex items-center gap-1 text-[11px] font-mono2 text-brand-dark dark:text-brand-light hover:underline cursor-pointer"
                        >
                          {copiedChecksum ? (
                            <>
                              <Check className="w-3 h-3 text-success dark:text-success-light" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs font-mono2 text-success dark:text-success-light break-all select-all">
                        {fileChecksum}
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="submission-notes" className="block text-xs font-medium text-paper mb-1">
                      Submission Notes (Optional)
                    </label>
                    <textarea
                      id="submission-notes"
                      value={submissionNotes}
                      onChange={(e) => setSubmissionNotes(e.target.value)}
                      placeholder="e.g. Completed initial design deliverables with test suite pass."
                      rows={2}
                      className="w-full bg-surface border border-line rounded-xl px-3 py-2 text-xs text-paper placeholder-paper-faint focus:outline-none focus:border-brand-base"
                    />
                  </div>
                </div>
              )}

              {transactionState.action === 'APPROVE_MILESTONE' &&
                (() => {
                  const targetC = contracts.find((c) => c.id === transactionState.contractId);
                  const targetM = targetC?.milestones.find((m) => m.id === transactionState.milestoneId);
                  return (
                    <div className="mt-4 space-y-4">
                      <div className="p-3 bg-surface border border-line rounded-xl space-y-1 text-xs">
                        <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint block">
                          Submitted Deliverable Artifact
                        </span>
                        <p className="font-bold text-paper text-sm">
                          {targetM?.deliverable?.fileName || 'milestone-deliverable-v1.zip'}
                        </p>
                        {targetM?.deliverable?.submissionNotes && (
                          <p className="text-paper-muted text-xs italic pt-1">
                            &ldquo;{targetM.deliverable.submissionNotes}&rdquo;
                          </p>
                        )}
                      </div>

                      {targetM?.deliverable?.sha256Checksum ? (
                        <DeliverableInspector
                          expectedChecksum={targetM.deliverable.sha256Checksum}
                          milestoneId={targetM.id}
                          milestoneTitle={targetM.title}
                          fileName={targetM.deliverable.fileName}
                          fileUrl={targetM.deliverable.fileUrl}
                        />
                      ) : (
                        <div className="p-3 bg-surface border border-line rounded-xl text-xs text-paper-muted">
                          Reviewing deliverable artifacts before triggering fund release.
                        </div>
                      )}
                    </div>
                  );
                })()}

              {transactionState.action === 'RAISE_DISPUTE' && (
                <div className="mt-4 space-y-2">
                  <label htmlFor="dispute-reason" className="block text-xs font-semibold text-paper">
                    Reason for Dispute (Minimum 15 characters)
                  </label>
                  <textarea
                    id="dispute-reason"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Describe specific acceptance criteria defects, missing artifacts, or deadline breaches..."
                    rows={3}
                    className="w-full bg-surface border border-line rounded-xl p-2.5 text-xs text-paper placeholder-paper-faint focus:outline-none focus:border-danger"
                  />
                  <div className="flex justify-between items-center text-[11px] tabular-nums">
                    <span
                      className={
                        disputeReason.trim().length >= 15
                          ? 'text-success dark:text-success-light font-semibold'
                          : 'text-paper-faint'
                      }
                    >
                      {disputeReason.trim().length}/15 chars required
                    </span>
                    {disputeReason.trim().length < 15 && (
                      <span className="text-danger dark:text-danger-light">
                        Must describe reason to freeze escrow
                      </span>
                    )}
                  </div>
                </div>
              )}

              {transactionState.action === 'RELEASE_ESCROW' && (
                <div
                  className="mt-4 p-3 bg-warning-tint border border-warning/35 rounded-xl text-xs font-medium text-warning dark:text-warning-light flex items-start gap-2"
                  role="alert"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Escrow release is irreversible. Funds transfer immediately.</span>
                </div>
              )}
            </div>
          )}

          {transactionState.status === 'success' && (
            <div className="flex flex-col items-center justify-center py-8 space-y-4 text-center" role="alert" aria-live="assertive">
              <div className="w-14 h-14 rounded-full bg-success-tint flex items-center justify-center">
                <CheckCircle className="w-7 h-7 text-success dark:text-success-light" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold text-paper mb-1">Transaction successful</p>
                <p className="text-sm text-paper-muted max-w-[280px] mx-auto">{transactionState.message}</p>
              </div>
            </div>
          )}

          {transactionState.status === 'error' && (
            <div className="flex flex-col items-center justify-center py-8 space-y-4 text-center" role="alert" aria-live="assertive">
              <div className="w-14 h-14 rounded-full bg-danger-tint flex items-center justify-center">
                <XCircle className="w-7 h-7 text-danger dark:text-danger-light" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold text-paper mb-1">Transaction failed</p>
                <p className="text-sm text-danger dark:text-danger-light max-w-[280px] mx-auto">
                  {transactionState.message}
                </p>
              </div>
            </div>
          )}
        </div>
      </Dialog>

      <UpiTopUpModal
        isOpen={isTopUpOpen}
        onClose={() => setIsTopUpOpen(false)}
        onSuccess={(newBal) => {
          setWalletBalance(newBal);
          void fetchContracts(true);
          void refreshSession();
        }}
      />
    </AppShell>
  );
}
