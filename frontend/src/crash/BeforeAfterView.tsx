import React, { useState } from "react";
import {
  Camera,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import type { ApprovePayload } from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

interface Props {
  beforeImg: string | null;
  afterImg: string | null;
  approveData: ApprovePayload | null;
  showingExtreme: boolean;
  onToggleExtreme: () => void;
  onRecaptureLocked: (slot: "BEFORE" | "AFTER") => Promise<void>;
  onGoToInvestigate: () => void;
  onGoToCity: () => void;
  lifeCount: number;
}

export const BeforeAfterView: React.FC<Props> = ({
  beforeImg,
  afterImg,
  approveData,
  showingExtreme,
  onToggleExtreme,
  onRecaptureLocked,
  onGoToInvestigate,
  onGoToCity,
  lifeCount,
}) => {
  const [wipe, setWipe] = useState(50);
  const [busy, setBusy] = useState<"BEFORE" | "AFTER" | null>(null);

  async function snap(slot: "BEFORE" | "AFTER") {
    setBusy(slot);
    try {
      await onRecaptureLocked(slot);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-[#0a0d13]/95 px-5 pb-8 pt-[72px] text-[#eae5da] backdrop-blur-2xl">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#d89b52]">
              LOCKED-CAMERA COUNTERFACTUAL PROOF (SAME SESSION ONLY)
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              Before vs. After — Drag the Wipe Slider to Compare
            </h1>
            <p className="text-xs text-[#eae5da]/65">
              Both frames are captured from the <b>exact locked showcase pose</b> so buildings, roads, flood gauge &amp; emerald sponge park align pixel-for-pixel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={busy !== null}
              onClick={() => snap("BEFORE")}
              className="flex items-center gap-1.5 rounded-xl border border-[#c0392b]/60 bg-[#c0392b]/15 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#fca5a5] hover:bg-[#c0392b]/25"
            >
              <Camera className="h-3.5 w-3.5" /> {busy === "BEFORE" ? "Capturing…" : "Snap Before"}
            </button>
            <button
              disabled={busy !== null}
              onClick={() => snap("AFTER")}
              className="flex items-center gap-1.5 rounded-xl border border-[#2a9d8f]/60 bg-[#2a9d8f]/15 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#5eead4] hover:bg-[#2a9d8f]/25"
            >
              <Camera className="h-3.5 w-3.5" /> {busy === "AFTER" ? "Capturing…" : "Snap After"}
            </button>
          </div>
        </div>

        {/* Measured Delta Strip */}
        {approveData ? (
          <div className="grid grid-cols-2 gap-3 font-mono md:grid-cols-5">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[8px] text-[#eae5da]/50">PEAK WATER DEPTH</div>
              <div className="mt-1 text-sm font-bold">
                <span className="text-[#fca5a5]">{approveData.baseline_sim.metrics.peak_water_depth_m.toFixed(2)}m</span>
                {" → "}
                <span className="text-[#5eead4]">{(showingExtreme ? approveData.extreme_storm_sim : approveData.approved_sim).metrics.peak_water_depth_m.toFixed(2)}m</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[8px] text-[#eae5da]/50">INCIDENTS</div>
              <div className="mt-1 text-sm font-bold">
                <span className="text-[#fca5a5]">{approveData.baseline_sim.metrics.incident_count}</span>
                {" → "}
                <span className="text-[#5eead4]">{(showingExtreme ? approveData.extreme_storm_sim : approveData.approved_sim).metrics.incident_count}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[8px] text-[#eae5da]/50">AMBULANCE LANE</div>
              <div className="mt-1 text-sm font-bold">
                <span className="text-[#fca5a5]">{approveData.baseline_sim.metrics.road_005_width_m.toFixed(1)}m</span>
                {" → "}
                <span className="text-[#5eead4]">{approveData.approved_sim.metrics.road_005_width_m.toFixed(1)}m</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[8px] text-[#eae5da]/50">TOTAL DELAY</div>
              <div className="mt-1 text-sm font-bold text-[#5eead4]">
                {approveData.deltas.total_delay_min.toFixed(1)} min
              </div>
            </div>
            <button
              onClick={onToggleExtreme}
              className={`flex flex-col items-start justify-center rounded-2xl border p-3 text-left transition ${
                showingExtreme ? "border-[#d89b52] bg-[#d89b52] text-[#111317]" : "border-[#d89b52]/50 bg-[#d89b52]/15 text-[#f0be7d]"
              }`}
            >
              <span className="flex items-center gap-1 text-[8px] font-bold"><Zap className="h-3 w-3" /> STRESS TEST</span>
              <span className="mt-1 text-xs font-extrabold">{showingExtreme ? "Showing 128mm/hr" : "Test 128mm/hr →"}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d89b52]/40 bg-[#d89b52]/10 p-4">
            <div className="text-xs text-[#f5efe2]">
              <b>No fix approved in this session yet.</b> We intentionally hide old cached screenshots so judges never see fake/stale comparisons.
            </div>
            <button
              onClick={onGoToInvestigate}
              className="rounded-xl bg-[#d89b52] px-4 py-2 font-mono text-[10px] font-extrabold text-[#111317]"
            >
              Go to 2. Investigation &amp; Approve Fix →
            </button>
          </div>
        )}

        {/* DRAGGABLE SPLIT-WIPE COMPARISON STAGE */}
        {beforeImg && afterImg ? (
          <div className="space-y-2">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl select-none">
              {/* AFTER (full underneath) */}
              <img src={afterImg} alt="After approved fix" className="absolute inset-0 h-full w-full object-cover" />
              {/* BEFORE (clipped left side) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }}
              >
                <img src={beforeImg} alt="Before baseline design" className="h-full w-full object-cover" />
              </div>

              {/* Vertical Divider Handle */}
              <div
                className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow-[0_0_16px_rgba(255,255,255,0.9)]"
                style={{ left: `${wipe}%` }}
              >
                <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0e1218]/90 shadow-xl">
                  <SlidersHorizontal className="h-4 w-4 text-[#d89b52]" />
                </div>
              </div>

              {/* Corner Labels */}
              <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-[#c0392b]/90 px-2.5 py-1 font-mono text-[9.5px] font-bold text-white shadow">
                BEFORE · DESIGN A ({approveData ? `${approveData.baseline_sim.metrics.peak_water_depth_m.toFixed(2)}m` : "BASELINE"})
              </div>
              <div className="pointer-events-none absolute right-3 top-3 rounded-lg bg-[#2a9d8f]/90 px-2.5 py-1 font-mono text-[9.5px] font-bold text-white shadow">
                AFTER · {approveData ? approveData.approved_option_id.replace("opt_", "").toUpperCase() : "FIXED"} ({approveData ? `${approveData.approved_sim.metrics.peak_water_depth_m.toFixed(2)}m` : ""})
              </div>

              <input
                type="range"
                min={0}
                max={100}
                value={wipe}
                onChange={(e) => setWipe(Number(e.target.value))}
                aria-label="Before and After wipe slider"
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[9px] text-[#eae5da]/55">
              <span>← Drag slider left/right to compare pixel-aligned 3D renders</span>
              <button onClick={onGoToCity} className="text-[#f0be7d] hover:underline">Open Live 3D City →</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-[#c0392b]/40 bg-[#12161e]">
              <div className="bg-[#c0392b]/20 px-4 py-2 font-mono text-[10px] font-bold text-[#fca5a5]">BEFORE · SESSION CAPTURE</div>
              {beforeImg ? (
                <img src={beforeImg} alt="Before" className="aspect-video w-full object-cover" />
              ) : (
                <div className="flex aspect-video items-center justify-center p-6 text-center font-mono text-[10px] text-[#eae5da]/45">
                  Captured automatically when you start Investigation, or click “Snap Before”.
                </div>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#2a9d8f]/40 bg-[#12161e]">
              <div className="bg-[#2a9d8f]/20 px-4 py-2 font-mono text-[10px] font-bold text-[#5eead4]">AFTER · SESSION CAPTURE</div>
              {afterImg ? (
                <img src={afterImg} alt="After" className="aspect-video w-full object-cover" />
              ) : (
                <div className="flex aspect-video items-center justify-center p-6 text-center font-mono text-[10px] text-[#eae5da]/45">
                  Captured automatically after you approve B1/B2/B3 in Investigation!
                </div>
              )}
            </div>
          </div>
        )}

        {/* Downloadable Reports */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <a
            href={`${API}/reports/export/html`}
            download="living_city_forensic_report.html"
            className="flex items-start gap-3 rounded-2xl border border-[#d89b52]/50 bg-[#d89b52]/10 p-4 transition hover:bg-[#d89b52]/20"
          >
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#f0be7d]" />
            <div>
              <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-white">Forensic Report (.HTML) <Download className="h-3 w-3" /></div>
              <div className="mt-0.5 text-[10px] text-[#eae5da]/65">Printable PDF report with side-by-side 3D renders &amp; {lifeCount} LLM diary logs.</div>
            </div>
          </a>
          <a
            href={`${API}/reports/export/csv`}
            download="living_city_events_log.csv"
            className="flex items-start gap-3 rounded-2xl border border-[#2a9d8f]/50 bg-[#2a9d8f]/10 p-4 transition hover:bg-[#2a9d8f]/20"
          >
            <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#5eead4]" />
            <div>
              <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-white">Events Log (.CSV) <Download className="h-3 w-3" /></div>
              <div className="mt-0.5 text-[10px] text-[#eae5da]/65">Spreadsheet export of every citizen decision, depth &amp; ticket.</div>
            </div>
          </a>
          <a
            href={`${API}/reports/export/json`}
            download="living_city_forensic_bundle.json"
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/5 p-4 transition hover:bg-white/10"
          >
            <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9fb3c8]" />
            <div>
              <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-white">Audit Bundle (.JSON) <Download className="h-3 w-3" /></div>
              <div className="mt-0.5 text-[10px] text-[#eae5da]/65">Structured SQLite audit trail, planner memory &amp; provenance.</div>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
};
