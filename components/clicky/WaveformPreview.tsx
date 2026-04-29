"use client";

import { useEffect, useRef } from "react";
import { renderLayerBuffer } from "@/lib/clicky/audioEngine";
import { SWITCH_PROFILES } from "@/lib/clicky/profiles";
import type { SwitchProfileId } from "@/lib/clicky/types";

export function WaveformPreview({
  profileId,
}: {
  profileId: SwitchProfileId;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    const profile = SWITCH_PROFILES[profileId];
    const buf = renderLayerBuffer(ac, profile.id, "wave-demo", profile.press);
    const data = buf.getChannelData(0);
    ac.close();

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(15,23,42,0.8)";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(34,211,238,0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const mid = h / 2;
    const step = w / data.length;
    for (let i = 0; i < data.length; i++) {
      const x = i * step;
      const y = mid - data[i] * mid * 6;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(148,163,184,0.25)";
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w, mid);
    ctx.stroke();
  }, [profileId]);

  return (
    <canvas
      ref={canvasRef}
      width={220}
      height={56}
      className="w-full max-w-[220px] rounded-lg border border-white/10 bg-slate-950/80"
      aria-hidden
    />
  );
}
