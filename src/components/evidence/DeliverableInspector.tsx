'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Upload,
  Fingerprint,
  Loader2,
  Copy,
  Check,
  ExternalLink,
  X,
  FileText,
} from 'lucide-react';
import { calculateFileSha256, formatBytes } from '@/lib/crypto-hash';

interface DeliverableInspectorProps {
  expectedChecksum?: string;
  milestoneId?: string;
  milestoneTitle?: string;
  fileName?: string;
  fileUrl?: string;
}

export function DeliverableInspector({
  expectedChecksum,
  milestoneId,
  milestoneTitle,
  fileName,
  fileUrl,
}: DeliverableInspectorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [computedHash, setComputedHash] = useState<string>('');
  const [isHashing, setIsHashing] = useState<boolean>(false);
  const [isDragActive, setIsDragActive] = useState<boolean>(false);
  const [copiedTarget, setCopiedTarget] = useState<'expected' | 'computed' | 'url' | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const inspectFile = async (selected: File) => {
    setFile(selected);
    setComputedHash('');
    setIsHashing(true);
    try {
      const hash = await calculateFileSha256(selected);
      setComputedHash(hash);
    } catch (err) {
      console.error('Hashing error:', err);
    } finally {
      setIsHashing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    await inspectFile(selected);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (!dropped) return;
    await inspectFile(dropped);
  };

  const clearSelectedFile = () => {
    setFile(null);
    setComputedHash('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCopy = (text: string, target: 'expected' | 'computed' | 'url') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedTarget(target);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedTarget(null), 1500);
  };

  const isMatch =
    expectedChecksum && computedHash
      ? expectedChecksum.toLowerCase() === computedHash.toLowerCase()
      : null;

  const legacyStorageMatch =
    typeof fileUrl === 'string'
      ? fileUrl.match(/^https?:\/\/storage(?:\.escrow)?\.local\/deliverables\/([^/?#]+)/i)
      : null;

  const resolvedDownloadUrl =
    legacyStorageMatch && (milestoneId || /^[a-zA-Z0-9_-]{8,64}$/.test(legacyStorageMatch[1]))
      ? `/api/deliverables/${milestoneId || legacyStorageMatch[1]}`
      : typeof fileUrl === 'string' &&
          (fileUrl.startsWith('/api/deliverables/') ||
            fileUrl.startsWith('https://') ||
            fileUrl.startsWith('http://'))
        ? fileUrl
        : milestoneId
          ? `/api/deliverables/${milestoneId}`
          : null;

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-line bg-surface-elevated/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono2 text-[10px] font-bold uppercase tracking-wider text-brand-dark dark:text-brand-light px-2 py-0.5 rounded-md bg-brand-tint border border-brand-base/25 shrink-0">
            Engine 02 · SHA-256
          </span>
          <span className="text-xs text-paper font-bold truncate">
            {milestoneTitle ? `Inspector: ${milestoneTitle}` : 'Deliverable Integrity Inspector'}
          </span>
        </div>
        {expectedChecksum && (
          <span className="text-[11px] font-mono2 text-paper-faint tabular-nums shrink-0">
            Target: {expectedChecksum.slice(0, 12)}…
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Authoritative Checksum Block */}
        {expectedChecksum && (
          <div className="p-3.5 rounded-xl bg-surface-elevated border border-line space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono2 text-[10px] uppercase font-bold text-paper-faint flex items-center gap-1.5">
                <Fingerprint className="w-3.5 h-3.5 text-brand-base shrink-0" aria-hidden="true" />
                Registered Authoritative Checksum
              </span>
              <button
                type="button"
                aria-label="Copy registered SHA-256 checksum"
                onClick={() => handleCopy(expectedChecksum, 'expected')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-line bg-surface hover:border-brand-base/50 text-[11px] font-mono2 font-semibold text-brand-dark dark:text-brand-light transition-colors cursor-pointer"
              >
                {copiedTarget === 'expected' ? (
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
            <p className="font-mono2 text-xs text-paper bg-surface px-3 py-2 rounded-lg border border-line break-all select-all">
              {expectedChecksum}
            </p>
            {(fileName || fileUrl) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono2 text-paper-faint pt-0.5">
                {fileName && (
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <FileText className="w-3.5 h-3.5 text-paper-muted shrink-0" aria-hidden="true" />
                    <span>Artifact: <strong className="text-paper font-medium">{fileName}</strong></span>
                  </span>
                )}
                {resolvedDownloadUrl && (
                  <a
                    href={resolvedDownloadUrl}
                    download={fileName || undefined}
                    aria-label="Download Deliverable Source URI"
                    className="inline-flex items-center gap-1 text-brand-dark dark:text-brand-light hover:underline shrink-0"
                  >
                    <span>Source URI · Download</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Interactive Drag-and-Drop Verification Zone */}
        <div>
          <label className="block text-xs font-semibold text-paper mb-2">
            Verify Local Deliverable Against Ledger Hash
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragActive(true);
            }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
              isDragActive
                ? 'border-brand-base bg-brand-tint/35'
                : 'border-line-strong hover:border-brand-base bg-surface-elevated/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Inspect local file SHA-256 checksum"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center justify-center gap-2 pointer-events-none">
              <div className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-brand-base shadow-xs">
                <Upload className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-paper">
                  {file ? file.name : 'Drop or select file to compute SHA-256'}
                </p>
                <p className="text-[11px] text-paper-muted mt-0.5">
                  Computed client-side in browser memory via Web Crypto API · Zero bytes uploaded
                </p>
              </div>
            </div>
          </div>

          {file && (
            <div className="mt-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-elevated border border-line text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-brand-base shrink-0" aria-hidden="true" />
                <span className="font-medium text-paper truncate">{file.name}</span>
                <span className="font-mono2 text-[11px] text-paper-faint tabular-nums shrink-0">
                  {formatBytes(file.size)}
                </span>
              </div>
              <button
                type="button"
                onClick={clearSelectedFile}
                aria-label="Clear inspected file"
                className="p-1 rounded-md text-paper-muted hover:text-paper hover:bg-surface-highlight transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Verification Output */}
        {isHashing && (
          <div className="p-3 bg-surface-elevated border border-line rounded-xl flex items-center gap-2.5 text-xs text-brand-dark dark:text-brand-light font-mono2">
            <Loader2 className="w-4 h-4 animate-spin text-brand-base shrink-0" aria-hidden="true" />
            <span>Computing SHA-256 digest via crypto.subtle.digest...</span>
          </div>
        )}

        {computedHash && !isHashing && (
          <div className="space-y-3">
            <div className="p-3.5 bg-surface-elevated border border-line-strong rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono2 text-paper-faint uppercase font-bold">
                  Locally Computed SHA-256 Digest
                </span>
                <button
                  type="button"
                  aria-label="Copy computed SHA-256 digest"
                  onClick={() => handleCopy(computedHash, 'computed')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-line bg-surface hover:border-brand-base/50 text-[11px] font-mono2 font-semibold text-brand-dark dark:text-brand-light transition-colors cursor-pointer"
                >
                  {copiedTarget === 'computed' ? (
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
              <p className="font-mono2 text-xs text-paper bg-surface px-3 py-2 rounded-lg border border-line break-all select-all">
                {computedHash}
              </p>
            </div>

            {isMatch === true && (
              <div className="p-3.5 rounded-xl bg-success-tint border border-success/40 text-success dark:text-success-light flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-bold">100% Cryptographic Match · Authentic Deliverable</p>
                  <p className="text-paper-muted mt-0.5">
                    The local file checksum is identical to the immutable ledger record. Zero tampering detected.
                  </p>
                </div>
              </div>
            )}

            {isMatch === false && (
              <div className="p-3.5 rounded-xl bg-danger-tint border border-danger/40 text-danger dark:text-danger-light flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-bold">Checksum Mismatch · Tamper Warning</p>
                  <p className="text-paper-muted mt-0.5">
                    The local file digest differs from the registered milestone proof. The deliverable has been modified or substituted.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
