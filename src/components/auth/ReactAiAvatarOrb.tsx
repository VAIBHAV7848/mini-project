'use client';

import React, { useEffect, useRef } from 'react';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'working';

export interface ReactAiAvatarOrbProps {
  state?: OrbState;
  size?: number;
  className?: string;
  caption?: string;
}

export function ReactAiAvatarOrb({
  state = 'idle',
  size = 200,
  className = '',
  caption,
}: ReactAiAvatarOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let angle = 0;
    let lastDraw = 0;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      if (document.hidden || (now - lastDraw < 33 && !prefersReducedMotion)) return;
      lastDraw = now;
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.38;

      // Outer Glow
      const styles = getComputedStyle(document.documentElement);
      const brandBase = styles.getPropertyValue('--brand-base').trim() || '#4f46e5';
      const brandLight = styles.getPropertyValue('--brand-light').trim() || '#818cf8';
      const hexToRgba = (hex: string, alpha: number) => {
        const clean = hex.replace('#', '');
        const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
        const parsed = Number.parseInt(full, 16);
        if (Number.isNaN(parsed) || full.length !== 6) {
          return `rgba(79, 70, 229, ${alpha})`;
        }
        return `rgba(${(parsed >> 16) & 255}, ${(parsed >> 8) & 255}, ${parsed & 255}, ${alpha})`;
      };

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius * 1.3);
      if (state === 'speaking') {
        glow.addColorStop(0, 'rgba(74, 222, 128, 0.4)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        glow.addColorStop(0, hexToRgba(brandBase, 0.45));
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Main Core Sphere
      const sphere = ctx.createRadialGradient(
        cx - radius * 0.3,
        cy - radius * 0.3,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      if (state === 'speaking') {
        sphere.addColorStop(0, '#86efac');
        sphere.addColorStop(0.5, '#22c55e');
        sphere.addColorStop(1, '#052e16');
      } else {
        sphere.addColorStop(0, brandLight);
        sphere.addColorStop(0.5, brandBase);
        sphere.addColorStop(1, '#0b101b');
      }

      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Energy Ring Rotation
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      ctx.strokeStyle = state === 'speaking' ? 'rgba(134, 239, 172, 0.8)' : hexToRgba(brandLight, 0.8);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.08, 0, Math.PI * 1.5);
      ctx.stroke();

      ctx.restore();

      // Speed depends on state
      const speed = prefersReducedMotion
        ? 0
        : state === 'thinking'
        ? 0.12
        : state === 'working'
        ? 0.08
        : state === 'listening'
        ? 0.05
        : 0.02;
      angle += speed;
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [state, size]);

  return (
    <div className={`flex flex-col items-center justify-center ${className}`}>
      <div className="relative p-2 rounded-2xl bg-[#0e1117] border border-[#242934] shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
        <canvas ref={canvasRef} width={size} height={size} className="block" />
      </div>

      {caption && (
        <div className="mt-3 px-3 py-1 rounded-full bg-[#12151b] border border-[#242934] text-[11px] font-mono text-brand-light flex items-center gap-1.5 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-brand-base animate-pulse" />
          <span>{caption}</span>
        </div>
      )}
    </div>
  );
}
