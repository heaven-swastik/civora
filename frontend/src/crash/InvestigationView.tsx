import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Map as MapIcon,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { MLMetrics, MLRankedOption } from "./DemoModePanel";
import type { InvestigatePayload, ProposalOption } from "./types";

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
  const [selectedStep, setSelectedStep] = useState(0);
  const [pickedOption, setPickedOption] = useState("opt_b2_balanced");
  const [challengeText, setChallengeText] = useState("");
  const [showRawJson, setShowRawJson] = useState(false);

  const [mlMetrics, setMlMetrics] = useState<MLMetrics | null>(null);
  const [ranked, setRanked] = useState<MLRankedOption[]>([]);
  const [mlBusy, setMlBusy] = useState(false);

  async function loadMl() {
    try {
      const r = await fetch(`${API}/ml/rank-redesigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weather: weather === "extreme_storm" ? "extreme_storm" : "monsoon" }),
      });
      const d = await r.json();
      setMlMetrics(d.metrics || null);
      setRanked(d.ranked_options || []);
    } catch {
      /* ignore transient */
    }
  }

  async function retrainMl() {
    setMlBusy(true);
    try {
      const r = await fetch(`${API}/ml/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ n_samples: 180, seed: 42 }),
      });
      const d = await r.json();
      setMlMetrics(d.metrics || null);
      setRanked(d.preview_ranking?.ranked_options || []);
    } finally {
      setMlBusy(false);
    }
  }

  useEffect(() => {
    loadMl();
  }, [weather]);

  useEffect(() => {
    if (data?.agent_trace?.length) {
      const interceptIdx = data.agent_trace.findIndex((s) => s.status === "INTERCEPTED");
      setSelectedStep(interceptIdx >= 0 ? interceptIdx : 0);
    }
  }, [data?.thread_id]);

  if (!data) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0a0d13]/95 pt-16 backdrop-blur-2xl">
        <div className="max-w-lg rounded-3xl border border-white/15 bg-[#10151e] p-8 text-center shadow-2xl">
          <Sparkles className={`mx-auto mb-3 h-10 w-10 text-[#d89b52] ${busy ? "animate-pulse" : ""}`} />
          <h2 className="text-xl font-bold text-white">
            {busy ? "Running Parent AI Investigation…" : "Full-Screen Investigation Studio"}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#eae5da]/70">
            Persists real SQLite <code>EVT_####</code> rows from the current storm, executes the 6-node cyclic LangGraph Council, runs the dual-storm Critic rejection loop, and scores options with our trained <b>RandomForest ML Surrogate</b>.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              disabled={busy}
              onClick={onStartInvestigation}
              className="rounded-xl bg-[#d89b52] px-5 py-2.5 font-mono text-[11px] font-extrabold text-[#111317] shadow-lg hover:bg-[#e5ae68] disabled:opacity-50"
            >
              {busy ? "INVESTIGATING…" : "START REAL INVESTIGATION →"}
            </button>
            <button
              onClick={onBackToCity}
              className="rounded-xl border border-white/20 px-4 py-2.5 font-mono text-[10.5px] font-bold text-white hover:bg-white/10"
            >
              Back to 3D City
            </button>
          </div>
        </div>
      </div>
    );
  }

  const trace = data.agent_trace || [];
  const step = trace[Math.min(selectedStep, Math.max(0, trace.length - 1))];
  const proposals: ProposalOption[] = data.proposals || [];
  const reports = data.citizen_reports || [];
  const rankMap = Object.fromEntries(ranked.map((r) => [r.option_id, r]));

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-[#0a0d13]/95 pt-[66px] text-[#eae5da] backdrop-blur-2xl">
      {/* HEADER STRIP — Summary + Badges + Horizontal LangGraph Pipeline */}
      <div className="border-b border-white/10 bg-[#0d121a] px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[10.5px] font-extrabold tracking-[0.18em] text-[#d89b52]">
              INVESTIGATION STUDIO · {data.run_id}
            </span>
            <span className={`rounded-full border px-2 py-0.5 font-mono text-[8.5px] font-bold ${data.fallback_used ? "border-[#d89b52]/50 bg-[#d89b52]/15 text-[#f0be7d]" : "border-[#2a9d8f]/60 bg-[#2a9d8f]/20 text-[#5eead4]"}`}>
              {data.fallback_used ? "OFFLINE · DETERMINISTIC" : `LIVE · ${data.llm_provider_used}`}
            </span>
            <span className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[8.5px] text-[#eae5da]/80">
              <Database className="h-3 w-3 text-[#d89b52]" /> RAG: {data.retrieved_lessons.length} SQLite lessons
            </span>
            <span className="rounded-full border border-[#c0392b]/50 bg-[#c0392b]/15 px-2 py-0.5 font-mono text-[8.5px] font-bold text-[#fca5a5]">
              {reports.length} Verified SOS · R{data.revision_rounds}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenOsm}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[9.5px] font-bold text-[#eae5da] hover:border-[#d89b52]"
            >
              <MapIcon className="h-3.5 w-3.5 text-[#d89b52]" /> Behala Ward 130 OSM Context
            </button>
            <button
              onClick={() => setShowRawJson((v) => !v)}
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[9.5px] font-bold text-[#9fb3c8] hover:border-[#5eead4]"
            >
              {showRawJson ? "Hide Raw Proof" : "Raw SQLite JSON"}
            </button>
          </div>
        </div>

        {/* Interactive Horizontal Node Pipeline */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
          {trace.map((t, i) => {
            const isIntercept = t.status === "INTERCEPTED";
            const active = i === selectedStep;
            return (
              <React.Fragment key={`${t.node}_${i}`}>
                <button
                  onClick={() => setSelectedStep(i)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-[9px] font-bold transition ${
                    isIntercept
                      ? active
                        ? "border-[#ef4444] bg-[#c0392b]/35 text-white shadow-lg"
                        : "border-[#c0392b]/60 bg-[#c0392b]/15 text-[#fca5a5]"
                      : active
                      ? "border-[#5eead4] bg-[#2a9d8f]/25 text-white shadow-lg"
                      : "border-white/10 bg-white/5 text-[#eae5da]/75 hover:border-white/25"
                  }`}
                >
                  {isIntercept ? <AlertTriangle className="h-3 w-3 text-[#f87171]" /> : <CheckCircle2 className="h-3 w-3 text-[#2a9d8f]" />}
                  <span>{t.label}</span>
                </button>
                {i < trace.length - 1 && <ArrowRight className="h-3 w-3 shrink-0 text-white/25" />}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* 3-COLUMN FULL-SCREEN WORKSPACE */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
        {/* LEFT COLUMN (3 cols): Incoming SQLite SOS Evidence */}
        <section className="flex flex-col space-y-2.5 lg:col-span-3">
          <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold tracking-wider text-[#fca5a5]">
            <Radio className="h-3.5 w-3.5" /> 1. SQLite SOS Evidence ({reports.length})
          </div>
          <div className="space-y-2">
            {reports.map((rpt) => (
              <div key={rpt.report_id} className="rounded-xl border border-[#c0392b]/40 bg-[#c0392b]/10 p-3">
                <div className="flex items-start justify-between gap-2 font-mono text-[9px]">
                  <span className="font-bold text-white">{rpt.resident_name} ({rpt.age})</span>
                  <span className="shrink-0 rounded border border-[#2a9d8f]/50 bg-[#0b1017] px-1.5 py-0.5 text-[8px] font-bold text-[#5eead4]">
                    {rpt.event_id}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[8.5px] font-bold text-[#fca5a5]">{rpt.issue_tag}</div>
                <p className="mt-1 text-[10.5px] leading-snug text-[#eae5da]/85">{rpt.message}</p>
                <div className="mt-1 font-mono text-[8px] text-[#eae5da]/50">
                  {rpt.resident_role} · Node {rpt.node_id}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CENTER COLUMN (4 cols): Step Deep-Dive + Round 1->2 Critic Diff + ML Surrogate */}
        <section className="flex flex-col space-y-3 lg:col-span-4">
          {step && (
            <div className={`rounded-2xl border p-4 ${step.status === "INTERCEPTED" ? "border-[#ef4444]/80 bg-[#c0392b]/15" : "border-white/15 bg-white/5"}`}>
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold">
                <span className={step.status === "INTERCEPTED" ? "text-[#fca5a5]" : "text-[#5eead4]"}>
                  {step.status === "INTERCEPTED" ? "✕ CRITIC INTERCEPTED" : "✓ STEP PROOF"} · {step.label}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-white">{step.summary}</p>
              {step.detail_bullets?.length > 0 && (
                <ul className="mt-2.5 space-y-1 rounded-xl bg-black/35 p-3 font-mono text-[9px] text-[#dbeafe]">
                  {step.detail_bullets.map((b, i) => (
                    <li key={i}>• {b}</li>
                  ))}
                </ul>
              )}
              {step.cited_event_ids.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1 font-mono text-[8.5px]">
                  <span className="text-[#5eead4]">Verified SQLite IDs:</span>
                  {step.cited_event_ids.map((id) => (
                    <span key={id} className="rounded border border-[#2a9d8f]/50 bg-[#2a9d8f]/15 px-1.5 py-0.5 text-[#99f6e4]">
                      {id}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Round 1 vs Round 2 Critic Diff Table */}
          <div className="rounded-2xl border border-[#d89b52]/40 bg-[#d89b52]/10 p-3.5">
            <div className="font-mono text-[9.5px] font-bold tracking-wider text-[#f0be7d]">
              ROUND 1 → ROUND 2 ENGINEERING DIFF
            </div>
            <div className="mt-2 space-y-1.5 font-mono text-[9px]">
              <div className="grid grid-cols-3 rounded bg-black/30 px-2.5 py-1.5 text-[#eae5da]/80">
                <span>DRAIN_004 Outflow</span>
                <span className="text-[#fca5a5] line-through">11.2 m³/min</span>
                <span className="font-bold text-[#5eead4]">12.2–18.5 m³/min</span>
              </div>
              <div className="grid grid-cols-3 rounded bg-black/30 px-2.5 py-1.5 text-[#eae5da]/80">
                <span>ROAD_005 Width</span>
                <span className="text-[#fca5a5] line-through">3.0m (FAIL)</span>
                <span className="font-bold text-[#5eead4]">3.6–6.5m (PASS)</span>
              </div>
              <div className="grid grid-cols-3 rounded bg-black/30 px-2.5 py-1.5 text-[#eae5da]/80">
                <span>Chabi Clinic Hours</span>
                <span className="text-[#fca5a5] line-through">10:30–17:30</span>
                <span className="font-bold text-[#5eead4]">20:00 / 24×7</span>
              </div>
            </div>
          </div>

          {/* Trained ML Surrogate Ranker Card */}
          <div className="rounded-2xl border border-[#2a9d8f]/40 bg-black/35 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold text-[#5eead4]">
                <Cpu className="h-3.5 w-3.5" /> RandomForest ML Surrogate
              </span>
              <button
                disabled={mlBusy}
                onClick={retrainMl}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[8.5px] font-bold text-[#f0be7d] hover:border-[#d89b52]"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${mlBusy ? "animate-spin" : ""}`} /> {mlBusy ? "Training…" : "Re-Train"}
              </button>
            </div>
            {mlMetrics && (
              <>
                <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[9px]">
                  <div className="rounded-lg bg-white/5 p-2">
                    <div className="text-[7.5px] text-[#eae5da]/50">DEPTH R²</div>
                    <div className="text-sm font-bold text-[#5eead4]">{mlMetrics.r2_depth}</div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-2">
                    <div className="text-[7.5px] text-[#eae5da]/50">MAE</div>
                    <div className="text-sm font-bold text-white">{mlMetrics.mae_depth_m}m</div>
                  </div>
                  <div className="rounded-lg bg-white/5 p-2">
                    <div className="text-[7.5px] text-[#eae5da]/50">SAMPLES</div>
                    <div className="text-sm font-bold text-[#f0be7d]">{mlMetrics.n_samples}</div>
                  </div>
                </div>
                <div className="mt-2 space-y-1 font-mono text-[8.5px]">
                  {Object.entries(mlMetrics.feature_importances).slice(0, 3).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="w-36 truncate text-[#eae5da]/75">{k}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-[#2a9d8f]" style={{ width: `${Math.round(v * 100)}%` }} />
                      </div>
                      <span className="w-8 text-right text-[#eae5da]/65">{Math.round(v * 100)}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {showRawJson && (
            <pre className="max-h-56 overflow-auto rounded-xl border border-white/15 bg-black/60 p-3 font-mono text-[8.5px] text-[#99f6e4]">
              {JSON.stringify({ run_id: data.run_id, diagnosis: data.diagnosis, revision_history: data.revision_history, retrieved_lessons: data.retrieved_lessons.slice(0, 4) }, null, 2)}
            </pre>
          )}
        </section>

        {/* RIGHT COLUMN (5 cols): 3-Column Trade-Off Options + Human Challenge Gate */}
        <section className="flex flex-col space-y-3 lg:col-span-5">
          <div className="font-mono text-[9.5px] font-bold tracking-wider text-[#5eead4]">
            3. Mayor Approval Gate — Select &amp; Approve Work Order
          </div>

          <div className="space-y-2.5">
            {proposals.map((p) => {
              const active = pickedOption === p.option_id;
              const ml = rankMap[p.option_id];
              return (
                <div
                  key={p.option_id}
                  onClick={() => setPickedOption(p.option_id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    active ? "border-[#2a9d8f] bg-[#2a9d8f]/15 shadow-xl" : "border-white/15 bg-white/5 hover:border-[#d89b52]/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-white">{p.label}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[8.5px]">
                        <span className="rounded bg-white/10 px-1.5 py-0.5">CapEx: {p.tradeoffs.capex_tier}</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5">Plaza -{p.tradeoffs.plaza_loss_pct}%</span>
                        {p.tradeoffs.land_acquisition_m2 > 0 && (
                          <span className="rounded bg-[#c0392b]/25 px-1.5 py-0.5 text-[#fca5a5]">Setback {p.tradeoffs.land_acquisition_m2}m²</span>
                        )}
                        {ml && (
                          <span className="rounded bg-[#2a9d8f]/25 px-1.5 py-0.5 font-bold text-[#5eead4]">ML Score {ml.ml_score}</span>
                        )}
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[8.5px] font-bold ${p.critic_status === "PASS" ? "bg-[#2a9d8f]/25 text-[#5eead4]" : "bg-[#d89b52]/25 text-[#f0be7d]"}`}>
                      {p.critic_status}
                    </span>
                  </div>

                  <p className="mt-2 text-[10.5px] leading-snug text-[#eae5da]/80">{p.description}</p>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-black/35 p-2.5 font-mono text-[9.5px]">
                    <div>
                      <div className="text-[8px] text-[#eae5da]/50">88 mm/hr Monsoon</div>
                      <div className="font-bold text-[#5eead4]">{p.metrics_88.peak_water_depth_m.toFixed(3)}m · {p.metrics_88.incident_count} inc</div>
                    </div>
                    <div>
                      <div className="text-[8px] text-[#eae5da]/50">128 mm/hr Extreme</div>
                      <div className={p.metrics_128.peak_water_depth_m >= 0.2 ? "font-bold text-[#f0be7d]" : "font-bold text-white"}>
                        {p.metrics_128.peak_water_depth_m.toFixed(3)}m · {p.metrics_128.incident_count} inc
                      </div>
                    </div>
                  </div>

                  {p.critic_notes.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 text-[9.5px] text-[#f0be7d]">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{p.critic_notes[0]}</span>
                    </div>
                  )}

                  {active && (
                    <button
                      disabled={busy}
                      onClick={(e) => { e.stopPropagation(); onApproveOption(p.option_id); }}
                      className="mt-3 w-full rounded-xl bg-[#2a9d8f] py-2.5 font-mono text-[10.5px] font-extrabold tracking-wider text-[#0c1214] shadow-lg transition hover:bg-[#38b2a3] disabled:opacity-50"
                    >
                      {busy ? "DISPATCHING & CAPTURING 3D…" : "APPROVE & TRANSFORM 3D CITY →"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Human Challenge Constraint Bar */}
          <div className="rounded-2xl border border-[#d89b52]/40 bg-[#d89b52]/10 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] font-bold text-[#f0be7d]">CHALLENGE AI CONSTRAINT</span>
              <div className="flex gap-1.5">
                {["Keep 100% plaza space", "Minimize CapEx"].map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setChallengeText(chip)}
                    className="rounded-full border border-[#d89b52]/40 bg-black/40 px-2.5 py-0.5 font-mono text-[8.5px] text-[#f0be7d] hover:bg-[#d89b52]/20"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={challengeText}
                onChange={(e) => setChallengeText(e.target.value)}
                placeholder="Type any planning constraint to force re-investigation…"
                className="flex-1 rounded-xl border border-white/15 bg-[#0e131b] px-3 py-1.5 text-[11px] text-white outline-none focus:border-[#d89b52]"
              />
              <button
                disabled={busy}
                onClick={() => onChallenge(challengeText || "Keep 100% plaza space")}
                className="flex items-center gap-1 rounded-xl border border-[#d89b52]/70 bg-[#d89b52]/25 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#f0be7d] hover:bg-[#d89b52]/35"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Re-Plan
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
