'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import {
  Sparkles,
  MessageSquare,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Cpu,
  ListChecks,
  Mic,
  Square,
  Upload,
  Send,
  Hash,
  Volume2,
  Briefcase,
  Code2,
  Scale,
} from 'lucide-react';
import {
  useVoiceNegotiation,
  SpeakerRole,
  VoiceTranscriptionTurn,
} from '@/hooks/useVoiceNegotiation';
import { autoBalanceMilestones, validateMilestoneAmounts } from '@/lib/negotiator-utils';

export interface RagNegotiatorProps {
  isOpen: boolean;
  onClose: () => void;
  project: {
    id: string;
    title: string;
    budget: number;
    skillTags: string[];
    description?: string;
  };
  proposal: {
    id: string;
    freelancerId: string;
    freelancerName: string;
    bidAmount: number;
    coverLetter: string;
  };
  currentUserId: string;
  onContractCreated: () => void;
}

export interface MilestoneDraft {
  title: string;
  description: string;
  amount: number;
  dueDate: string;
  acceptanceChecklist: string[];
}

interface RagApiResponse {
  milestones: MilestoneDraft[];
  totalAmount: number;
  transcriptHash: string;
  retrievedContext: {
    matchedDocuments: Array<{
      id: string;
      title: string;
      category: string;
      similarityScore: number;
      matchedTokens?: string[];
    }>;
    appliedClauses: string[];
  };
  modelUsed: string;
  generationMode: 'GROQ_RAG' | 'DETERMINISTIC_FALLBACK';
  summaryExplanation: string;
}

