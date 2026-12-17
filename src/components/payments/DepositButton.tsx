'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { CashfreeCheckoutModal } from './CashfreeCheckoutModal';
import { ReceiptModal } from './ReceiptModal';
import { PaymentReceipt } from '@/hooks/useCashfreeCheckout';

export interface DepositButtonProps {
  contractId: string;
  milestoneId?: string;
  amount: number;
  contractTitle?: string;
  milestoneTitle?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerName?: string;
  label?: string;
  variant?: 'primary' | 'secondary' | 'sm' | 'md' | 'lg';
  className?: string;
  disabled?: boolean;
  onSuccess?: (receipt: PaymentReceipt) => void;
}

export function DepositButton({
  contractId,
  milestoneId,
  amount,
  contractTitle,
  milestoneTitle,
  customerPhone,
  customerEmail,
  customerName,
  label,
  variant = 'primary',
  className = '',
  disabled = false,
  onSuccess,
}: DepositButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceipt | null>(null);

  const getButtonClasses = () => {
    if (variant === 'sm') return `btn btn-sm btn-primary ${className}`.trim();
    if (variant === 'lg') return `btn btn-lg btn-primary ${className}`.trim();
    if (variant === 'secondary') return `btn btn-md btn-secondary ${className}`.trim();
    return `btn btn-md btn-primary ${className}`.trim();
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsModalOpen(true)}
        className={getButtonClasses()}
        aria-label={label || `Fund Escrow ₹${amount.toLocaleString('en-IN')}`}
      >
        <Lock className="w-4 h-4 mr-1.5" aria-hidden="true" />
        <span>{label || `Deposit ₹${amount.toLocaleString('en-IN')}`}</span>
      </button>

      {/* Cashfree Payment Modal */}
      <CashfreeCheckoutModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        params={{
          contractId,
          milestoneId,
          amount,
          contractTitle,
          milestoneTitle,
          customerPhone,
          customerEmail,
          customerName,
        }}
        onPaymentSuccess={(rec) => {
          if (onSuccess) onSuccess(rec);
        }}
        onViewReceipt={(rec) => {
          setActiveReceipt(rec);
        }}
      />

      {/* Receipt Modal */}
      {activeReceipt && (
        <ReceiptModal
          isOpen={!!activeReceipt}
          onClose={() => setActiveReceipt(null)}
          receipt={activeReceipt}
        />
      )}
    </>
  );
}
