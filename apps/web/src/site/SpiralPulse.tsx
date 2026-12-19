"use client";

import { useEffect, useRef } from "react";

const ARMS = 8;
const DOTS = 15;
const TURN = Math.PI * 2;

/**
 * The hero's backdrop: arms of dots turning slowly around a centre while a pulse runs outward
 * along them. Decorative only: it sits behind the text, takes no pointer events and is hidden
 * from assistive technology. It draws a single still frame for people who ask for reduced
 * motion, and stops while the hero is off screen or the tab is hidden.
 */
export function SpiralPulse({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = (seconds: number) => {
      ctx.clearRect(0, 0, width, height);
      // Behind the headline: centred on narrow screens, over the text column on wide ones.
      const cx = width >= 1024 ? width * 0.27 : width / 2;
      const cy = Math.min(height / 2, 330);
      const reach = Math.min(width * 0.5, cy) * 0.95;
      const spin = seconds * 0.12;
      for (let arm = 0; arm < ARMS; arm++) {
        const start = (arm / ARMS) * TURN;
        for (let i = 0; i < DOTS; i++) {
          const along = (i + 1) / DOTS;
          const radius = reach * Math.pow(along, 0.9);
          const angle = start + spin + along * 2.6;
          // The pulse: a wave that travels from the centre to the rim.
          const wave = 0.5 + 0.5 * Math.sin(seconds * 1.3 - along * 6.5 + arm * 0.35);
          const size = 0.6 + reach * 0.012 * wave * (0.45 + Math.sin(along * Math.PI));
          ctx.globalAlpha = (0.1 + 0.9 * wave) * (1 - along * 0.55);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, size, 0, TURN);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let visible = true;
    const tick = (ms: number) => {
      draw(ms / 1000);
      frame = visible && !document.hidden ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (!still && frame === 0 && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const paint = () => {
      resize();
      ctx.fillStyle = getComputedStyle(canvas).color;
      if (still || frame === 0) draw(4);
    };

    paint();
    start();
    const sizes = new ResizeObserver(paint);
    sizes.observe(canvas);
    const seen = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      start();
    });
    seen.observe(canvas);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", start);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