function toDateInputValue(isoDate: string): string {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function sanitizeGeneratedMilestones(raw: MilestoneDraft[], targetBidAmount: number): MilestoneDraft[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const hasNonPositive = raw.some((m) => !Number.isFinite(Number(m.amount)) || Number(m.amount) <= 0);
  const summary = validateMilestoneAmounts(raw, targetBidAmount);
  if (hasNonPositive || !summary.isBalanced) {
    return autoBalanceMilestones(raw, targetBidAmount);
  }
  return raw.map((m) => ({
    ...m,
    amount: Math.round(Number(m.amount) * 100) / 100,
    acceptanceChecklist: Array.isArray(m.acceptanceChecklist) ? m.acceptanceChecklist : [],
  }));
}

export function RagContractNegotiatorModal({
  isOpen,
  onClose,
  project,
  proposal,
  currentUserId,
  onContractCreated,
}: RagNegotiatorProps) {
  const defaultTranscript = `Client: We liked your proposal. Can we split this into 2 milestones? Phase 1 for core architecture and hashing setup, and Phase 2 for full verification tests and final hand-off?\nFreelancer (${proposal.freelancerName}): Agreed! Let's structure both phases cleanly for the total agreed bid of ₹${proposal.bidAmount}.`;

  const [chatTranscript, setChatTranscript] = useState(defaultTranscript);
  const [speakerRole, setSpeakerRole] = useState<SpeakerRole>('CLIENT');
  const [quickMessage, setQuickMessage] = useState('');
  const [autoDraftAfterVoice, setAutoDraftAfterVoice] = useState(true);
  const [voiceHistory, setVoiceHistory] = useState<VoiceTranscriptionTurn[]>([]);
  const [dualSignOff, setDualSignOff] = useState(false);

  const [loading, setLoading] = useState(false);
  const [submittingContract, setSubmittingContract] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [ragData, setRagData] = useState<RagApiResponse | null>(null);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);
  const chatTranscriptRef = useRef(chatTranscript);
  const autoDraftRef = useRef(autoDraftAfterVoice);

  useEffect(() => {
    chatTranscriptRef.current = chatTranscript;
  }, [chatTranscript]);

  useEffect(() => {
    autoDraftRef.current = autoDraftAfterVoice;
  }, [autoDraftAfterVoice]);

  useEffect(() => {
    setChatTranscript(
      `Client: We liked your proposal. Can we split this into 2 milestones? Phase 1 for core architecture and hashing setup, and Phase 2 for full verification tests and final hand-off?\nFreelancer (${proposal.freelancerName}): Agreed! Let's structure both phases cleanly for the total agreed bid of ₹${proposal.bidAmount}.`
    );
    setVoiceHistory([]);
    setQuickMessage('');
    setDualSignOff(false);
    setRagData(null);
    setMilestones([]);
    setError(null);
    setSuccessMsg(null);
  }, [proposal.id, proposal.bidAmount, proposal.freelancerName]);

  const runRagGeneration = async (transcriptOverride?: string) => {
    const activeTranscript = transcriptOverride ?? chatTranscript;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/contracts/rag-generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId,
        },
        body: JSON.stringify({
          proposalId: proposal.id,
          chatTranscript: activeTranscript,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to generate milestones via RAG.');
      }

      setRagData(data.data);
      const cleaned = sanitizeGeneratedMilestones(data.data.milestones || [], proposal.bidAmount);
      setMilestones(cleaned);
      setDualSignOff(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred during RAG generation.');
    } finally {
      setLoading(false);
    }
  };

  const {
    isRecording,
    isTranscribing,
    recordingSeconds,
    liveCaptions,
    audioLevels,
    startRecording,
    stopAndTranscribe,
    cancelRecording,
    transcribeUploadedFile,
  } = useVoiceNegotiation({
    proposalId: proposal.id,
    currentUserId,
    onTranscribed: (turn) => {
      setVoiceHistory((prev) => [...prev, turn]);
      const base = chatTranscriptRef.current.trim();
      const updatedTranscript = base ? `${base}\n${turn.formattedLine}` : turn.formattedLine;
      chatTranscriptRef.current = updatedTranscript;
      setChatTranscript(updatedTranscript);
      if (autoDraftRef.current) {
        void runRagGeneration(updatedTranscript);
      }
    },
    onError: (msg) => setError(msg),
  });

  const handleClose = () => {
    if (isRecording) {
      cancelRecording();
    }
    onClose();
  };

  const handleAppendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = quickMessage.trim();
    if (!trimmed) return;
    const label = speakerRole === 'CLIENT' ? 'Client' : `Freelancer (${proposal.freelancerName})`;
    const timeTag = new Date().toISOString().slice(11, 16);
    const line = `[${timeTag} UTC] [${label}]: ${trimmed}`;
    setChatTranscript((prev) => (prev.trim() ? `${prev.trim()}\n${line}` : line));
    setQuickMessage('');
  };

  const handleUploadAudioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const speakerName = speakerRole === 'FREELANCER' ? proposal.freelancerName : undefined;
    void transcribeUploadedFile(file, speakerRole, speakerName);
  };

  const handleAutoBalance = () => {
    setError(null);
    setMilestones((prev) => autoBalanceMilestones(prev, proposal.bidAmount));
  };

  const presets = [
    {
      label: '2-Stage Agile Delivery',
      text: `Client: Let's split this project into two sprints. Sprint 1 covers architecture and UI layout. Sprint 2 covers core APIs, SHA-256 checksums, and automated testing for ₹${proposal.bidAmount}.`,
    },
    {
      label: '3-Phase Enterprise',
      text: `Client: We agreed on 3 phases: 1) Architecture & schemas (30%), 2) Core implementation & security (40%), 3) Testing suite & verification hand-off (30%).\nFreelancer (${proposal.freelancerName}): Confirmed for ₹${proposal.bidAmount} total.`,
    },
    {
      label: 'Clear Log',
      text: '',
    },
  ];

  const amountValidation = validateMilestoneAmounts(milestones, proposal.bidAmount);
  const { totalAmount: totalCalculatedAmount, isBalanced, allPositive, isWithinTolerance } =
    amountValidation;

  const handleCreateContract = async () => {
    if (submittingRef.current || submittingContract) return;
    if (milestones.length === 0) {
      setError('Please generate milestones before forming the contract.');
      return;
    }
    if (!allPositive) {
      setError('Every milestone must have an amount strictly greater than ₹0.00.');
      return;
    }
    if (!isWithinTolerance) {
      setError(
        `Milestones total (₹${totalCalculatedAmount.toFixed(2)}) must match agreed bid (₹${proposal.bidAmount.toFixed(2)}) within ₹0.01.`
      );
      return;
    }
    if (!dualSignOff) {
      setError('Confirm both Client & Freelancer agreement on the drafted milestones before locking escrow.');
      return;
    }

    submittingRef.current = true;
    setSubmittingContract(true);
    setError(null);
    try {
      const payload = {
        proposalId: proposal.id,
        transcriptHash: ragData?.transcriptHash,
        transcriptSummary: chatTranscript.trim() || undefined,
        milestones: milestones.map((m) => ({
          title: m.title,
          description: m.description,
          amount: Math.round(Number(m.amount) * 100) / 100,
          dueDate: new Date(m.dueDate).toISOString(),
          acceptanceChecklist: m.acceptanceChecklist,
        })),
      };

      const res = await fetch('/api/contracts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to form escrow contract.');
      }

      setSuccessMsg('Escrow contract formed with verified milestones and transcript audit hash.');
      setTimeout(() => {
        onContractCreated();
        handleClose();
      }, 900);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to form escrow contract.');
    } finally {
      submittingRef.current = false;
      setSubmittingContract(false);
    }
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      maxWidthClass="max-w-4xl"
      title="Voice, Chat & RAG Contract Architect"
      description="Capture negotiations via voice or chat, inspect grounded WBS templates, and seal verified escrow milestones."
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono2 text-paper-muted tabular-nums">
            {milestones.length > 0 && (
              <>
                <span
                  className={
                    isBalanced
                      ? 'text-success dark:text-success-light font-semibold'
                      : 'text-danger dark:text-danger-light font-semibold'
                  }
                >
                  Total: ₹{totalCalculatedAmount.toFixed(2)} / ₹{proposal.bidAmount.toFixed(2)}{' '}
                  {isBalanced
                    ? '✓ Exact Match (±₹0.01)'
                    : !allPositive
                    ? '⚠ Amounts must be > ₹0'
                    : '⚠ Must match bid (±₹0.01)'}
                </span>
                {!isBalanced && (
                  <button
                    type="button"
                    onClick={handleAutoBalance}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-tint border border-brand-base/35 text-brand-dark dark:text-brand-light font-semibold hover:bg-brand-base hover:text-brand-fg transition-colors cursor-pointer"
                  >
                    <Scale className="w-3 h-3" aria-hidden="true" />
                    Auto-Balance
                  </button>
                )}
              </>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={loading || submittingContract || isTranscribing}
              onClick={handleClose}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            {milestones.length > 0 && (
              <button
                type="button"
                disabled={loading || submittingContract || !isBalanced || !dualSignOff}
                onClick={handleCreateContract}
                className="btn btn-sm btn-primary"
              >
                {submittingContract ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Forming Contract...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Approve &amp; Create Contract</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Top Scope Strip */}
        <div className="p-3.5 bg-surface-elevated border border-line rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-mono2 text-paper-faint uppercase block">Project Scope</span>
            <p className="font-semibold text-paper truncate">{project.title}</p>
            <span className="text-[11px] text-paper-muted font-mono2 tabular-nums">
              Budget: ₹{project.budget.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono2 text-paper-faint uppercase block">Selected Engineer &amp; Bid</span>
            <p className="font-semibold text-paper truncate">{proposal.freelancerName}</p>
            <span className="text-[11px] text-success dark:text-success-light font-mono2 font-bold tabular-nums">
              Agreed Bid: ₹{proposal.bidAmount.toFixed(2)}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono2 text-paper-faint uppercase block">Evidence Seal</span>
            {ragData?.transcriptHash ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono2 text-brand-dark dark:text-brand-light font-semibold">
                <Hash className="w-3 h-3 text-brand-base" aria-hidden="true" />
                {ragData.transcriptHash.slice(0, 14)}…
              </span>
            ) : (
              <span className="text-[11px] font-mono2 text-paper-muted">Generated on draft</span>
            )}
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div role="alert" className="p-3 bg-danger-tint border border-danger/35 rounded-xl text-xs text-danger dark:text-danger-light flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div role="status" className="p-3 bg-success-tint border border-success/35 rounded-xl text-xs text-success dark:text-success-light flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Two-Column Negotiation Studio + Contract Architect */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Audio/Voice & Chat Negotiation Room (5 cols) */}
          <div className="lg:col-span-5 space-y-3 p-4 rounded-2xl bg-surface-elevated border border-line">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-paper flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
                Live Voice &amp; Chat Room
              </h3>
              <span className="text-[10px] font-mono2 text-brand-dark dark:text-brand-light px-2 py-0.5 rounded-full bg-brand-tint border border-brand-base/30 font-semibold">
                Whisper v3 Turbo
              </span>
            </div>

            {/* Active Speaker Switcher */}
            <div>
              <span className="text-[10px] font-mono2 uppercase text-paper-faint block mb-1.5">
                Speaker Attribution
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface border border-line">
                <button
                  type="button"
                  aria-pressed={speakerRole === 'CLIENT'}
                  disabled={isRecording || isTranscribing}
                  onClick={() => setSpeakerRole('CLIENT')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-mono2 font-semibold transition-colors cursor-pointer ${
                    speakerRole === 'CLIENT'
                      ? 'bg-brand-base text-brand-fg shadow-xs'
                      : 'text-paper-muted hover:text-paper'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                  Client
                </button>
                <button
                  type="button"
                  aria-pressed={speakerRole === 'FREELANCER'}
                  disabled={isRecording || isTranscribing}
                  onClick={() => setSpeakerRole('FREELANCER')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-mono2 font-semibold transition-colors cursor-pointer ${
                    speakerRole === 'FREELANCER'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-paper-muted hover:text-paper'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Freelancer
                </button>
              </div>
            </div>

            {/* Voice Capture Card */}
            <div className="p-3 rounded-xl bg-surface border border-line space-y-2.5">
              {isRecording ? (
                <>
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-danger-tint border border-danger/30"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono2 text-danger dark:text-danger-light font-bold tabular-nums">
                      <span className="w-2 h-2 rounded-full bg-danger animate-ping" aria-hidden="true" />
                      REC {formatTimer(recordingSeconds)} · {speakerRole}
                    </span>
                    <div className="flex items-end gap-1 h-5" aria-hidden="true">
                      {audioLevels.map((lvl, idx) => (
                        <span
                          key={idx}
                          style={{ height: `${Math.max(20, lvl)}%` }}
                          className="w-1 rounded-full bg-brand-base transition-[height] duration-75"
                        />
                      ))}
                    </div>
                  </div>
                  {liveCaptions && (
                    <p className="text-[11px] font-mono2 text-paper-muted italic bg-surface-elevated p-2 rounded-lg border border-line">
                      Live preview: {liveCaptions}
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={stopAndTranscribe}
                      className="flex-1 btn btn-sm btn-primary"
                    >
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>Stop &amp; Transcribe</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="btn btn-sm btn-ghost text-xs"
                    >
                      Discard
                    </button>
                  </div>
                </>
              ) : isTranscribing ? (
                <div className="flex items-center justify-center gap-2 py-2 text-xs font-mono2 text-brand-dark dark:text-brand-light">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-base" aria-hidden="true" />
                  <span>Transcribing audio with Groq Whisper...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loading || submittingContract}
                    onClick={() =>
                      startRecording(
                        speakerRole,
                        speakerRole === 'FREELANCER' ? proposal.freelancerName : undefined
                      )
                    }
                    className="flex-1 btn btn-sm btn-secondary border-brand-base/35 text-brand-dark dark:text-brand-light"
                  >
                    <Mic className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
                    <span>Record {speakerRole === 'CLIENT' ? 'Client' : 'Freelancer'} Voice</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading || submittingContract}
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload pre-recorded audio clip (webm, wav, mp3, m4a)"
                    className="btn btn-sm btn-ghost border border-line"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Audio</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,video/webm"
                    onChange={handleUploadAudioChange}
                    className="hidden"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-[11px] font-mono2 text-paper-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoDraftAfterVoice}
                  onChange={(e) => setAutoDraftAfterVoice(e.target.checked)}
                  className="accent-brand-base rounded"
                />
                <span>Auto-draft contract milestones after voice turn</span>
              </label>

              {voiceHistory.length > 0 && (
                <div className="pt-1 border-t border-line text-[10px] font-mono2 text-success dark:text-success-light font-semibold">
                  ✓ {voiceHistory.length} verified voice clip{voiceHistory.length > 1 ? 's' : ''} hashed &amp; transcribed
                </div>
              )}
            </div>

            {/* Quick Text Chat Turn Input */}
            <form onSubmit={handleAppendMessage} className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickMessage}
                onChange={(e) => setQuickMessage(e.target.value)}
                placeholder={`Type message as ${speakerRole.toLowerCase()}...`}
                className="flex-1 text-xs font-mono2 px-3 py-2 rounded-xl bg-surface border border-line text-paper placeholder-paper-faint focus:outline-none focus:border-brand-base"
              />
              <button
                type="submit"
                disabled={!quickMessage.trim()}
                aria-label="Append negotiation message"
                className="btn btn-sm btn-secondary px-2.5"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>

            {/* Combined Negotiation Log */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="rag-chat-transcript"
                  className="text-[11px] font-semibold text-paper flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3 h-3 text-brand-base" aria-hidden="true" /> Combined Negotiation Log
                </label>
                <span className="text-[10px] font-mono2 text-paper-faint">RAG Context</span>
              </div>
              <textarea
                id="rag-chat-transcript"
                rows={5}
                value={chatTranscript}
                onChange={(e) => setChatTranscript(e.target.value)}
                className="w-full text-[11px] font-mono2 p-2.5 bg-surface border border-line rounded-xl text-paper placeholder-paper-faint focus:outline-none focus:border-brand-base resize-y"
                placeholder="Voice transcriptions and negotiated chat messages appear here..."
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {presets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setChatTranscript(preset.text)}
                    className="text-[10px] font-mono2 px-2 py-1 rounded-md bg-surface border border-line hover:border-brand-base text-paper-muted hover:text-paper transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={loading || submittingContract || isRecording || isTranscribing}
              onClick={() => runRagGeneration()}
              className="w-full btn btn-md btn-primary"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Retrieving WBS &amp; Drafting...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{milestones.length > 0 ? 'Re-Draft Milestones via RAG' : 'Draft Contract Milestones via RAG'}</span>
                </>
              )}
            </button>
          </div>

          {/* RIGHT COLUMN: Retrieved WBS Context & Editable Contract Milestones (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            {!ragData && milestones.length === 0 && (
              <div className="p-8 rounded-2xl border border-dashed border-line bg-surface-elevated/40 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-brand-base mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-paper">Ready to Synthesize Escrow Contract</p>
                <p className="text-xs text-paper-muted max-w-md mx-auto">
                  Record a voice turn on the left or customize the negotiation log, then click{' '}
                  <strong className="text-paper">Draft Contract Milestones via RAG</strong> to inspect retrieved WBS templates and edit milestone payouts.
                </p>
              </div>
            )}

            {ragData && (
              <div className="p-4 bg-surface border border-brand-base/30 rounded-2xl space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-paper flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-brand-base" aria-hidden="true" />
                    Retrieved WBS Knowledge Context ({ragData.retrievedContext.matchedDocuments.length})
                  </span>
                  <span
                    className={
                      ragData.generationMode === 'GROQ_RAG'
                        ? 'badge badge-fsm-approved'
                        : 'badge badge-fsm-timeout'
                    }
                  >
                    {ragData.generationMode === 'GROQ_RAG'
                      ? `Groq LLM · ${ragData.modelUsed}`
                      : `Offline Heuristic Fallback · ${ragData.modelUsed}`}
                  </span>
                </div>

                <p className="text-xs text-paper-muted italic">{ragData.summaryExplanation}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ragData.retrievedContext.matchedDocuments.map((doc) => {
                    const fitPct = Math.max(0, Math.min(100, Math.round(doc.similarityScore * 100)));
                    return (
                      <div key={doc.id} className="p-3 bg-surface-elevated rounded-xl border border-line text-[11px] space-y-1.5">
                        <div className="flex items-center justify-between font-semibold text-paper gap-2">
                          <span className="truncate" title={doc.title}>{doc.title}</span>
                          <span className="text-[10px] font-mono2 text-success dark:text-success-light font-bold tabular-nums shrink-0">
                            {fitPct}% fit
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface border border-line overflow-hidden">
                          <div className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full" style={{ width: `${fitPct}%` }} />
                        </div>
                        <p className="text-[10px] font-mono2 text-paper-faint truncate">
                          {doc.category}
                          {doc.matchedTokens && doc.matchedTokens.length > 0
                            ? ` · tokens: ${doc.matchedTokens.slice(0, 4).join(', ')}`
                            : ''}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-1 flex items-start gap-1.5 text-[11px] font-mono2 text-paper-faint">
                  <ShieldCheck className="w-3.5 h-3.5 text-success dark:text-success-light shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Escrow Policies Applied: SHA-256 deliverable checksum, 7-day watchdog window, dispute Merkle arbitration.
                  </span>
                </div>
              </div>
            )}

            {milestones.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="eyebrow">Editable Draft Milestones ({milestones.length})</h4>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono2 text-paper-faint">
                      Strict sum check (±₹0.01)
                    </span>
                    {!isBalanced && (
                      <button
                        type="button"
                        onClick={handleAutoBalance}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-tint border border-brand-base/35 text-[11px] font-mono2 font-semibold text-brand-dark dark:text-brand-light hover:bg-brand-base hover:text-brand-fg transition-colors cursor-pointer"
                      >
                        <Scale className="w-3 h-3" aria-hidden="true" />
                        Auto-Balance
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {milestones.map((m, idx) => {
                    const invalidAmount = !Number.isFinite(Number(m.amount)) || Number(m.amount) <= 0;
                    return (
                      <div
                        key={idx}
                        className={`p-3.5 bg-surface rounded-xl border space-y-2 transition-colors ${
                          invalidAmount ? 'border-danger ring-1 ring-danger/30' : 'border-line hover:border-brand-base/45'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <input
                            type="text"
                            aria-label={`Milestone ${idx + 1} title`}
                            value={m.title}
                            onChange={(e) => {
                              const updated = [...milestones];
                              updated[idx] = { ...updated[idx], title: e.target.value };
                              setMilestones(updated);
                            }}
                            className="flex-1 text-xs font-semibold text-paper bg-transparent border-b border-line focus:border-brand-base focus:outline-none pb-0.5"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-xs font-mono2 text-paper-muted">₹</span>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              aria-label={`Milestone ${idx + 1} amount in INR`}
                              value={Number.isFinite(m.amount) ? m.amount : ''}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                const updated = [...milestones];
                                updated[idx] = {
                                  ...updated[idx],
                                  amount: Number.isFinite(parsed) ? parsed : 0,
                                };
                                setMilestones(updated);
                              }}
                              className={`w-28 text-xs font-mono2 font-bold tabular-nums px-2 py-1 rounded-lg border text-right focus:outline-none ${
                                invalidAmount
                                  ? 'bg-danger-tint border-danger text-danger dark:text-danger-light'
                                  : 'bg-surface-elevated border-line text-paper focus:border-brand-base'
                              }`}
                            />
                          </div>
                        </div>

                        {invalidAmount && (
                          <p className="text-[11px] font-mono2 text-danger dark:text-danger-light">
                            Milestone amount must be greater than ₹0.00. Click Auto-Balance to resolve.
                          </p>
                        )}

                        <textarea
                          rows={2}
                          aria-label={`Milestone ${idx + 1} description`}
                          value={m.description}
                          onChange={(e) => {
                            const updated = [...milestones];
                            updated[idx] = { ...updated[idx], description: e.target.value };
                            setMilestones(updated);
                          }}
                          className="w-full text-xs text-paper-muted bg-surface-elevated border border-line rounded-lg p-2 focus:outline-none focus:border-brand-base resize-none"
                        />

                        <div className="flex items-center justify-between pt-1 border-t border-line text-[10px] font-mono2 text-paper-faint">
                          <label className="flex items-center gap-1.5">
                            <Calendar className="w-3 h-3 text-brand-base" aria-hidden="true" />
                            <span>Due:</span>
                            <input
                              type="date"
                              value={toDateInputValue(m.dueDate)}
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const parsed = new Date(`${e.target.value}T00:00:00.000Z`);
                                if (isNaN(parsed.getTime())) return;
                                const updated = [...milestones];
                                updated[idx] = {
                                  ...updated[idx],
                                  dueDate: parsed.toISOString(),
                                };
                                setMilestones(updated);
                              }}
                              className="bg-surface-elevated border border-line rounded px-1.5 py-0.5 text-paper focus:outline-none focus:border-brand-base tabular-nums"
                            />
                          </label>
                          <span className="flex items-center gap-1 text-paper-muted tabular-nums">
                            <ListChecks className="w-3 h-3 text-success dark:text-success-light" aria-hidden="true" />{' '}
                            {m.acceptanceChecklist.length} criteria
                          </span>
                        </div>

                        {m.acceptanceChecklist.length > 0 && (
                          <div className="bg-surface-elevated p-2.5 rounded-lg space-y-1 border border-line">
                            {m.acceptanceChecklist.map((item, cIdx) => (
                              <div
                                key={cIdx}
                                className="flex items-center gap-1.5 text-[10px] text-paper-muted font-mono2"
                              >
                                <CheckCircle2 className="w-2.5 h-2.5 text-success dark:text-success-light shrink-0" aria-hidden="true" />
                                <span>{item}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Explicit Dual-Party Safeguard before locking escrow */}
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-brand-tint/45 border border-brand-base/30 text-xs text-paper cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dualSignOff}
                    onChange={(e) => setDualSignOff(e.target.checked)}
                    className="mt-0.5 accent-brand-base"
                  />
                  <span>
                    <strong className="text-brand-dark dark:text-brand-light">Two-Party Verification Sign-Off:</strong>{' '}
                    Client and <strong>{proposal.freelancerName}</strong> reviewed the drafted milestone amounts,
                    deadlines, and acceptance checklists (sealed with SHA-256 transcript digest).
                  </span>
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
