import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FileDown,
  Map as MapIcon,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { MLRankedOption } from "./DemoModePanel";
import type { InvestigatePayload, SimMetrics } from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

interface Props {
  data: InvestigatePayload | null;
  busy: boolean;
  weather: string;
  onStartInvestigation: () => void;
  onApproveOption: (optionId: string) => void;
  onChallenge: (note: string) => void;
  onOpenOsm: () => void;
  onBackToCity: () => void;
}

const TEAM: Array<[RegExp, string, React.FC<{ className?: string }>, string, string]> = [
  [/supervisor|parent/i, "Coordinator", Compass, "from-sky-400/30 to-sky-600/10", "text-sky-700"],
  [/analyst/i, "Investigator", Search, "from-amber-400/30 to-amber-600/10", "text-amber-700"],
  [/equity/i, "Fairness", Scale, "from-violet-400/30 to-violet-600/10", "text-violet-700"],
  [/planner/i, "Designer", Wrench, "from-teal-400/30 to-teal-600/10", "text-teal-700"],
  [/critic/i, "Reviewer", ShieldAlert, "from-rose-400/30 to-rose-600/10", "text-rose-700"],
];

const who = (node: string, label: string) => {
  const hit = TEAM.find(([re]) => re.test(node));
  return hit
    ? { name: hit[1], Icon: hit[2], grad: hit[3], accent: hit[4] }
    : { name: label, Icon: Sparkles, grad: "from-slate-400/25 to-slate-600/10", accent: "text-slate-600" };
};

const ROWS: Array<[keyof SimMetrics, string]> = [
  ["cut_off_residents", "Cut off"],
  ["rerouted_residents", "Detours"],
  ["total_delay_min", "Delay (m)"],
  ["flooded_junctions", "Flooded"],
  ["peak_water_depth_m", "Depth (m)"],
];

const glass =
  "rounded-3xl border border-white/15 bg-white/[0.06] backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.45)]";

const Backdrop = () => (
  <>
    <div
      className="pointer-events-none absolute inset-0 bg-cover bg-center"
      style={{ backgroundImage: "radial-gradient(at 12% 8%,#ffd9cf,transparent 45%),radial-gradient(at 88% 12%,#ffe9a8,transparent 42%),radial-gradient(at 70% 90%,#c9efdc,transparent 48%),linear-gradient(#f3f6fb,#f3f6fb)" }}
    />
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent backdrop-blur-[2px]" />
  </>
);

