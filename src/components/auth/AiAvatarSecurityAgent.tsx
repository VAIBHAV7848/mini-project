'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { VideoAvatarState } from './RealisticAiVideoAvatar';

function AvatarLoadingFallback({ size = 220 }: { size?: number }) {
  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div
        style={{ width: size, height: size }}
        className="rounded-full bg-surface-elevated border border-line animate-pulse"
        aria-hidden="true"
      />
      <div className="mt-4 h-7 w-48 rounded-full bg-surface-elevated border border-line animate-pulse" />
    </div>
  );
}

const DynamicRealisticVideoAvatar = dynamic(
  () => import('./RealisticAiVideoAvatar').then((m) => m.RealisticAiVideoAvatar),
  { ssr: false, loading: () => <AvatarLoadingFallback /> }
);

const DynamicReactAiAvatarCoder = dynamic(
  () => import('./ReactAiAvatarCoder').then((m) => m.ReactAiAvatarCoder),
  { ssr: false, loading: () => <AvatarLoadingFallback /> }
);

const DynamicReactAiAvatarOrb = dynamic(
  () => import('./ReactAiAvatarOrb').then((m) => m.ReactAiAvatarOrb),
  { ssr: false, loading: () => <AvatarLoadingFallback /> }
);

export type SecurityAgentVariant = 'video' | 'coder' | 'orb';

export interface AiAvatarSecurityAgentProps {
  state?: VideoAvatarState;
  variant?: SecurityAgentVariant;
  size?: number;
  className?: string;
  caption?: string;
}

export function AiAvatarSecurityAgent({
  state = 'idle',
  variant = 'coder',
  size = 220,
  className = '',
  caption,
}: AiAvatarSecurityAgentProps) {
  if (variant === 'video') {
    return (
      <DynamicRealisticVideoAvatar
        state={state}
        size={size}
        className={className}
        caption={caption}
      />
    );
  }

  if (variant === 'orb') {
    return (
      <DynamicReactAiAvatarOrb
        state={state}
        size={size}
        className={className}
        caption={caption}
      />
    );
  }

  return (
    <DynamicReactAiAvatarCoder
      state={state}
      size={size}
      className={className}
      caption={caption}
      poses={true}
    />
  );
}
