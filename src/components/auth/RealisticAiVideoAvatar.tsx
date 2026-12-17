'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Bot, Pause, Play } from 'lucide-react';

export type VideoAvatarState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'working';

export interface RealisticAiVideoAvatarProps {
  state?: VideoAvatarState;
  size?: number;
  className?: string;
  caption?: string;
}

const CLIPS: Record<VideoAvatarState, string> = {
  idle: '/avatar/idle.mp4',
  listening: '/avatar/listening.mp4',
  thinking: '/avatar/thinking.mp4',
  working: '/avatar/working.mp4',
  speaking: '/avatar/speaking.mp4',
};

const STATE_MESSAGES: Record<VideoAvatarState, string> = {
  idle: 'AI Security Guardian: Ready',
  listening: 'AI Guardian: Listening to credentials',
  thinking: 'AI Guardian: Computing HMAC-SHA256 signature...',
  working: 'AI Guardian: Verifying dual-rail ledger...',
  speaking: 'AI Guardian: Identity authenticated! Welcome.',
};

export const RealisticAiVideoAvatar = React.memo(function RealisticAiVideoAvatar({
  state = 'idle',
  size = 220,
  className = '',
  caption,
}: RealisticAiVideoAvatarProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [videoError, setVideoError] = useState(false);

  // Respect prefers-reduced-motion automatically so low-power or reduced-motion browsers stay static
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setVideoEnabled(false);
    }
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setVideoEnabled(false);
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  // Sync single active <video> playback without preloading all 5 clips simultaneously
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !videoEnabled || videoError) return;

    const handleVisibility = () => {
      if (document.hidden) {
        videoEl.pause();
      } else {
        void videoEl.play().catch(() => {});
      }
    };

    if (!document.hidden) {
      void videoEl.play().catch(() => {
        // Autoplay restriction handled gracefully via poster fallback
      });
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      videoEl.pause();
    };
  }, [state, videoEnabled, videoError]);

  const showStaticFallback = !videoEnabled || videoError;

  return (
    <div className={`flex flex-col items-center justify-center select-none ${className}`}>
      {/* Outer Housing Container */}
      <div className="relative p-2 rounded-full bg-surface-elevated border border-line-strong shadow-sm">
        {/* Lightweight Composited Ring Accent */}
        <div
          className={`pointer-events-none absolute -inset-1 rounded-full border transition-opacity duration-300 ${
            state === 'thinking'
              ? 'border-brand-base/60 opacity-100'
              : state === 'speaking'
              ? 'border-emerald-500/60 opacity-100'
              : 'border-brand-base/25 opacity-70'
          }`}
        />

        {/* Video Circle Mask — mounts ONLY a single active <video> or static poster */}
        <div
          style={{ width: size, height: size }}
          className="relative rounded-full overflow-hidden border border-line-strong bg-[#0a0c10]"
        >
          {showStaticFallback ? (
            <img
              src="/avatar/poster.jpg"
              alt="AI Security Guardian Avatar"
              className="w-full h-full object-cover"
            />
          ) : (
            <video
              ref={videoRef}
              src={CLIPS[state]}
              poster="/avatar/poster.jpg"
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              onError={() => setVideoError(true)}
              className="w-full h-full object-cover pointer-events-none"
            />
          )}

          {/* Precision Crosshair HUD Overlay */}
          <div className="absolute inset-0 pointer-events-none border border-brand-base/20 rounded-full" />
        </div>

        {/* Floating Verified AI Badge + Lightweight Video Fallback Toggle */}
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-surface border border-line-strong px-2.5 py-0.5 shadow-xs whitespace-nowrap">
          <Bot className="w-3 h-3 text-brand-base shrink-0" aria-hidden="true" />
          <span className="text-[10px] font-mono2 font-semibold text-paper">AI-AVATAR</span>
          {!videoError && (
            <button
              type="button"
              onClick={() => setVideoEnabled((prev) => !prev)}
              aria-label={videoEnabled ? 'Pause avatar video for static mode' : 'Play avatar video'}
              title={videoEnabled ? 'Switch to lightweight static mode' : 'Enable live video mode'}
              className="ml-1 pl-1.5 border-l border-line text-paper-muted hover:text-paper cursor-pointer inline-flex items-center"
            >
              {videoEnabled ? (
                <Pause className="w-2.5 h-2.5" aria-hidden="true" />
              ) : (
                <Play className="w-2.5 h-2.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Caption Readout */}
      <div
        role="status"
        aria-live="polite"
        className="mt-5 px-3.5 py-1.5 rounded-full bg-surface-elevated border border-line text-xs font-mono2 text-paper-muted flex items-center gap-2 shadow-xs"
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            state === 'speaking'
              ? 'bg-emerald-500'
              : state === 'thinking' || state === 'working'
              ? 'bg-brand-base animate-pulse'
              : 'bg-brand-base/75'
          }`}
          aria-hidden="true"
        />
        <span>{caption || STATE_MESSAGES[state]}</span>
      </div>
    </div>
  );
});
