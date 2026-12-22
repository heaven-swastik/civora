import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FastForward,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AgentTraceStep,
  CitizenConfirmation,
  CitizenReport,
  InvestigatePayload,
  ProposalOption,
  WorkflowStage,
} from "./types";

interface Props {
  stage: WorkflowStage;
  data: InvestigatePayload | null;
  liveReports: CitizenReport[];
  confirmations: CitizenConfirmation[];
  savedLessonId?: number | null;
  visibleStepCount: number;
  selectedStepIdx: number | null;
  autoAdvancing: boolean;
  onToggleAutoAdvance: () => void;
  onNextStep: () => void;
  onSkipAnimation: () => void;
  onSelectStep: (step: AgentTraceStep, idx: number) => void;
  onFocusReport: (rpt: CitizenReport) => void;
  onHoverOption: (optionId: string | null) => void;
  onApproveOption: (optionId: string) => void;
  onChallenge: (note: string) => void;
  onClose: () => void;
  busy: boolean;
}

export const AgentAuditRail: React.FC<Props> = ({
  stage,
  data,
  liveReports,
  confirmations,
  savedLessonId,
  visibleStepCount,
  selectedStepIdx,
  autoAdvancing,
  onToggleAutoAdvance,
  onNextStep,
  onSkipAnimation,
  onSelectStep,
  onFocusReport,
  onHoverOption,
  onApproveOption,
  onChallenge,
  onClose,
  busy,
}) => {
  const [challengeText, setChallengeText] = useState("");
  const [pickedOption, setPickedOption] = useState<string>("opt_b2_balanced");

  const trace = data?.agent_trace || [];
  const shownTrace = stage === "COUNTERFACTUAL" ? trace : trace.slice(0, visibleStepCount);
  const proposals: ProposalOption[] = data?.proposals || [];
  const reports = (data?.citizen_reports?.length ? data.citizen_reports : liveReports) || [];

  return (
    <aside className="fixed bottom-[92px] right-4 top-[72px] z-40 flex w-[388px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#ffffff]/75 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
      {/* Header */}
      <div className="border-b border-[#1b2559]/12 p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-mono text-[9.5px] font-bold tracking-[0.18em] text-[#2f4bd8]">
              {stage === "COUNTERFACTUAL"
                ? "MUNICIPALITY DISPATCH · POST-FIX"
                : stage === "HUMAN_GATE"
                ? "MAYOR APPROVAL GATE (INTERRUPT)"
                : "KMC WARD 130 · PARENT AI DELIBERATION"}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px]">
              <span className={`rounded px-1.5 py-0.5 font-bold ${data && !data.fallback_used ? "border border-[#1f9e7a]/50 bg-[#1f9e7a]/25 text-[#12795d]" : "border border-[#2f4bd8]/40 bg-[#2f4bd8]/20 text-[#2a3fb8]"}`}>
                {data ? (data.fallback_used ? "OFFLINE · DETERMINISTIC" : `LIVE · ${data.llm_provider_used}`) : "DISPATCHING..."}
              </span>
              {data && (
                <span className="flex items-center gap-1 rounded border border-[#1b2559]/15 bg-[#1b2559]/5 px-1.5 py-0.5 text-[#1b2559]/80">
                  <Database className="h-2.5 w-2.5 text-[#2f4bd8]" />
                  RAG: {data.retrieved_lessons.length} lessons
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-[#1b2559]/50 hover:text-[#1b2559]" aria-label="Close Municipality Rail">
            <X className="h-4 w-4" />
          </button>
        </div>

        {stage === "INVESTIGATING" && data && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              onClick={onNextStep}
              className="rounded-lg bg-[#2f4bd8] px-2.5 py-1 font-mono text-[9.5px] font-extrabold text-[#ffffff] shadow hover:bg-[#4d66e6]"
            >
              {visibleStepCount < trace.length
                ? `Next Step (${visibleStepCount}/${trace.length}) →`
                : "Open Mayor Gate →"}
            </button>
            <button
              onClick={onToggleAutoAdvance}
              className={`rounded-lg border px-2 py-1 font-mono text-[9px] font-bold ${
                autoAdvancing
                  ? "border-[#1f9e7a] bg-[#1f9e7a]/20 text-[#12795d]"
                  : "border-white/20 bg-white/5 text-[#1b2559]/80 hover:border-[#2f4bd8]"
              }`}
            >
              {autoAdvancing ? "Pause Auto" : "Auto (2.5s)"}
            </button>
            <button
              onClick={onSkipAnimation}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 font-mono text-[9px] text-[#1b2559]/75 hover:border-[#2f4bd8]"
            >
              <FastForward className="h-3 w-3" /> All
            </button>
          </div>
        )}
      </div>

      {/* Scrollable 3-Section Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* SECTION 1 — LIVE CITIZEN INBOX (CHILD -> PARENT) */}
        {reports.length > 0 && stage !== "COUNTERFACTUAL" && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-wider text-[#d9432e]">
              <Radio className="h-3 w-3" /> 1 · INCOMING CHILD-AGENT SOS ({Math.min(reports.length, 4)})
            </div>
            <div className="space-y-1">
              {reports.slice(0, 4).map((rpt) => (
                <button
                  key={rpt.report_id}
                  onClick={() => onFocusReport(rpt)}
                  className="flex w-full items-start justify-between gap-2 rounded border border-[#e8503a]/35 bg-[#e8503a]/10 px-2 py-1.5 text-left transition hover:border-[#e8503a]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[9px] font-bold text-[#1b2559]">
                      [!] {rpt.resident_name} · <span className="text-[#b8321f]">{rpt.issue_tag}</span>
                    </div>
                    <div className="truncate text-[9.5px] text-[#1b2559]/70">{rpt.message}</div>
                  </div>
                  <span className="shrink-0 rounded border border-[#1f9e7a]/40 bg-[#ffffff] px-1 py-0.5 font-mono text-[8px] text-[#12795d]">
                    {rpt.event_id}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 2 — MUNICIPAL PARENT AI DELIBERATION */}
        {!data && (
          <div className="flex flex-col items-center justify-center py-8 text-center font-mono text-[10.5px] text-[#1b2559]/65">
            <Sparkles className="mb-2 h-6 w-6 animate-pulse text-[#2f4bd8]" />
            Transmitting SOS arcs to COMM_001...
            <span className="mt-1 text-[9px] text-[#1b2559]/45">Persisting SQLite EVT_#### records & running dual-storm Critic</span>
          </div>
        )}

        {shownTrace.length > 0 && (
          <div>
            <div className="mb-1.5 font-mono text-[9px] font-bold tracking-wider text-[#2f4bd8]">
              2 · MUNICIPAL PARENT AI DELIBERATION
            </div>
            <div className="space-y-1.5">
              {shownTrace.map((step, i) => {
                const isIntercept = step.status === "INTERCEPTED";
                const isSel = selectedStepIdx === i;
                return (
                  <button
                    key={`${step.node}_${i}`}
                    onClick={() => onSelectStep(step, i)}
                    className={`w-full rounded-lg border p-2 text-left transition ${
                      isIntercept
                        ? "border-[#e8503a] bg-[#e8503a]/18"
                        : isSel
                        ? "border-[#12795d]/70 bg-[#1f9e7a]/15"
                        : "border-[#1b2559]/12 bg-[#1b2559]/5 hover:border-[#1b2559]/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold">
                        {isIntercept ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-[#d9432e]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#1f9e7a]" />
                        )}
                        <span className={isIntercept ? "text-[#b8321f]" : "text-[#1b2559]"}>{step.label}</span>
                      </div>
                      <span className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-bold ${isIntercept ? "bg-[#e8503a] text-[#fff]" : "bg-[#1b2559]/10 text-[#1b2559]/70"}`}>
                        {isIntercept ? "INTERCEPTED!" : "OK"}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[#1b2559]/80">{step.summary}</p>
                    {step.detail_bullets?.length > 0 && (isSel || isIntercept) && (
                      <ul className="mt-1.5 space-y-0.5 rounded bg-black/30 px-2 py-1.5 font-mono text-[8.5px] text-[#2f4bd8]/90">
                        {step.detail_bullets.slice(0, 4).map((b, bi) => (
                          <li key={bi}>• {b}</li>
                        ))}
                      </ul>
                    )}
                    {step.cited_event_ids.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[8px]">
                        <span className="text-[#12795d]">✓ SQLite Verified:</span>
                        {step.cited_event_ids.slice(0, 4).map((cid) => (
                          <span key={cid} className="rounded border border-[#1f9e7a]/40 bg-[#1f9e7a]/15 px-1 py-0.5 text-[#12795d]">
                            {cid}
                          </span>
                        ))}
                      </div>
                    )}
                    {step.retrieved_lesson_ids.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 font-mono text-[8px]">
                        <span className="text-[#1b2559]/50">RAG:</span>
                        {step.retrieved_lesson_ids.map((lid) => (
                          <span key={lid} className="rounded bg-[#1b2559]/10 px-1 py-0.5 text-[#2a3fb8]">
                            {lid}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* SECTION 3A — MAYOR APPROVAL GATE (3 WORK ORDERS) */}
        {stage === "HUMAN_GATE" && proposals.length > 0 && (
          <div className="space-y-2 border-t border-[#1b2559]/12 pt-2">
            <div className="flex items-center justify-between font-mono text-[9px] font-bold tracking-wider text-[#12795d]">
              <span>3 · WORK ORDERS (HOVER TO PREVIEW 3D)</span>
              <span>R{data?.revision_rounds || 2}</span>
            </div>

            {proposals.map((p) => {
              const active = pickedOption === p.option_id;
              return (
                <div
                  key={p.option_id}
                  onMouseEnter={() => onHoverOption(p.option_id)}
                  onMouseLeave={() => onHoverOption(null)}
                  onClick={() => setPickedOption(p.option_id)}
                  className={`cursor-pointer rounded-lg border p-2.5 transition ${
                    active ? "border-[#1f9e7a] bg-[#1f9e7a]/12" : "border-[#1b2559]/15 bg-[#ffffff] hover:border-[#2f4bd8]/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[10.5px] font-bold text-[#1b2559]">{p.label}</div>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8px] font-bold ${p.critic_status === "PASS" ? "bg-[#1f9e7a]/25 text-[#12795d]" : "bg-[#2f4bd8]/25 text-[#2a3fb8]"}`}>
                      {p.critic_status}
                    </span>
                  </div>
                  <p className="mt-1 text-[9.5px] leading-snug text-[#1b2559]/70">{p.description}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[8px]">
                    <span className="rounded bg-[#1b2559]/10 px-1.5 py-0.5">CapEx: {p.tradeoffs.capex_tier}</span>
                    <span className="rounded bg-[#1b2559]/10 px-1.5 py-0.5">Plaza -{p.tradeoffs.plaza_loss_pct}%</span>
                    {p.tradeoffs.land_acquisition_m2 > 0 && (
                      <span className="rounded bg-[#e8503a]/25 px-1.5 py-0.5 text-[#b8321f]">Land {p.tradeoffs.land_acquisition_m2}m²</span>
                    )}
                    <span className="rounded bg-[#1b2559]/10 px-1.5 py-0.5">{p.tradeoffs.disruption}</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded bg-[#ffffff]/80 p-1.5 font-mono text-[8.5px]">
                    <div>
                      <div className="text-[#1b2559]/50">88 mm/hr Monsoon</div>
                      <div className="font-bold text-[#12795d]">{p.metrics_88.peak_water_depth_m.toFixed(3)}m · {p.metrics_88.incident_count} inc</div>
                    </div>
                    <div>
                      <div className="text-[#1b2559]/50">128 mm/hr Storm</div>
                      <div className={p.metrics_128.peak_water_depth_m >= 0.2 ? "font-bold text-[#2a3fb8]" : "font-bold text-[#1b2559]"}>
                        {p.metrics_128.peak_water_depth_m.toFixed(3)}m · {p.metrics_128.incident_count} inc
                      </div>
                    </div>
                  </div>
                  {p.critic_notes.length > 0 && (
                    <div className="mt-1 flex items-start gap-1 text-[9px] text-[#2a3fb8]/90">
                      <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{p.critic_notes[0]}</span>
                    </div>
                  )}
                  {active && (
                    <button
                      disabled={busy}
                      onClick={(e) => { e.stopPropagation(); onApproveOption(p.option_id); }}
                      className="mt-2 w-full rounded-md bg-[#1f9e7a] py-1.5 font-mono text-[10px] font-bold tracking-wider text-[#ffffff] transition hover:bg-[#27b08a] disabled:opacity-50"
                    >
                      {busy ? "DISPATCHING..." : "APPROVE & DISPATCH WORK ORDER →"}
                    </button>
                  )}
                </div>
              );
            })}

            <div className="rounded-lg border border-[#2f4bd8]/35 bg-[#2f4bd8]/10 p-2">
              <div className="font-mono text-[9px] font-bold text-[#2a3fb8]">CHALLENGE CONSTRAINT</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {["Keep 100% plaza space", "Minimize CapEx"].map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setChallengeText(chip)}
                    className="rounded border border-[#2f4bd8]/40 bg-[#ffffff]/80 px-1.5 py-0.5 font-mono text-[8px] text-[#2a3fb8] hover:bg-[#2f4bd8]/20"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
              <input
                id="challenge-constraint-input"
                name="challenge-constraint"
                value={challengeText}
                onChange={(e) => setChallengeText(e.target.value)}
                placeholder="Enter custom constraint..."
                className="mt-1.5 w-full rounded border border-[#1b2559]/20 bg-[#ffffff] px-2 py-1 text-[10px] text-[#1b2559] outline-none focus:border-[#2f4bd8]"
              />
              <button
                disabled={busy}
                onClick={() => onChallenge(challengeText || "Keep 100% plaza space")}
                className="mt-1.5 flex w-full items-center justify-center gap-1 rounded border border-[#2f4bd8]/70 bg-[#2f4bd8]/20 py-1 font-mono text-[9px] font-bold text-[#2a3fb8] hover:bg-[#2f4bd8]/30"
              >
                <RotateCcw className="h-3 w-3" /> RE-INVESTIGATE WITH CONSTRAINT
              </button>
            </div>
          </div>
        )}

        {/* SECTION 3B — LIVE CITIZEN CONFIRMATIONS (CHILD -> PARENT POST-FIX) */}
        {stage === "COUNTERFACTUAL" && confirmations.length > 0 && (
          <div className="space-y-1.5 border-t border-[#1b2559]/12 pt-2">
            <div className="font-mono text-[9px] font-bold tracking-wider text-[#12795d]">
              3 · CITIZEN CONFIRMATIONS (CHILD → PARENT)
            </div>
            {confirmations.map((cf) => {
              const ok = cf.status === "CONFIRMED";
              return (
                <div
                  key={cf.resident_id}
                  className={`rounded border p-2 text-[10px] ${ok ? "border-[#1f9e7a]/45 bg-[#1f9e7a]/12" : "border-[#2f4bd8]/45 bg-[#2f4bd8]/12"}`}
                >
                  <div className="flex items-center justify-between font-mono text-[9px] font-bold">
                    <span className={ok ? "text-[#12795d]" : "text-[#2a3fb8]"}>
                      {ok ? "✓ CLEAR" : "⚠ STILL AFFECTED"} · {cf.resident_name}
                    </span>
                    <span className="text-[#1b2559]/55">{cf.before_status} → {cf.after_status}</span>
                  </div>
                  <div className="mt-0.5 text-[#1b2559]/80">{cf.confirmation_line}</div>
                </div>
              );
            })}
            {savedLessonId && (
              <div className="rounded border border-[#1f9e7a]/50 bg-[#ffffff] px-2 py-1 font-mono text-[9px] text-[#12795d]">
                ✓ Lesson #L{savedLessonId} saved to Municipal RAG Memory
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
