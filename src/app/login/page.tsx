'use client';

import React, { useState, useEffect, useTransition, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Shield,
  ShieldCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Briefcase,
  Code2,
  Scale,
  KeyRound,
  Loader2,
  Volume2,
  VolumeX,
  Server,
  CheckCircle2,
  Video,
} from 'lucide-react';
import { useRole, Role } from '@/components/layout/RoleContext';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { ThemePalettePicker } from '@/components/theme/ThemePalettePicker';
import type { VaultState } from '@/components/auth/MechanicalEscrowVault';
import type { VideoAvatarState as AvatarState } from '@/components/auth/RealisticAiVideoAvatar';
import {
  playTumblerClick,
  playVaultUnlock,
  playVaultError,
  playSwitchClick,
  setMuted,
} from '@/lib/vault-audio';

function VisualizerPlaceholder() {
  return (
    <div className="flex flex-col items-center justify-center">
      <div className="w-[220px] h-[220px] rounded-full bg-surface-elevated border border-line animate-pulse" />
      <div className="mt-4 h-7 w-52 rounded-full bg-surface-elevated border border-line animate-pulse" />
    </div>
  );
}

const DynamicMonkeyAvatar = dynamic(
  () => import('@/components/auth/InteractiveMonkeyAvatar').then((m) => m.InteractiveMonkeyAvatar),
  { ssr: false, loading: () => <VisualizerPlaceholder /> }
);

const DynamicMechanicalVault = dynamic(
  () => import('@/components/auth/MechanicalEscrowVault').then((m) => m.MechanicalEscrowVault),
  { ssr: false, loading: () => <VisualizerPlaceholder /> }
);

const DynamicAiAvatarAgent = dynamic(
  () => import('@/components/auth/AiAvatarSecurityAgent').then((m) => m.AiAvatarSecurityAgent),
  { ssr: false, loading: () => <VisualizerPlaceholder /> }
);

