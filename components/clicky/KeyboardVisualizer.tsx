"use client";

import { Fragment } from "react";
import {
  F_ROW_SPACER_BEFORE_INDEX,
  KEYBOARD_ROWS,
  ROW_STAGGER_REM,
  keyCapClass,
  keyLabel,
} from "@/lib/clicky/keyboardLayout";

function KeyContent({ code, isHot }: { code: string; isHot: boolean }) {
  if (code === "Enter") {
    return (
      <span
        className={[
          "flex flex-col items-center justify-center gap-0.5 leading-none",
          isHot ? "text-white" : "text-cyan-400",
        ].join(" ")}
      >
        <span className="text-[8px] font-bold uppercase tracking-widest sm:text-[9px]">ENTER</span>
        <span className="text-[11px] font-light opacity-90" aria-hidden>
          ↵
        </span>
      </span>
    );
  }
  if (code === "Space") {
    return (
      <span className="text-[8px] font-semibold uppercase tracking-[0.35em] text-slate-400 sm:text-[9px]">SPACE</span>
    );
  }
  return <>{keyLabel(code)}</>;
}

export function KeyboardVisualizer({
  pulseCode,
  rgbEnabled,
  rgbIntensity,
  testActive,
  testCode,
}: {
  pulseCode: string | null;
  rgbEnabled: boolean;
  rgbIntensity: number;
  testActive: boolean;
  testCode: string | null;
}) {
  const active = pulseCode ?? (testActive && testCode ? testCode : null);

  const intensity = rgbEnabled ? Math.max(0.08, rgbIntensity) : 0;

  const neumorphic = [
    "border-slate-700/90 border-t-slate-500/50",
    "bg-gradient-to-b from-[#3d4452] to-[#262b36]",
    "text-slate-200",
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_-1px_2px_rgba(0,0,0,0.25),0_4px_6px_-1px_rgba(0,0,0,0.5)]",
  ].join(" ");

  return (
    <div className="relative mx-auto max-w-5xl">
      <div
        className="pointer-events-none absolute -left-16 -top-12 h-48 w-48 rounded-full bg-fuchsia-600/25 blur-[64px] sm:-left-24 sm:h-64 sm:w-64"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-12 -top-8 h-44 w-44 rounded-full bg-emerald-500/20 blur-[56px] sm:-right-20 sm:h-56 sm:w-56"
        aria-hidden
      />

      <div
        className={[
          "relative overflow-hidden rounded-2xl border border-slate-700/60",
          "bg-gradient-to-b from-[#10141c] via-[#0a0c10] to-[#06080a]",
          "shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_25px_50px_-12px_rgba(0,0,0,0.75),0_0_40px_-8px_rgba(99,102,241,0.12)]",
        ].join(" ")}
      >
        {/* Running RGB light bar only — keys stay steel / gray */}
        <div
          className={[
            "relative h-2 w-full overflow-hidden rounded-t-2xl",
            rgbEnabled ? "" : "bg-slate-800/90",
          ].join(" ")}
          aria-hidden
        >
          {rgbEnabled && (
            <>
              <div
                className="running-rgb-bar absolute inset-0"
                style={{
                  opacity: 0.55 + intensity * 0.45,
                  boxShadow: `0 0 ${10 + intensity * 28}px rgba(236, 72, 153, ${0.2 + intensity * 0.35}), 0 0 ${6 + intensity * 14}px rgba(52, 211, 153, ${0.12 + intensity * 0.22})`,
                }}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/20" />
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.04] px-3 py-2 sm:px-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500 sm:text-[10px] sm:tracking-[0.28em]">
            Live layout
          </p>
          {rgbEnabled ? (
            <span className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[8px] font-medium uppercase tracking-wider text-cyan-300/90 sm:text-[9px]">
              RGB bar
            </span>
          ) : (
            <span className="rounded-md border border-white/10 bg-slate-900/60 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider text-slate-500 sm:text-[9px]">
              Off
            </span>
          )}
        </div>

        <div className="relative px-2 pb-2 pt-3 sm:px-4 sm:pb-3 sm:pt-4">
          <div className="-mx-1 overflow-x-auto px-1 pb-1 [-webkit-overflow-scrolling:touch]">
            <div className="flex min-w-min flex-col gap-1.5 sm:gap-[5px]">
              {KEYBOARD_ROWS.map((row, ri) => (
                <div
                  key={ri}
                  className="flex flex-nowrap justify-center gap-1 sm:gap-[3px]"
                  style={{ paddingLeft: `${ROW_STAGGER_REM[ri] ?? 0}rem` }}
                >
                  {row.map((code, ki) => {
                    const isHot = active === code;

                    return (
                      <Fragment key={`${ri}-${code}-${ki}`}>
                        {ri === 0 && F_ROW_SPACER_BEFORE_INDEX.has(ki) && (
                          <div className="w-2 shrink-0 select-none" aria-hidden />
                        )}
                        <kbd
                          className={[
                            keyCapClass(code, ri),
                            neumorphic,
                            isHot
                              ? "z-10 scale-[1.03] border-cyan-400/80 !bg-gradient-to-b from-cyan-500/30 to-cyan-950/50 !text-white shadow-[0_0_20px_rgba(34,211,238,0.45)]"
                              : "",
                            code === "Space" && !isHot ? "text-slate-400" : "",
                          ].join(" ")}
                        >
                          <KeyContent code={code} isHot={isHot} />
                        </kbd>
                      </Fragment>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-500 sm:text-xs">
            Press any key to test your switches
          </p>
        </div>
      </div>
    </div>
  );
}
