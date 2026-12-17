'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  RefreshCw,
  AlertCircle,
  FolderOpen,
} from 'lucide-react';
import { ReceiptModal } from './ReceiptModal';
import { PaymentReceipt } from '@/hooks/useCashfreeCheckout';

export interface PaymentRecord {
  id: string;
  orderId: string;
  providerReferenceId: string;
  contractId: string;
  contractTitle?: string;
  milestoneTitle?: string;
  amount: number;
  currency: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING' | 'CANCELLED';
  escrowStatus: 'LOCKED' | 'RELEASED' | 'REFUNDED';
  transactionHash: string;
  createdAt: string;
  paymentMethod: string;
}

interface PaymentHistoryTableProps {
  onTransactionCountChange?: (count: number) => void;
}

export function PaymentHistoryTable({ onTransactionCountChange }: PaymentHistoryTableProps = {}) {
  const [records, setRecords] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SUCCESS' | 'PENDING' | 'FAILED'>('ALL');
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentReceipt | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/history');
      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(errorBody.error?.message || `HTTP ${res.status}: Failed to load transactions`);
      }
      const data = await res.json();
      const items = data.data || [];
      setRecords(items);
      onTransactionCountChange?.(items.length);
    } catch (err: unknown) {
      // Honest retryable error state — NEVER inject fake mock records on failure
      const msg = err instanceof Error ? err.message : 'Network error loading payment history';
      setError(msg);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [onTransactionCountChange]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const filtered = records.filter((r) => {
    if (filter === 'ALL') return true;
    return r.status === filter;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="badge badge-success inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Paid
          </span>
        );
      case 'PENDING':
        return (
          <span className="badge badge-warning inline-flex items-center gap-1">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case 'FAILED':
      case 'CANCELLED':
        return (
          <span className="badge badge-danger inline-flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Failed
          </span>
        );
      default:
        return <span className="badge badge-default">{status}</span>;
    }
  };

  const getEscrowBadge = (escrowStatus: string) => {
    switch (escrowStatus) {
      case 'RELEASED':
        return (
          <span className="badge badge-fsm-released inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Released
          </span>
        );
      case 'LOCKED':
        return (
          <span className="badge badge-fsm-funded inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Locked
          </span>
        );
      default:
        return (
          <span className="badge badge-fsm-awaiting inline-flex items-center gap-1">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
    }
  };

  const handleOpenReceipt = (item: PaymentRecord) => {
    setSelectedReceipt({
      orderId: item.orderId,
      paymentId: item.id,
      providerReferenceId: item.providerReferenceId,
      contractId: item.contractId,
      amount: item.amount,
      currency: item.currency,
      status: 'SUCCESS',
      escrowStatus: item.escrowStatus as 'LOCKED' | 'RELEASED',
      transactionHash: item.transactionHash,
      timestamp: item.createdAt,
      paymentMethod: item.paymentMethod,
    });
  };

  return (
    <div className="card p-0 border border-line bg-surface overflow-hidden shadow-xs">
      {/* Table Header Controls */}
      <div className="p-4 sm:p-5 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-elevated/40">
        <div>
          <h3 className="font-bold text-base text-paper flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-dark dark:text-brand-light" />
            Payment & Gateway Ledger History
          </h3>
          <p className="text-xs text-paper-muted font-mono2 mt-0.5">
            Verified Dual-Rail UPI & Gateway Settlements
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex bg-surface-elevated rounded-lg p-0.5 border border-line text-xs font-mono2">
            {(['ALL', 'SUCCESS', 'PENDING', 'FAILED'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-brand-tint border border-brand-base/40 text-brand-dark dark:text-brand-light font-bold'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading}
            className="p-1.5 rounded-lg text-paper-muted hover:text-paper hover:bg-surface-elevated transition-colors cursor-pointer border border-line"
            aria-label="Refresh transactions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-base' : ''}`} />
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="m-4 p-4 rounded-xl bg-danger-tint border border-danger/30 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-danger dark:text-danger-light">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            className="btn btn-sm btn-secondary"
          >
            <RefreshCw className="w-3 h-3 mr-1" /> Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-elevated border-b border-line text-[11px] uppercase tracking-wider text-paper-faint font-mono2">
            <tr>
              <th className="py-3 px-4 font-semibold">Date & Time</th>
              <th className="py-3 px-4 font-semibold">Order / Reference</th>
              <th className="py-3 px-4 font-semibold">Contract & Milestone</th>
              <th className="py-3 px-4 font-semibold">Amount</th>
              <th className="py-3 px-4 font-semibold">Payment Method</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Escrow</th>
              <th className="py-3 px-4 text-right font-semibold">Receipt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading && records.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-7 text-center text-paper-muted font-mono2">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-brand-base" />
                    <span>Loading verified transaction ledger…</span>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-7 text-center text-paper-muted">
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <FolderOpen className="w-5 h-5 text-paper-faint" />
                    <span className="font-bold text-paper text-sm">No Payment Records</span>
                    <span className="text-xs">No transactions match the selected filter.</span>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => handleOpenReceipt(item)}
                  className="hover:bg-surface-elevated/50 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 font-mono2 text-paper-muted whitespace-nowrap tabular-nums">
                    {new Date(item.createdAt).toLocaleDateString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-mono2 font-bold text-paper">{item.orderId}</p>
                    <p className="font-mono2 text-[10px] text-paper-faint truncate max-w-[140px]" title={item.providerReferenceId}>
                      {item.providerReferenceId}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-bold text-paper truncate max-w-xs">{item.contractTitle || item.contractId}</p>
                    <p className="text-[11px] text-paper-muted truncate max-w-xs">{item.milestoneTitle || 'General Deposit'}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-mono2">
                    <span className="font-bold text-paper tabular-nums">₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    <span className="block text-[10px] text-brand-dark dark:text-brand-light tabular-nums">= {item.amount.toFixed(2)} GF</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-paper-muted text-[11px] line-clamp-1" title={item.paymentMethod}>
                      {item.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{getStatusBadge(item.status)}</td>
                  <td className="py-3 px-4 whitespace-nowrap">{getEscrowBadge(item.escrowStatus)}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenReceipt(item);
                      }}
                      className="btn btn-sm btn-secondary"
                    >
                      <FileText className="w-3 h-3 mr-1" /> View
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Cryptographic Receipt Modal */}
      {selectedReceipt && (
        <ReceiptModal
          isOpen={!!selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          receipt={selectedReceipt}
        />
      )}
    </div>
  );
}