const LoginTelemetryPill = React.memo(function LoginTelemetryPill() {
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    let active = true;
    fetch('/api/telemetry')
      .then((res) => (res?.ok ? res.json() : null))
      .then((payload) => {
        if (active && typeof payload?.data?.dbLatencyMs === 'number') {
          setLatencyMs(payload.data.dbLatencyMs);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-surface-elevated border border-line text-[11px] font-mono2 text-paper-muted tabular-nums">
      <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
        <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
        Session Secure
      </span>
      <span className="text-line-strong" aria-hidden="true">•</span>
      <span className="flex items-center gap-1 text-brand-dark dark:text-brand-base font-medium">
        <Server className="w-3 h-3" aria-hidden="true" />
        Ledger Sync
      </span>
      <span className="text-line-strong" aria-hidden="true">•</span>
      <span className="text-paper-muted tabular-nums">
        {latencyMs !== null ? `${latencyMs.toFixed(1)} ms` : 'Ready'}
      </span>
    </div>
  );
});

const SHOW_DEMO_CREDENTIALS = process.env.NODE_ENV !== 'production';

interface PersonaProfile {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  title: string;
  badgeLabel: string;
  badgeStyle: string;
  balanceFormatted: string;
  devScore: number;
  description: string;
  icon: React.ElementType;
}

const PERSONA_PROFILES: PersonaProfile[] = [
  {
    id: '9d640d0c-137c-47dd-a118-084d7e2ec807',
    name: 'Alice Chen',
    email: 'client1@escrow.local',
    password: 'Password123!',
    role: 'CLIENT',
    title: 'Enterprise Client',
    badgeLabel: 'Funded Client',
    badgeStyle: 'text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/30',
    balanceFormatted: '₹10,000.00',
    devScore: 50,
    description: 'Creates contracts, locks milestone deposits, reviews SHA-256 deliverables, and authorizes payout release.',
    icon: Briefcase,
  },
  {
    id: 'a7a09030-f1c7-4d58-82db-e7a556871fc4',
    name: 'Charlie Vance',
    email: 'dev1@escrow.local',
    password: 'Password123!',
    role: 'FREELANCER',
    title: 'Lead Full-Stack Dev',
    badgeLabel: 'Top Rated 92%',
    badgeStyle: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    balanceFormatted: '₹2,500.00',
    devScore: 92,
    description: 'Claims locked milestones, submits SHA-256 checksummed evidence, and handles review timeout claims.',
    icon: Code2,
  },
  {
    id: '54da6e71-a111-49f9-ac18-e25817066cbf',
    name: 'Hon. Justine',
    email: 'reviewer1@escrow.local',
    password: 'Password123!',
    role: 'REVIEWER',
    title: 'Dispute Magistrate',
    badgeLabel: 'Arbitrator',
    badgeStyle: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30',
    balanceFormatted: 'Escrow Neutral',
    devScore: 98,
    description: 'Inspects frozen disputes, compares cryptographic Merkle proofs, and issues binding split or full rulings.',
    icon: Scale,
  },
  {
    id: '233616fd-2260-4131-882a-bb9e50f295b1',
    name: 'Platform Administrator',
    email: 'admin@escrow.local',
    password: 'Password123!',
    role: 'ADMIN',
    title: 'Settlement & Audit Officer',
    badgeLabel: 'Root Authority',
    badgeStyle: 'text-purple-700 dark:text-purple-400 bg-purple-500/10 border-purple-500/30',
    balanceFormatted: 'Treasury Vault',
    devScore: 100,
    description: 'Verifies incoming UPI UTR deposits, dispatches freelancer payout settlements, and audits immutable ledger chains.',
    icon: ShieldCheck,
  },
];

interface PersonaCardsColumnProps {
  activeTab: 'credentials' | 'personas';
  authenticatingPersonaId: string | null;
  highlightedRole: Role | null;
  onPersonaSignIn: (persona: PersonaProfile) => void;
  onPersonaFill: (persona: PersonaProfile) => void;
}

const PersonaCardsColumn = React.memo(function PersonaCardsColumn({
  activeTab,
  authenticatingPersonaId,
  highlightedRole,
  onPersonaSignIn,
  onPersonaFill,
}: PersonaCardsColumnProps) {
  return (
    <div
      className={`space-y-3 ${
        activeTab === 'personas' ? 'block' : 'hidden lg:block'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-sm text-paper">
            Quick Demo Personas
          </h2>
          <p className="text-[11px] text-paper-muted">
            Instant RBAC credential fill or one-click authentication
          </p>
        </div>
        <span className="text-[10px] font-mono2 px-2 py-0.5 rounded bg-surface-elevated border border-line text-paper-muted font-semibold tabular-nums shrink-0">
          4 Roles
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {PERSONA_PROFILES.map((persona) => {
          const IconComponent = persona.icon;
          const isLoggingIn = authenticatingPersonaId === persona.id;

          return (
            <div
              key={persona.id}
              className={`group rounded-xl bg-surface border p-3.5 transition-[border-color,box-shadow] duration-150 hover:border-brand-base/55 flex flex-col justify-between gap-2.5 ${
                isLoggingIn || highlightedRole === persona.role
                  ? 'border-brand-base ring-1 ring-brand-base shadow-xs'
                  : 'border-line shadow-2xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center group-hover:border-brand-base/50 transition-colors shrink-0">
                    <IconComponent className="w-3.5 h-3.5 text-brand-dark dark:text-brand-base" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-xs text-paper truncate">
                      {persona.name}
                    </h3>
                    <p className="text-[10px] font-mono2 text-paper-muted truncate">
                      {persona.email}
                    </p>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono2 font-bold border shrink-0 ${persona.badgeStyle}`}>
                  {persona.role}
                </span>
              </div>

              <div className="pt-2 border-t border-line flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono2 font-semibold text-paper truncate tabular-nums">
                  {persona.balanceFormatted}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(authenticatingPersonaId)}
                    aria-label={`Fill credentials for ${persona.name}`}
                    onClick={() => onPersonaFill(persona)}
                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-surface-elevated hover:bg-surface-highlight border border-line text-paper-muted hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Fill
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(authenticatingPersonaId)}
                    aria-label={`Authenticate as ${persona.name}, ${persona.title}`}
                    onClick={() => onPersonaSignIn(persona)}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                      isLoggingIn
                        ? 'bg-brand-base text-brand-fg border-brand-base'
                        : 'bg-brand-tint border-brand-base/30 text-brand-dark dark:text-brand-light hover:bg-brand-base hover:text-brand-fg'
                    }`}
                  >
                    {isLoggingIn ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        <span>...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="w-2.5 h-2.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default function LoginPage() {
  const router = useRouter();
  const { setRole } = useRole();
  const [, startTransition] = useTransition();

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);

  // Visualizer Mode: 'monkey', 'vault', 'coder', or 'video' (lazy-loaded independently for locked 60fps)
  const [visualizerMode, setVisualizerMode] = useState<'monkey' | 'vault' | 'coder' | 'video'>('monkey');
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  // Vault state
  const [vaultState, setVaultState] = useState<VaultState>('idle');

  // Interaction feedback states
  const [authenticatingPersonaId, setAuthenticatingPersonaId] = useState<string | null>(null);
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [authTargetName, setAuthTargetName] = useState<string>('');

  // Mobile view switcher & optional pre-selected role (?role=...)
  const [activeTab, setActiveTab] = useState<'credentials' | 'personas'>('credentials');
  const [highlightedRole, setHighlightedRole] = useState<Role | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawRole = params.get('role')?.toLowerCase();
    const roleMap: Record<string, Role> = {
      client: 'CLIENT',
      freelancer: 'FREELANCER',
      arbitrator: 'REVIEWER',
      reviewer: 'REVIEWER',
      admin: 'ADMIN',
    };
    const mappedRole = rawRole ? roleMap[rawRole] : undefined;
    if (mappedRole) {
      setHighlightedRole(mappedRole);
      const matched = PERSONA_PROFILES.find((p) => p.role === mappedRole);
      if (matched) {
        setEmail(matched.email);
      }
      setActiveTab('personas');
    }
  }, []);

  // Compute live entropy and synthetic hash ONLY when Vault mode is active
  const { entropy, hashPreview } = useMemo(() => {
    if (visualizerMode !== 'vault') {
      return {
        entropy: 0,
        hashPreview: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      };
    }

    const input = `${email}:${password}`;
    if (!input || input === ':') {
      return {
        entropy: 0,
        hashPreview: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      };
    }

    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    const hex = (hash >>> 0).toString(16).padStart(8, '0');
    const fullSyntheticDigest = `${hex}${hex.split('').reverse().join('')}4f89d312bc901a7e456def891234abcd`;
    const computedEntropy = Math.min(100, Math.round((email.length * 3 + password.length * 6) * 1.2));

    return {
      entropy: computedEntropy,
      hashPreview: fullSyntheticDigest,
    };
  }, [email, password, visualizerMode]);

  const hasPassword = password.length > 0;
  const avatarState: AvatarState = useMemo(() => {
    if (authSuccess) return 'speaking';
    if (isFormSubmitting || authenticatingPersonaId) return 'thinking';
    if (vaultState === 'typing') {
      return hasPassword ? 'working' : 'listening';
    }
    return 'idle';
  }, [authSuccess, isFormSubmitting, authenticatingPersonaId, vaultState, hasPassword]);

  const toggleSound = () => {
    const nextState = !isAudioEnabled;
    setIsAudioEnabled(nextState);
    setMuted(!nextState);
    if (nextState) {
      playSwitchClick();
    }
  };

  const handleInputChange = (field: 'email' | 'password', value: string) => {
    if (errorMessage) setErrorMessage(null);
    if (field === 'email') setEmail(value);
    if (field === 'password') setPassword(value);
    playTumblerClick();
    if (vaultState !== 'typing') {
      setVaultState('typing');
    }
  };

  const executeLogin = useCallback(
    async (targetEmail: string, targetPass: string, personaProfile?: PersonaProfile) => {
      setErrorMessage(null);
      setVaultState('verifying');

      if (personaProfile) {
        setAuthenticatingPersonaId(personaProfile.id);
      } else {
        setIsFormSubmitting(true);
      }

      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: targetEmail, password: targetPass }),
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error?.message || 'Authentication failed. Please verify credentials.');
        }

        const user = data.data.user;
        setAuthTargetName(user.name);
        setAuthSuccess(true);
        setVaultState('unlocked');
        playVaultUnlock();

        const userRole = (user.role as Role) || (personaProfile?.role ?? 'CLIENT');
        setRole(userRole);
        if (typeof window !== 'undefined') {
          localStorage.setItem('activeRole', userRole);
        }

        startTransition(() => {
          setTimeout(() => {
            const urlParams = new URLSearchParams(window.location.search);
            const rawRedirect = urlParams.get('redirect');
            const redirectTarget =
              rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
                ? rawRedirect
                : '/dashboard';
            router.push(redirectTarget);
          }, 700);
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Network error communicating with authentication service.';
        setErrorMessage(msg);
        setAuthSuccess(false);
        setVaultState('error');
        playVaultError();

        setTimeout(() => {
          setVaultState('idle');
        }, 1800);
      } finally {
        setAuthenticatingPersonaId(null);
        setIsFormSubmitting(false);
      }
    },
    [router, setRole]
  );

  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      setVaultState('error');
      playVaultError();
      return;
    }
    executeLogin(email.trim(), password);
  };

  const handlePersonaSignIn = useCallback(
    (persona: PersonaProfile) => {
      playSwitchClick();
      setIsPasswordFocused(false);
      setEmail(persona.email);
      setPassword(persona.password);
      executeLogin(persona.email, persona.password, persona);
    },
    [executeLogin]
  );

  const handlePersonaFill = useCallback((persona: PersonaProfile) => {
    playSwitchClick();
    setErrorMessage(null);
    setHighlightedRole(persona.role);
    setIsPasswordFocused(false);
    setEmail(persona.email);
    setPassword(persona.password);
    setVaultState('typing');
    setActiveTab('credentials');
    emailInputRef.current?.focus();
  }, []);

  const applyMasterPassword = () => {
    playSwitchClick();
    setErrorMessage(null);
    setPassword('VAIBHAV2667');
    setVaultState('typing');
  };

  return (
    <div className="relative min-h-screen bg-charcoal text-paper flex flex-col justify-between overflow-x-hidden font-sans transition-colors duration-200">
      {/* Subtle Light-First Structural Grid */}
      <div className="absolute inset-0 pointer-events-none grid-lines opacity-65" />

      {/* Top Header Navigation */}
      <header className="relative z-30 h-14 border-b border-line bg-surface/92 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between transition-colors">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-base">
            <div className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center p-0.5 group-hover:border-brand-base/60 transition-colors shadow-xs overflow-hidden">
              <Image
                src="/assets/gigaflow-mark.png"
                alt="GigaFlow Mark"
                width={28}
                height={28}
                className="w-full h-full object-contain"
                priority
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-base tracking-tight text-paper">
                Giga<span className="text-brand-dark dark:text-brand-base">Flow</span>
              </span>
              <span className="text-[9px] font-mono2 px-1.5 py-0.5 rounded bg-brand-tint border border-brand-base/30 text-brand-dark dark:text-brand-light font-bold">
                ESCROW
              </span>
            </div>
          </Link>
        </div>

        {/* Realtime Telemetry, Audio Controls & Theme Controls */}
        <div className="flex items-center gap-2">
          <LoginTelemetryPill />

          <button
            type="button"
            onClick={toggleSound}
            aria-label={isAudioEnabled ? 'Mute mechanical vault audio' : 'Unmute mechanical vault audio'}
            className="w-8.5 h-8.5 inline-flex items-center justify-center rounded-lg bg-surface-elevated border border-line text-paper-muted hover:text-paper hover:border-line-strong transition-colors cursor-pointer"
          >
            {isAudioEnabled ? (
              <Volume2 className="w-4 h-4 text-brand-dark dark:text-brand-base" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-paper-faint" aria-hidden="true" />
            )}
          </button>

          <ThemePalettePicker size="sm" />
          <ThemeToggle size="sm" />

          <Link
            href="/"
            className="text-xs font-medium text-paper-muted hover:text-paper px-3 py-1.5 rounded-lg border border-line hover:border-line-strong bg-surface-elevated transition-colors"
          >
            Home
          </Link>
        </div>
      </header>

      {/* Split-Studio Edge-to-Edge Authentication Layout */}
      <main className="relative z-20 flex-1 w-full grid lg:grid-cols-12">
        {/* Mobile View Toggle */}
        <div className="lg:hidden col-span-full px-4 pt-5 flex items-center justify-center">
          <div
            role="tablist"
            className="grid grid-cols-2 p-1 rounded-xl bg-surface-elevated border border-line max-w-xs w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'credentials'}
              onClick={() => {
                playSwitchClick();
                setActiveTab('credentials');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'credentials'
                  ? 'bg-brand-base text-brand-fg shadow-xs'
                  : 'text-paper-muted hover:text-paper'
              }`}
            >
              Security Terminal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'personas'}
              onClick={() => {
                playSwitchClick();
                setActiveTab('personas');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'personas'
                  ? 'bg-brand-base text-brand-fg shadow-xs'
                  : 'text-paper-muted hover:text-paper'
              }`}
            >
              1-Click Personas
            </button>
          </div>
        </div>

        {/* Left Architectural Visualizer Stage Pane */}
        <section
          className={`lg:col-span-5 bg-surface-elevated/45 dark:bg-[#080c17]/90 border-b lg:border-b-0 lg:border-r border-line p-6 sm:p-10 flex flex-col justify-between gap-6 ${
            activeTab === 'credentials' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono2 text-brand-dark dark:text-brand-light font-semibold">
                <span className="w-2 h-2 rounded-full bg-brand-base animate-pulse" aria-hidden="true" />
                <span>ZERO-TRUST GATEWAY</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-line text-[10px] font-mono2 text-paper-muted font-semibold">
                <KeyRound className="w-3 h-3 text-brand-base" aria-hidden="true" />
                <span>SHA-256 HMAC</span>
              </div>
            </div>

            {/* Interactive Visualizer Selector */}
            <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-surface border border-line gap-1 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  playSwitchClick();
                  setVisualizerMode('monkey');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  visualizerMode === 'monkey'
                    ? 'bg-brand-base text-brand-fg shadow-xs'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <span aria-hidden="true">🐵</span>
                <span>Monkey Mascot</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playSwitchClick();
                  setVisualizerMode('vault');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  visualizerMode === 'vault'
                    ? 'bg-brand-base text-brand-fg shadow-xs'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vault Tumbler</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playSwitchClick();
                  setVisualizerMode('coder');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  visualizerMode === 'coder'
                    ? 'bg-brand-base text-brand-fg shadow-xs'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Security Coder</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playSwitchClick();
                  setVisualizerMode('video');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  visualizerMode === 'video'
                    ? 'bg-brand-base text-brand-fg shadow-xs'
                    : 'text-paper-muted hover:text-paper'
                }`}
              >
                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Video</span>
              </button>
            </div>
          </div>

          {/* Centerpiece Sentinel Stage */}
          <div className="py-4 flex flex-col items-center justify-center min-h-[272px]">
            {visualizerMode === 'monkey' && (
              <DynamicMonkeyAvatar
                emailValue={email}
                emailInputRef={emailInputRef}
                isEmailFocused={isEmailFocused}
                isPasswordFocused={isPasswordFocused}
                isShowPassword={showPassword}
                size={224}
              />
            )}

            {visualizerMode === 'vault' && (
              <DynamicMechanicalVault
                state={vaultState}
                hashPreview={hashPreview}
                progress={entropy}
              />
            )}

            {(visualizerMode === 'coder' || visualizerMode === 'video') && (
              <DynamicAiAvatarAgent
                state={avatarState}
                variant={visualizerMode}
                size={220}
                caption={
                  avatarState === 'working'
                    ? 'Security Sentinel: Verifying input credentials...'
                    : avatarState === 'thinking'
                    ? 'Security Sentinel: Validating cryptographic signature...'
                    : avatarState === 'speaking'
                    ? 'Security Sentinel: Access verified! Routing to workspace...'
                    : avatarState === 'listening'
                    ? 'Security Sentinel: Ready for identity input'
                    : 'Security Sentinel: Monitoring session gateway'
                }
              />
            )}
          </div>

          {/* Cryptographic Isolation Spec Footer inside Stage Pane */}
          <div className="bento-strip bg-surface grid grid-cols-3 divide-x divide-line text-center">
            <div className="p-3">
              <span className="text-[9px] font-mono2 uppercase text-paper-faint block">Signing</span>
              <span className="text-xs font-bold text-paper">HMAC-SHA256</span>
            </div>
            <div className="p-3">
              <span className="text-[9px] font-mono2 uppercase text-paper-faint block">Isolation</span>
              <span className="text-xs font-bold text-paper">4-Role RBAC</span>
            </div>
            <div className="p-3">
              <span className="text-[9px] font-mono2 uppercase text-paper-faint block">Guard</span>
              <span className="text-xs font-bold text-paper">Edge Enforced</span>
            </div>
          </div>
        </section>

        {/* Right Pane: Credentials Form + Compact 2x2 Quick Personas */}
        <section className="lg:col-span-7 bg-surface/65 px-5 sm:px-10 lg:px-14 py-8 flex flex-col justify-center">
          <div className="max-w-xl w-full mx-auto space-y-6">
            <div className={activeTab === 'credentials' ? 'block' : 'hidden lg:block'}>
              <div className="mb-5">
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-paper">
                  Escrow Security Gateway
                </h1>
                <p className="text-xs sm:text-sm text-paper-muted mt-1">
                  Sign in to access your role-isolated escrow ledger and dispute workbench
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-danger-tint border border-danger/30 text-danger dark:text-danger-light text-xs flex items-start gap-2.5 animate-shake"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-bold">Authentication Rejected: </span>
                    {errorMessage}
                  </div>
                </div>
              )}

              {authSuccess && (
                <div
                  role="status"
                  className="mb-4 p-3 rounded-xl bg-success-tint border border-success/30 text-success dark:text-success-light text-xs flex items-center gap-2.5 animate-fadeIn"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-bold">Access Granted: </span>
                    Welcome, <strong className="text-paper">{authTargetName}</strong>. Redirecting to workspace...
                  </div>
                </div>
              )}

              <form onSubmit={handleCredentialsSubmit} className="space-y-3.5" noValidate>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-paper mb-1.5"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-paper-faint" aria-hidden="true" />
                      <input
                        id="login-email"
                        ref={emailInputRef}
                        type="email"
                        required
                        aria-invalid={Boolean(errorMessage && !email.trim())}
                        value={email}
                        onFocus={() => {
                          setIsEmailFocused(true);
                          setIsPasswordFocused(false);
                          if (vaultState === 'idle') setVaultState('typing');
                        }}
                        onBlur={() => {
                          setIsEmailFocused(false);
                        }}
                        onChange={(e) => handleInputChange('email', e.target.value)}
                        placeholder="client1@escrow.local"
                        className="w-full pl-9 pr-3 py-2.5 bg-surface border border-line focus:border-brand-base focus:ring-2 focus:ring-brand-base/20 rounded-lg text-xs font-mono2 text-paper placeholder:text-paper-faint outline-none transition-[border-color,box-shadow] duration-150"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-paper"
                      >
                        Password
                      </label>
                      {SHOW_DEMO_CREDENTIALS && (
                        <button
                          type="button"
                          onClick={applyMasterPassword}
                          className="text-[10px] font-mono2 text-brand-dark dark:text-brand-light hover:underline cursor-pointer font-semibold"
                        >
                          Fill Master Key (VAIBHAV2667)
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-paper-faint" aria-hidden="true" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        aria-invalid={Boolean(errorMessage && !password)}
                        value={password}
                        onFocus={() => {
                          setIsPasswordFocused(true);
                          if (vaultState === 'idle') setVaultState('typing');
                        }}
                        onBlur={() => {
                          setIsPasswordFocused(false);
                        }}
                        onChange={(e) => handleInputChange('password', e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-9 pr-11 py-2.5 bg-surface border border-line focus:border-brand-base focus:ring-2 focus:ring-brand-base/20 rounded-lg text-xs font-mono2 text-paper placeholder:text-paper-faint outline-none transition-[border-color,box-shadow] duration-150"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onMouseDown={(e) => {
                          e.preventDefault();
                        }}
                        onTouchStart={(e) => {
                          e.preventDefault();
                        }}
                        onClick={() => {
                          playSwitchClick();
                          setShowPassword(!showPassword);
                        }}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-paper-muted hover:text-paper hover:bg-surface-highlight transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={isFormSubmitting || authSuccess}
                    className="btn btn-primary btn-md w-full"
                  >
                    {isFormSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Authenticating...</span>
                      </>
                    ) : authSuccess ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Authentication Verified</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In to Escrow Workspace</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playSwitchClick();
                      setIsGoogleSubmitting(true);
                      const rawRedirect =
                        typeof window !== 'undefined'
                          ? new URLSearchParams(window.location.search).get('redirect')
                          : null;
                      const safeTarget =
                        rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
                          ? rawRedirect
                          : '/dashboard';
                      window.location.href = `/api/auth/google?redirect=${encodeURIComponent(safeTarget)}`;
                    }}
                    disabled={isGoogleSubmitting || isFormSubmitting || authSuccess}
                    className="btn btn-secondary btn-md w-full text-xs"
                  >
                    {isGoogleSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-brand-base" aria-hidden="true" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                        </svg>
                        <span>Sign in with Google</span>
                      </>
                    )}
                  </button>
                </div>

                {SHOW_DEMO_CREDENTIALS && (
                  <div className="pt-2 flex items-center justify-between gap-2 text-[11px] font-mono2 text-paper-muted">
                    <span>
                      Demo passwords:{' '}
                      <code className="text-brand-dark dark:text-brand-light font-bold">Password123!</code> or{' '}
                      <code className="text-brand-dark dark:text-brand-light font-bold">VAIBHAV2667</code>
                    </span>
                    <span className="hidden sm:inline text-paper-faint">Local demonstration build</span>
                  </div>
                )}
              </form>
            </div>

            <div className="border-t border-line pt-5">
              <PersonaCardsColumn
                activeTab={activeTab}
                authenticatingPersonaId={authenticatingPersonaId}
                highlightedRole={highlightedRole}
                onPersonaSignIn={handlePersonaSignIn}
                onPersonaFill={handlePersonaFill}
              />
            </div>
          </div>
        </section>
      </main>

      {/* Terminal Footer */}
      <footer className="relative z-30 border-t border-line bg-surface px-4 sm:px-8 py-3 text-center text-xs font-mono2 text-paper-muted flex flex-col sm:flex-row items-center justify-between gap-2 transition-colors">
        <div>© 2026 GigaFlow Protocol · High-Assurance Escrow</div>
        <div className="flex items-center gap-3">
          <span>Engine 04 Web Terminal</span>
          <span aria-hidden="true">•</span>
          <span className="text-brand-dark dark:text-brand-base font-semibold">Multi-Engine RBAC</span>
        </div>
      </footer>
    </div>
  );
}
