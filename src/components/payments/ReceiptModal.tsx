'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Copy,
  Check,
  Printer,
  X,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { PaymentReceipt } from '@/hooks/useCashfreeCheckout';
import { ModalPortal } from '@/components/ui/ModalPortal';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: PaymentReceipt;
}

export function ReceiptModal({ isOpen, onClose, receipt }: ReceiptModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // fallback
    }
  };

  const handleCopyJson = () => {
    handleCopyText(JSON.stringify(receipt, null, 2), 'json');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 overflow-y-auto overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
      >
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
        <div className="min-h-full flex items-center justify-center p-3 sm:p-6">
          <div className="relative z-10 w-full max-w-lg bg-surface border border-line rounded-2xl shadow-2xl flex flex-col max-h-[90dvh] my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between p-5 border-b border-line bg-surface-elevated/40">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-brand-base flex items-center justify-center font-bold text-brand-fg text-xs shadow-xs">
                  GF
                </div>
                <div>
                  <h2 id="receipt-title" className="font-bold text-paper text-base">
                    Cryptographic Payment Receipt
                  </h2>
                  <p className="text-[11px] font-mono2 text-paper-muted">GigaFlow Non-Custodial Escrow</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-paper-muted hover:text-paper hover:bg-surface-elevated transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Receipt Content */}
            <div className="p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-6">
          {/* Badge & Total */}
          <div className="text-center py-4 bg-surface-elevated rounded-2xl border border-line space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-tint border border-brand-base/30 text-brand-dark dark:text-brand-light font-mono2 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-base" /> Escrow Protected & Locked
            </div>
            <p className="font-bold text-3xl text-paper font-display tabular-nums">
              ₹{receipt.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs font-mono2 text-brand-dark dark:text-brand-light tabular-nums">
              Equivalent to {receipt.amount.toFixed(2)} GF Tokens
            </p>
          </div>

          {/* Transaction Metadata Grid */}
          <div className="space-y-3 text-xs font-mono2">
            <div className="flex items-center justify-between py-2 border-b border-line">
              <span className="text-paper-muted">Order ID</span>
              <div className="flex items-center gap-1.5">
                <span className="text-paper font-bold">{receipt.orderId}</span>
                <button
                  type="button"
                  onClick={() => handleCopyText(receipt.orderId, 'orderId')}
                  className="p-1 rounded hover:bg-surface-highlight transition-colors"
                  title="Copy Order ID"
                >
                  {copiedKey === 'orderId' ? (
                    <Check className="w-3 h-3 text-success dark:text-success-light" />
                  ) : (
                    <Copy className="w-3 h-3 text-paper-faint" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-line">
              <span className="text-paper-muted">Bank UTR / Ref</span>
              <div className="flex items-center gap-1.5">
                <span className="text-paper">{receipt.providerReferenceId || 'PAY_VERIFIED'}</span>
                <button
                  type="button"
                  onClick={() => handleCopyText(receipt.providerReferenceId || '', 'ref')}
                  className="p-1 rounded hover:bg-surface-highlight transition-colors"
                  title="Copy reference"
                >
                  {copiedKey === 'ref' ? (
                    <Check className="w-3 h-3 text-success dark:text-success-light" />
                  ) : (
                    <Copy className="w-3 h-3 text-paper-faint" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-line">
              <span className="text-paper-muted">Payment Rail</span>
              <span className="text-paper">{receipt.paymentMethod || 'UPI Intent / QR'}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-line">
              <span className="text-paper-muted">Timestamp</span>
              <span className="text-paper tabular-nums">{new Date(receipt.timestamp).toUTCString()}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-line">
              <span className="text-paper-muted">Contract ID</span>
              <span className="text-paper truncate max-w-[200px]">{receipt.contractId}</span>
            </div>

            {/* SHA-256 Ledger Hash */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] uppercase tracking-wider text-paper-faint flex items-center gap-1">
                  <Lock className="w-3 h-3" /> SHA-256 Verification Hash
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText(receipt.transactionHash, 'hash')}
                  className="text-[10px] text-brand-dark dark:text-brand-light flex items-center gap-1 hover:underline cursor-pointer"
                >
                  {copiedKey === 'hash' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'hash' ? 'Copied' : 'Copy Hash'}</span>
                </button>
              </div>
              <div className="p-3 bg-charcoal rounded-lg border border-line break-all select-all text-[11px] text-paper-muted font-mono2">
                {receipt.transactionHash}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 p-4 border-t border-line bg-surface-elevated/40 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopyJson}
            className="btn btn-sm btn-secondary"
          >
            {copiedKey === 'json' ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn btn-sm btn-secondary"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
        </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
