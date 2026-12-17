'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Smartphone,
  CreditCard,
  Copy,
  Check,
} from 'lucide-react';
import { useRole } from '@/components/layout/RoleContext';

export interface PendingSettlement {
  id: string;
  contractId: string;
  milestoneId: string;
  projectTitle: string;
  milestoneTitle: string;
  milestoneStatus: string;
  freelancerId: string;
  freelancerName: string;
  freelancerEmail: string;
  beneficiaryVpa?: string;
  beneficiaryAccountMasked?: string;
  beneficiaryIfsc?: string;
  grossAmount: number;
  platformFee: number;
  netDisbursed: number;
  status: string;
  createdAt: string;
}

export function AdminSettlementDashboard() {
  const { currentPersona } = useRole();
  const [settlements, setSettlements] = useState<PendingSettlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [bankUtrInputs, setBankUtrInputs] = useState<Record<string, string>>({});
  const [railInputs, setRailInputs] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchSettlements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/settlements', {
        headers: { 'x-user-id': currentPersona.id },
      });
      const data = await res.json();
      if (data.success) {
        setSettlements(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [currentPersona.id]);

  useEffect(() => {
    fetchSettlements();
  }, [fetchSettlements]);

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleUtrChange = (id: string, val: string) => {
    setBankUtrInputs((prev) => ({ ...prev, [id]: val.toUpperCase() }));
  };

  const handleRailChange = (id: string, val: string) => {
    setRailInputs((prev) => ({ ...prev, [id]: val }));
  };

  const handleConfirmPayout = async (settlement: PendingSettlement) => {
    const utr = bankUtrInputs[settlement.id];
    const rail = railInputs[settlement.id] || 'MANUAL_UPI';

    if (!utr || utr.trim().length < 8) {
      setFeedback({
        message: 'Please input a valid Bank UTR / IMPS reference before confirming payout.',
        type: 'error',
      });
      return;
    }

    setProcessingId(settlement.id);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/settlements/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          settlementId: settlement.id,
          bankUtr: utr.trim(),
          payoutRail: rail,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error?.message || 'Payout confirmation failed.');
      }
      setFeedback({
        message: `Payout of ₹${settlement.netDisbursed.toFixed(2)} confirmed for ${settlement.freelancerName} (Ref: ${utr}).`,
        type: 'success',
      });
      fetchSettlements();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payout confirmation error';
      setFeedback({ message: msg, type: 'error' });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-paper flex items-center gap-2">
            <Landmark className="w-4 h-4 text-brand-dark dark:text-brand-light" />
            Freelancer Manual Payout Settlements
          </h2>
          <p className="text-xs text-paper-muted">
            Confirm external bank disbursements for released milestone deliverables.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchSettlements}
          disabled={loading}
          className="btn btn-sm btn-secondary cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-base' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-success-tint border-success/30 text-success dark:text-success-light'
              : 'bg-danger-tint border-danger/30 text-danger dark:text-danger-light'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {loading && settlements.length === 0 ? (
        <div className="card overflow-hidden p-0 border border-line bg-surface">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-4 border-b border-line flex items-center gap-4">
              <div className="h-4 w-40 bg-surface-highlight rounded animate-pulse" />
              <div className="h-4 w-28 bg-surface-highlight rounded animate-pulse" />
              <div className="h-4 w-20 bg-surface-highlight rounded animate-pulse flex-1" />
              <div className="h-8 w-24 bg-surface-highlight rounded-lg animate-pulse" />
            </div>
          ))}
        </div>
      ) : settlements.length === 0 ? (
        <div className="py-14 px-6 bg-surface border border-dashed border-line rounded-panel text-center">
          <CheckCircle2 className="w-8 h-8 text-paper-faint mx-auto mb-2" />
          <p className="text-sm font-bold text-paper">No Pending Settlements</p>
          <p className="text-xs text-paper-muted mt-0.5">All approved freelancer milestones are fully settled.</p>
        </div>
      ) : (
        <div className="card overflow-hidden p-0 border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" aria-label="Pending Freelancer Settlements">
              <thead>
                <tr className="border-b border-line bg-surface-elevated text-[11px] font-mono2 uppercase tracking-wider text-paper-faint">
                  <th scope="col" className="p-3.5 px-4 font-semibold">Milestone / Project</th>
                  <th scope="col" className="p-3.5 px-4 font-semibold">Freelancer Beneficiary</th>
                  <th scope="col" className="p-3.5 px-4 font-semibold">Net Payout</th>
                  <th scope="col" className="p-3.5 px-4 font-semibold">Payout Rail</th>
                  <th scope="col" className="p-3.5 px-4 font-semibold">Bank UTR / Reference</th>
                  <th scope="col" className="p-3.5 px-4 text-right font-semibold">Confirmation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs font-mono2">
                {settlements.map((s) => {
                  const currentUtr = bankUtrInputs[s.id] ?? '';
                  const currentRail = railInputs[s.id] ?? 'MANUAL_UPI';
                  const isProcessing = processingId === s.id;

                  return (
                    <tr key={s.id} className="hover:bg-surface-elevated/40 transition-colors">
                      <td className="p-3.5 px-4">
                        <p className="font-bold text-paper font-sans">{s.milestoneTitle}</p>
                        <p className="text-paper-muted text-[11px] mt-0.5 font-sans">{s.projectTitle}</p>
                      </td>
                      <td className="p-3.5 px-4">
                        <p className="font-bold text-paper font-sans">{s.freelancerName}</p>
                        {s.beneficiaryVpa ? (
                          <div className="flex items-center gap-1 mt-1">
                            <span className="badge badge-brand inline-flex items-center gap-1 text-[10px]">
                              <Smartphone className="w-3 h-3" /> {s.beneficiaryVpa}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(s.beneficiaryVpa!, `vpa-${s.id}`)}
                              className="p-0.5 rounded hover:bg-surface-highlight transition-colors"
                              title="Copy VPA"
                            >
                              {copiedKey === `vpa-${s.id}` ? (
                                <Check className="w-3 h-3 text-success dark:text-success-light" />
                              ) : (
                                <Copy className="w-3 h-3 text-paper-faint" />
                              )}
                            </button>
                          </div>
                        ) : s.beneficiaryAccountMasked ? (
                          <span className="badge badge-default mt-1 inline-flex items-center gap-1 text-[10px]">
                            <CreditCard className="w-3 h-3" /> A/C: {s.beneficiaryAccountMasked} ({s.beneficiaryIfsc})
                          </span>
                        ) : (
                          <span className="text-warning dark:text-warning-light text-[11px]">No Payout Method Set</span>
                        )}
                      </td>
                      <td className="p-3.5 px-4 tabular-nums">
                        <p className="text-sm font-bold text-paper">₹{s.netDisbursed.toFixed(2)}</p>
                        <p className="text-[10px] text-paper-faint">Fee: ₹{s.platformFee.toFixed(2)}</p>
                      </td>
                      <td className="p-3.5 px-4">
                        <select
                          value={currentRail}
                          onChange={(e) => handleRailChange(s.id, e.target.value)}
                          className="bg-surface-elevated border border-line focus:border-brand-base rounded-lg px-2.5 py-1 text-xs text-paper focus:outline-none cursor-pointer"
                        >
                          <option value="MANUAL_UPI">UPI Transfer</option>
                          <option value="MANUAL_IMPS">IMPS</option>
                          <option value="MANUAL_NEFT">NEFT</option>
                        </select>
                      </td>
                      <td className="p-3.5 px-4">
                        <input
                          type="text"
                          maxLength={22}
                          value={currentUtr}
                          onChange={(e) => handleUtrChange(s.id, e.target.value)}
                          placeholder="e.g. 428190382910"
                          className="w-44 bg-surface-elevated border border-line focus:border-brand-base rounded-lg px-2.5 py-1 text-xs text-paper placeholder:text-paper-faint focus:outline-none"
                        />
                      </td>
                      <td className="p-3.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={isProcessing || !currentUtr.trim()}
                          onClick={() => handleConfirmPayout(s)}
                          className="btn btn-sm btn-primary cursor-pointer disabled:opacity-40"
                        >
                          {isProcessing ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <CheckCircle2 className="w-3 h-3 mr-1" />}
                          <span>Confirm Disbursed</span>
                        </button>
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
  );
}
