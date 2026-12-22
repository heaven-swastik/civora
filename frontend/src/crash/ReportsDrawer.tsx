import React, { useEffect, useState } from "react";
import {
  Camera,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  X,
} from "lucide-react";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

interface SnapshotItem {
  id: number;
  slot: "BEFORE" | "AFTER";
  label: string;
  design_id: string;
  weather: string;
  metrics: Record<string, any>;
  image_data_url: string;
  created_at: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  lifeCount: number;
  onCaptureSlot: (slot: "BEFORE" | "AFTER") => Promise<void>;
  refreshNonce?: number;
}

export const ReportsDrawer: React.FC<Props> = ({
  open,
  onClose,
  lifeCount,
  onCaptureSlot,
  refreshNonce = 0,
}) => {
  const [snaps, setSnaps] = useState<SnapshotItem[]>([]);
  const [busySlot, setBusySlot] = useState<"BEFORE" | "AFTER" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadSnapshots() {
    try {
      const r = await fetch(`${API}/reports/snapshots`);
      const d = await r.json();
      setSnaps(d.snapshots || []);
    } catch {
      /* ignore transient */
    }
  }

  useEffect(() => {
    if (open) loadSnapshots();
  }, [open, refreshNonce]);

  async function capture(slot: "BEFORE" | "AFTER") {
    setBusySlot(slot);
    setMsg(null);
    try {
      await onCaptureSlot(slot);
      await loadSnapshots();
      setMsg(`Captured ${slot} real 3D WebGL screenshot into SQLite.`);
    } catch (e: any) {
      setMsg(`Capture error: ${e.message}`);
    } finally {
      setBusySlot(null);
    }
  }

  if (!open) return null;

  const beforeSnap = snaps.find((s) => s.slot === "BEFORE");
  const afterSnap = snaps.find((s) => s.slot === "AFTER");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md">
      <div className="flex max-h-[88vh] w-[960px] max-w-[96vw] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#ffffff]/90 shadow-[0_32px_120px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#2f4bd8]">
              FORENSIC EVIDENCE & DOWNLOADABLE REPORTS
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#1b2559]">
              Side-by-Side 3D Proof & Resident Event Logs
            </h2>
            <p className="text-[11.5px] text-[#1b2559]/65">
              Real WebGL screenshots saved in SQLite alongside {lifeCount} LLM resident diary records & audited municipal approvals.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-[#1b2559]/75 hover:bg-white/10 hover:text-white"
            aria-label="Close Reports"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Capture Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <div className="font-mono text-[10px] text-[#1b2559]/75">
              BEFORE & AFTER auto-capture during the workflow, or snap the live 3D angle manually anytime:
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={busySlot !== null}
                onClick={() => capture("BEFORE")}
                className="flex items-center gap-1.5 rounded-lg border border-[#e8503a]/60 bg-[#e8503a]/20 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#b8321f] hover:bg-[#e8503a]/30 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" /> {busySlot === "BEFORE" ? "SNAPPING..." : "CAPTURE BEFORE"}
              </button>
              <button
                disabled={busySlot !== null}
                onClick={() => capture("AFTER")}
                className="flex items-center gap-1.5 rounded-lg border border-[#1f9e7a]/60 bg-[#1f9e7a]/20 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#12795d] hover:bg-[#1f9e7a]/30 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" /> {busySlot === "AFTER" ? "SNAPPING..." : "CAPTURE AFTER"}
              </button>
              <button
                onClick={loadSnapshots}
                className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-[#1b2559]/70 hover:text-white"
                aria-label="Refresh Snapshots"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {msg && (
            <div className="rounded-lg border border-[#1f9e7a]/50 bg-[#1f9e7a]/15 px-3 py-1.5 font-mono text-[10px] text-[#12795d]">
              {msg}
            </div>
          )}

          {/* Side-by-Side 3D Screenshots */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* BEFORE CARD */}
            <div className="overflow-hidden rounded-xl border border-[#e8503a]/45 bg-[#ffffff]/90">
              <div className="flex items-center justify-between bg-[#e8503a]/20 px-3.5 py-2 font-mono text-[10px] font-bold text-[#b8321f]">
                <span>BEFORE · PROBLEM STATE (DESIGN A)</span>
                {beforeSnap && <span className="text-[8.5px] text-[#1b2559]/70">{beforeSnap.weather}</span>}
              </div>
              {beforeSnap ? (
                <>
                  <img src={beforeSnap.image_data_url} alt="Before municipal resolution 3D capture" className="aspect-video w-full object-cover" />
                  <div className="flex items-center justify-between px-3.5 py-2 font-mono text-[9px] text-[#1b2559]/75">
                    <span>{beforeSnap.label}</span>
                    {beforeSnap.metrics?.peak_water_depth_m !== undefined && (
                      <span className="text-[#b8321f]">Peak {Number(beforeSnap.metrics.peak_water_depth_m).toFixed(2)}m · {beforeSnap.metrics.incident_count ?? 0} inc</span>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center p-6 text-center font-mono text-[10px] text-[#1b2559]/45">
                  <Camera className="mb-2 h-7 w-7 opacity-40" />
                  No BEFORE screenshot yet. Click “Capture Before” or press “Run AI Council”.
                </div>
              )}
            </div>

            {/* AFTER CARD */}
            <div className="overflow-hidden rounded-xl border border-[#1f9e7a]/45 bg-[#ffffff]/90">
              <div className="flex items-center justify-between bg-[#1f9e7a]/20 px-3.5 py-2 font-mono text-[10px] font-bold text-[#12795d]">
                <span>AFTER · PARENT AI RESOLVED</span>
                {afterSnap && <span className="text-[8.5px] text-[#1b2559]/70">{afterSnap.weather}</span>}
              </div>
              {afterSnap ? (
                <>
                  <img src={afterSnap.image_data_url} alt="After municipal resolution 3D capture" className="aspect-video w-full object-cover" />
                  <div className="flex items-center justify-between px-3.5 py-2 font-mono text-[9px] text-[#1b2559]/75">
                    <span>{afterSnap.label}</span>
                    {afterSnap.metrics?.peak_water_depth_m !== undefined && (
                      <span className="text-[#12795d]">Peak {Number(afterSnap.metrics.peak_water_depth_m).toFixed(2)}m · {afterSnap.metrics.incident_count ?? 0} inc</span>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center p-6 text-center font-mono text-[10px] text-[#1b2559]/45">
                  <Camera className="mb-2 h-7 w-7 opacity-40" />
                  No AFTER screenshot yet. Approve a Work Order or click “Capture After”.
                </div>
              )}
            </div>
          </div>

          {/* Downloadable Export Bundle */}
          <div>
            <div className="mb-2.5 font-mono text-[10px] font-bold tracking-wider text-[#2f4bd8]">
              DOWNLOADABLE AUDIT & INCIDENT REPORTS
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <a
                href={`${API}/reports/export/html`}
                download="living_city_forensic_report.html"
                className="group flex items-start gap-3 rounded-xl border border-[#2f4bd8]/50 bg-[#2f4bd8]/10 p-3.5 transition hover:bg-[#2f4bd8]/20"
              >
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#2a3fb8]" />
                <div>
                  <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#1b2559]">
                    Forensic Report (.HTML) <Download className="h-3 w-3 opacity-70" />
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#1b2559]/65">
                    Printable PDF-ready report embedding side-by-side 3D screenshots, LLM diary & RAG memory.
                  </div>
                </div>
              </a>

              <a
                href={`${API}/reports/export/csv`}
                download="living_city_events_log.csv"
                className="group flex items-start gap-3 rounded-xl border border-[#1f9e7a]/50 bg-[#1f9e7a]/10 p-3.5 transition hover:bg-[#1f9e7a]/20"
              >
                <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#12795d]" />
                <div>
                  <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#1b2559]">
                    Events Log (.CSV) <Download className="h-3 w-3 opacity-70" />
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#1b2559]/65">
                    Full spreadsheet of resident life logs, LLM actions, depth, delays & reported tickets.
                  </div>
                </div>
              </a>

              <a
                href={`${API}/reports/export/json`}
                download="living_city_forensic_bundle.json"
                className="group flex items-start gap-3 rounded-xl border border-white/15 bg-white/5 p-3.5 transition hover:bg-white/10"
              >
                <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-[#5d6896]" />
                <div>
                  <div className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#1b2559]">
                    Audit Bundle (.JSON) <Download className="h-3 w-3 opacity-70" />
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#1b2559]/65">
                    Complete structured JSON with life logs, planner memory, approvals audit & provenance.
                  </div>
                </div>
              </a>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 px-4 py-2.5 text-[10px] text-[#1b2559]/65">
            <b className="text-[#2a3fb8]">Honesty & Provenance:</b> Drainage depth uses conserved conceptual mass-balance (ΔV residual = 0.0 m³), not calibrated 2D SWMM hydraulics. Relative CapEx tiers are shown instead of fabricated Rupee quotes.
          </div>
        </div>
      </div>
    </div>
  );
};