export const InvestigationView: React.FC<Props> = ({
  data,
  busy,
  weather,
  onStartInvestigation,
  onApproveOption,
  onChallenge,
  onOpenOsm,
  onBackToCity,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [expandedOpt, setExpandedOpt] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [ranked, setRanked] = useState<MLRankedOption[]>([]);

  useEffect(() => {
    fetch(`${API}/ml/rank-redesigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weather: weather === "extreme_storm" ? "extreme_storm" : "monsoon" }),
    })
      .then((r) => r.json())
      .then((d) => setRanked(d.ranked_options || []))
      .catch(() => setRanked([]));
  }, [weather]);

  useEffect(() => {
    if (!data?.agent_trace?.length) return;
    const rejected = data.agent_trace.findIndex((t) => t.status === "INTERCEPTED");
    setSelectedIdx(rejected >= 0 ? rejected : 0);
  }, [data?.run_id, data?.agent_trace?.length]);

  if (!data) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden p-6 pt-[72px]">
        <Backdrop />
        <div className={`relative z-10 max-w-md ${glass} p-9 text-center`}>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2f4bd8]/40 to-[#2f4bd8]/10 ring-1 ring-[#2f4bd8]/40">
            <Sparkles className={`h-7 w-7 text-[#2a3fb8] ${busy ? "animate-pulse" : ""}`} />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            {busy ? "AI Team Investigating…" : "Investigation Studio"}
          </h2>
          <p className="mt-1.5 text-xs text-slate-600/80">
            Diagnose alerts, inspect team votes, approve a fix.
          </p>
          <div className="mt-6 flex items-center justify-center gap-2.5">
            <button
              disabled={busy}
              onClick={onStartInvestigation}
              className="rounded-full bg-gradient-to-r from-[#2f4bd8] to-[#5a72ea] px-6 py-2.5 text-xs font-extrabold text-[#fff] shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? "Running…" : "Start Investigation"}
            </button>
            <button
              onClick={onBackToCity}
              className="rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const trace = data.agent_trace || [];
  const activeStep = trace[Math.min(selectedIdx, Math.max(0, trace.length - 1))];
  const activeMeta = activeStep ? who(activeStep.node, activeStep.label) : null;
  const reports = data.citizen_reports || [];
  const proposals = data.proposals || [];
  const before = data.baseline_sim as unknown as { metrics?: SimMetrics } | undefined;

  const downloadReport = () => {
    const lines = [
      `# Planner report: run ${data.run_id}`,
      `Mode: ${data.fallback_used ? "offline rules" : data.llm_provider_used}`,
      "",
      "## Complaints",
      ...reports.map((r) => `- [${r.event_id}] ${r.resident_name}: ${r.message} (+${r.delay_min}m)`),
      "",
      "## Root causes",
      ...data.diagnosis.root_causes.map((c) => `- ${c}`),
      "",
      "## Fix options",
      ...proposals.map((p) => `- ${p.label} (${p.critic_status}) · 88mm=${p.metrics_88.peak_water_depth_m}m · Cost=${p.tradeoffs.capex_tier}`),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/markdown" }));
    a.download = `planner-report-${data.run_id}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="absolute inset-0 z-30 overflow-hidden text-slate-600">
      <Backdrop />
      <div className="relative z-10 h-full overflow-y-auto px-5 pb-12 pt-[78px]">
        <div className="mx-auto max-w-6xl space-y-6">
        {/* Clean Minimal Top Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold ${data.fallback_used ? "border border-amber-400/40 bg-amber-400/15 text-amber-700" : "border border-emerald-400/40 bg-emerald-400/15 text-emerald-700"} backdrop-blur-xl`}>
              {data.fallback_used ? "● Offline Rules" : `● Live · ${data.llm_provider_used}`}
            </span>
            <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-3.5 py-1.5 font-mono text-[10px] font-bold text-rose-700 backdrop-blur-xl">
              {reports.length} Alerts
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={onOpenOsm} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xl hover:bg-white/15">
              <MapIcon className="h-3.5 w-3.5 text-[#2a3fb8]" /> Map
            </button>
            <button onClick={downloadReport} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xl hover:bg-white/15">
              <FileDown className="h-3.5 w-3.5 text-teal-700" /> Report
            </button>
          </div>
        </div>

        {/* BENTO ROW 1: Compact Alerts + Short Causes */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className={`${glass} p-5 lg:col-span-7`}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-rose-700">Alerts</h2>
              <span className="font-mono text-[10px] text-white/45">{reports.length} SQLite</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {reports.map((r) => (
                <div key={r.report_id} className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" />
                      <span className="truncate">{r.resident_name}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] text-white/60">{r.issue_tag}</div>
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <div className="text-[10px] font-bold text-[#2a3fb8]">+{r.delay_min}m</div>
                    <div className="text-[8.5px] text-white/40">{r.event_id}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`${glass} p-5 lg:col-span-5`}>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#2a3fb8]">Root Causes</h2>
            <div className="space-y-2">
              {data.diagnosis.root_causes.slice(0, 3).map((c, i) => (
                <div key={i} className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-white/90">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f4bd8]" />
                  <span className="line-clamp-2">{c}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* BENTO ROW 2: PINTEREST-STYLE AI TEAM AVATARS */}
        <div className={`${glass} p-5`}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">AI Team</h2>
            <span className="font-mono text-[10px] text-white/45">Click an avatar to inspect</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {trace.map((t, i) => {
              const meta = who(t.node, t.label);
              const Icon = meta.Icon;
              const rejected = t.status === "INTERCEPTED";
              const active = i === selectedIdx;
              return (
                <button
                  key={`${t.node}_${i}`}
                  onClick={() => setSelectedIdx(i)}
                  className={`group flex flex-col items-center rounded-2xl border p-3.5 text-center transition ${
                    active
                      ? rejected
                        ? "border-rose-400/80 bg-rose-500/20 shadow-[0_0_24px_rgba(244,63,94,0.25)]"
                        : "border-teal-300/70 bg-teal-400/15 shadow-[0_0_24px_rgba(45,212,191,0.2)]"
                      : "border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]"
                  }`}
                >
                  <div className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${meta.grad} ring-1 ring-white/20 transition group-hover:scale-105`}>
                    <Icon className={`h-5 w-5 ${meta.accent}`} />
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#ffffff] ring-1 ring-white/20">
                      {rejected ? <AlertTriangle className="h-2.5 w-2.5 text-rose-700" /> : <CheckCircle2 className="h-2.5 w-2.5 text-emerald-700" />}
                    </span>
                  </div>
                  <div className="mt-2.5 text-xs font-bold text-white">{meta.name}</div>
                  <div className={`mt-0.5 font-mono text-[9px] font-semibold ${rejected ? "text-rose-700" : "text-emerald-700/80"}`}>
                    {rejected ? "Rejected" : "Done"}
                  </div>
                </button>
              );
            })}
          </div>

          {activeStep && activeMeta && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <activeMeta.Icon className={`h-4 w-4 ${activeMeta.accent}`} />
                  <span>{activeMeta.name}</span>
                  <span className="text-[10px] font-normal text-white/45">Step {selectedIdx + 1}</span>
                </div>
                <p className="mt-1 text-xs text-white/80">{activeStep.summary}</p>
              </div>
              {activeStep.cited_event_ids.length > 0 && (
                <div className="flex flex-wrap gap-1.5 font-mono text-[9px]">
                  {activeStep.cited_event_ids.slice(0, 4).map((id) => (
                    <span key={id} className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-emerald-700">
                      {id}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* BENTO ROW 3: CLEAN, LOW-TEXT FIX OPTIONS */}
        <div className="grid items-start gap-4 md:grid-cols-3">
          {proposals.map((p) => {
            const ml = ranked.find((r) => r.option_id === p.option_id);
            const pass = p.critic_status === "PASS";
            const openDetails = expandedOpt === p.option_id;
            const shortName = p.label.split("—")[0]?.trim() || p.option_id.toUpperCase();
            const shortSub = p.label.split("—")[1]?.trim() || "";
            return (
              <div
                key={p.option_id}
                className={`flex flex-col ${glass} p-5 transition ${
                  pass ? "ring-1 ring-emerald-400/50 bg-emerald-400/[0.08]" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-extrabold text-white">{shortName}</div>
                    <div className="line-clamp-1 text-[11px] text-white/55">{shortSub}</div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold ${pass ? "bg-emerald-400/20 text-emerald-700" : "bg-amber-400/20 text-amber-700"}`}>
                    {pass ? "PASS" : "FLAG"}
                  </span>
                </div>

                {/* Big Hero Metric */}
                <div className="my-4 flex items-baseline gap-3">
                  <div className="font-mono text-3xl font-extrabold tracking-tight text-white">
                    {p.metrics_88.peak_water_depth_m.toFixed(2)}<span className="text-sm font-semibold text-white/50">m</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-teal-700">
                    {p.metrics_88.incident_count} alerts
                  </div>
                </div>

                {/* Minimal Chips */}
                <div className="flex flex-wrap gap-1.5 font-mono text-[9.5px]">
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-white/85">{p.tradeoffs.capex_tier} Cost</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-white/85">-{p.tradeoffs.plaza_loss_pct}% Plaza</span>
                  {ml && <span className="rounded-full bg-teal-400/15 px-2.5 py-1 font-bold text-teal-700">{ml.ml_score}/100</span>}
                </div>

                <button
                  onClick={() => setExpandedOpt(openDetails ? null : p.option_id)}
                  className="mt-3 flex items-center gap-1 self-start font-mono text-[10px] text-white/50 hover:text-white"
                >
                  {openDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  {openDetails ? "Hide details" : "Details"}
                </button>

                {openDetails && (
                  <div className="mt-2 rounded-2xl bg-black/30 p-3 text-[11px] text-white/75">
                    <table className="w-full font-mono text-[10px]">
                      <tbody>
                        {ROWS.map(([k, l]) => (
                          <tr key={k} className="border-b border-white/5">
                            <td className="py-1 text-white/50">{l}</td>
                            <td className="py-1 text-right text-white">
                              {before?.metrics && weather === "monsoon" ? `${before.metrics[k]} → ` : ""}
                              <b>{p.metrics_88[k]}</b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-2 text-[10px] text-amber-700/80">{p.tradeoffs.residual_risk_note}</p>
                  </div>
                )}

                <button
                  disabled={busy}
                  onClick={() => onApproveOption(p.option_id)}
                  className="mt-5 w-full rounded-full bg-gradient-to-r from-[#2f4bd8] to-[#5a72ea] py-2.5 text-xs font-extrabold text-[#fff] shadow-lg transition hover:brightness-110 disabled:opacity-40"
                >
                  Approve &amp; Test →
                </button>
              </div>
            );
          })}
        </div>

        {/* Sleek Glass Constraint Bar */}
        <div className={`flex flex-wrap items-center gap-2 ${glass} p-2.5`}>
          <input
            id="challenge-note"
            name="challenge-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a constraint (e.g., Keep 100% plaza space)…"
            className="min-w-[220px] flex-1 bg-transparent px-3 py-1.5 text-xs text-white placeholder-white/40 outline-none"
          />
          <button
            disabled={busy || !note.trim()}
            onClick={() => { onChallenge(note); setNote(""); }}
            className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/25 disabled:opacity-40"
          >
            Re-Plan
          </button>
        </div>
        </div>
      </div>
    </div>
  );
};
