"use client";

import { SWITCH_PROFILES } from "@/lib/clicky/profiles";
import type { SwitchProfileId } from "@/lib/clicky/types";
import { WaveformPreview } from "./WaveformPreview";

const ORDER: SwitchProfileId[] = [
  "blue",
  "red",
  "brown",
  "black",
  "silver",
  "silent",
  "cream",
  "holyPanda",
  "custom",
];

export function ProfilePicker({
  selected,
  onSelect,
  onPreview,
}: {
  selected: SwitchProfileId;
  onSelect: (id: SwitchProfileId) => void;
  onPreview: (id: SwitchProfileId) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ORDER.map((id) => {
        const p = SWITCH_PROFILES[id];
        const active = selected === id;
        return (
          <div
            key={id}
            role="button"
            tabIndex={0}
            aria-pressed={active}
            aria-label={`${p.name}. Select switch profile.`}
            onClick={() => onSelect(id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(id);
              }
            }}
            className={[
              "group relative flex cursor-pointer flex-col gap-2 rounded-xl border p-3 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-cyan-500/60",
              active
                ? "border-cyan-500/60 bg-cyan-500/10 shadow-[0_0_0_1px_rgba(34,211,238,0.2)]"
                : "border-white/10 bg-slate-900/50 hover:border-white/20",
            ].join(" ")}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-100">{p.name}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{p.tagline}</p>
              </div>
              <span
                className={[
                  "shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase",
                  active ? "bg-cyan-500/20 text-cyan-200" : "bg-slate-800 text-slate-500",
                ].join(" ")}
              >
                {id}
              </span>
            </div>
            <WaveformPreview profileId={id} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreview(id);
                }}
                className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Preview
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
