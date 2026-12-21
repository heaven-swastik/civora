import React, { useState } from "react";
import {
  AlertTriangle,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Droplets,
  History,
  MapPin,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCityStore } from "../store/useCityStore";

export const RightPanel: React.FC = () => {
  const [challengeNote, setChallengeNote] = useState("");
  const drawerTab = useCityStore((s) => s.drawerTab);
  const setDrawerTab = useCityStore((s) => s.setDrawerTab);
  const simResult = useCityStore((s) => s.simResult);
  const problems = useCityStore((s) => s.problems);
  const investigation = useCityStore((s) => s.investigation);
  const comparison = useCityStore((s) => s.comparison);
  const facilities = useCityStore((s) => s.facilities);
  const utilityReport = useCityStore((s) => s.utilityReport);
  const investigateProblem = useCityStore((s) => s.investigateProblem);
  const submitApproval = useCityStore((s) => s.submitApproval);
  const incidents = useCityStore((s) => s.incidents);
  const replayIncident = useCityStore((s) => s.replayIncident);
  const plannerMemory = useCityStore((s) => s.plannerMemory);
  const plannerAdvice = useCityStore((s) => s.plannerAdvice);
  const askParentPlanner = useCityStore((s) => s.askParentPlanner);
  const runFastForward7Days = useCityStore((s) => s.runFastForward7Days);
  const busy = useCityStore((s) => s.busy);

  const m = simResult?.summary_metrics || {};
  const qa = simResult?.qa_status || "WARN";
  const qaCls =
    qa === "PASS"
      ? "bg-emerald-900/80 text-emerald-200 border-emerald-500/40"
      : qa === "FAIL"
      ? "bg-red-900/80 text-red-200 border-red-500/40"
      : "bg-amber-900/80 text-amber-200 border-amber-500/40";

  const tabCls = (active: boolean) =>
    `flex-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
      active ? "bg-teal-700 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
    }`;

  const compareChartData = comparison
    ? [
        { name: "Fail %", Baseline: comparison.deltas.fail_rate_pct.baseline, Target: comparison.deltas.fail_rate_pct.target },
        { name: "P90 Vuln", Baseline: comparison.deltas.p90_vulnerable_min.baseline, Target: comparison.deltas.p90_vulnerable_min.target },
        { name: "Door-Care", Baseline: comparison.deltas.mean_door_to_care_min.baseline, Target: comparison.deltas.mean_door_to_care_min.target },
      ]
    : [];

  const clinicChartData = facilities
    ? Object.values(facilities.clinics).map((c) => ({
        name: c.name.split(" ")[0].slice(0, 10),
        UtilPct: Math.round(c.utilization * 100),
      }))
    : [];

  return (
    <aside className="absolute bottom-3 right-2.5 top-[60px] z-20 flex w-[360px] max-w-[92vw] flex-col rounded-xl border border-slate-700/90 bg-slate-900/95 shadow-2xl backdrop-blur-md">
      {/* Header + Tabs */}
      <div className="border-b border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Urban QA Control Panel
            </h2>
            <p className="text-[10px] text-slate-400">
              {simResult
                ? `${simResult.runtime_ms} ms • ${m.total_agents} agents • ${m.total_households} households`
                : "Waiting for run..."}
            </p>
          </div>
          <span className={`rounded-md border px-2.5 py-0.5 text-[11px] font-extrabold ${qaCls}`}>
            {qa}
          </span>
        </div>

        <div className="mt-2.5 flex gap-1 rounded-lg bg-slate-950/70 p-1">
          <button className={tabCls(drawerTab === "qa")} onClick={() => setDrawerTab("qa")}>
            QA ({problems.length})
          </button>
          <button className={tabCls(drawerTab === "incidents")} onClick={() => setDrawerTab("incidents")}>
            Log ({incidents.length})
          </button>
          <button className={tabCls(drawerTab === "planner")} onClick={() => setDrawerTab("planner")}>
            Planner
          </button>
          <button className={tabCls(drawerTab === "ai")} onClick={() => setDrawerTab("ai")}>
            Gate {investigation ? "•" : ""}
          </button>
          <button className={tabCls(drawerTab === "infra")} onClick={() => setDrawerTab("infra")}>
            Infra
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {drawerTab === "qa" && (
          <>
            {/* 8 KPI Tiles */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                ["Clinics", `${m.open_clinics ?? "-"}/${m.total_clinics ?? "-"}`],
                ["Fail %", `${m.fail_rate_pct ?? "-"}%`],
                ["P90 Min", `${m.p90_travel_all_min ?? "-"}m`],
                ["E2SFCA", `${m.mean_e2sfca ?? "-"}`],
                ["Cascades", `${m.cascade_missed_pickups ?? "-"}`],
                ["Escort", `${m.escort_unavailable_events ?? "-"}`],
                ["Amb Blk", `${m.ambulance_blocked_edges ?? "-"}`],
                ["Water KLD", `${m.est_water_demand_kld ?? "-"}`],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded-lg border border-slate-800 bg-slate-800/70 p-2">
                  <div className="text-[12.5px] font-bold text-slate-50">{val}</div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">{lbl}</div>
                </div>
              ))}
            </div>

            {/* Live Before/After Recharts Comparison */}
            {comparison && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/25 p-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-emerald-300">
                    Counterfactual Diff (v1 → v2)
                  </span>
                  <span className="font-mono text-[10px] text-slate-300">
                    QA: {comparison.qa_status_change.baseline} → {comparison.qa_status_change.target}
                  </span>
                </div>
                <div className="h-32 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareChartData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <Tooltip contentStyle={{ background: "#0f172a", borderColor: "#334155", fontSize: 11 }} />
                      <Bar dataKey="Baseline" fill="#64748b" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Target" fill="#14b8a6" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-1.5 space-y-1 text-[10.5px]">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Fail Rate Δ:</span>
                    <span className={comparison.deltas.fail_rate_pct.verdict === "IMPROVED" ? "font-bold text-emerald-400" : "font-bold text-red-400"}>
                      {comparison.deltas.fail_rate_pct.delta > 0 ? "+" : ""}
                      {comparison.deltas.fail_rate_pct.delta}% ({comparison.deltas.fail_rate_pct.verdict})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">Vulnerable P90 Δ:</span>
                    <span className={comparison.deltas.p90_vulnerable_min.verdict === "IMPROVED" ? "font-bold text-emerald-400" : "font-bold text-red-400"}>
                      {comparison.deltas.p90_vulnerable_min.delta > 0 ? "+" : ""}
                      {comparison.deltas.p90_vulnerable_min.delta} min ({comparison.deltas.p90_vulnerable_min.verdict})
                    </span>
                  </div>
                  {comparison.unintended_regressions.length > 0 ? (
                    <div className="mt-1.5 rounded border border-red-500/40 bg-red-950/50 p-1.5 text-[10px] text-red-200">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      {comparison.unintended_regressions.map((r) => r.message).join(" | ")}
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] text-emerald-300">
                      ✓ Zero unintended clinic overflows detected.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Detected Problems */}
            <div className="space-y-2">
              {problems.map((p) => (
                <div
                  key={p.problem_id}
                  className={`rounded-lg border border-slate-800 border-l-4 bg-slate-800/75 p-2.5 ${
                    p.severity_band === "CRITICAL" ? "border-l-red-500" : "border-l-amber-500"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold leading-snug text-slate-100">
                      {p.problem_id}: {p.title}
                    </div>
                    <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-300">
                      {p.severity_band} {p.severity_score}
                    </span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-slate-400">
                    Affected: <b className="text-slate-200">{p.affected_agents}</b> • Confidence:{" "}
                    {p.confidence_band}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[9px]">
                    <span className="rounded bg-blue-950 px-1.5 py-0.5 text-blue-200">OBSERVED_GIS</span>
                    <span className="rounded bg-amber-950 px-1.5 py-0.5 text-amber-200">SYNTHETIC</span>
                    <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-emerald-200">SIMULATED</span>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => investigateProblem(p.problem_id)}
                    className="mt-2 flex items-center gap-1 rounded-md border border-teal-400/70 bg-teal-700/90 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
                  >
                    <Bot className="h-3.5 w-3.5" /> AI Diagnose & Propose
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {drawerTab === "incidents" && (
          <div className="space-y-2">
            <div className="rounded-lg border border-purple-500/30 bg-purple-950/25 p-2.5 text-[10.5px]">
              <div className="flex items-center justify-between font-bold text-purple-200">
                <span><History className="mr-1 inline h-3.5 w-3.5" />Persistent Past Incidents (SQLite)</span>
                <button
                  disabled={busy}
                  onClick={runFastForward7Days}
                  className="rounded bg-purple-700 px-2 py-0.5 text-[9.5px] font-bold text-white hover:bg-purple-600"
                >
                  +7 Days
                </button>
              </div>
              <p className="mt-1 text-slate-300">
                Your laptop never has to stay on 24×7 — <b>Fast-Forward</b> runs a full week in
                seconds and permanently stores every citizen report here for judges.
              </p>
            </div>
            {incidents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-5 text-center text-slate-400">
                Click <b>Flood</b>, <b>Gridlock</b>, <b>No Hosp</b>, or <b>7-Day FF</b> in the top bar
                to generate and store real Behala incident reports.
              </div>
            ) : (
              incidents.map((inc) => (
                <div
                  key={inc.id}
                  className={`rounded-lg border border-slate-800 border-l-4 bg-slate-800/75 p-2.5 ${
                    inc.severity === "CRITICAL" ? "border-l-red-500" : inc.severity === "HIGH" ? "border-l-amber-500" : "border-l-sky-400"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold leading-snug text-slate-100">{inc.title}</div>
                    <span className="shrink-0 rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                      {inc.severity}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-teal-300">
                    {inc.sim_time_label} • {inc.reporter_name}
                  </div>
                  <div className="mt-1 text-[10.5px] leading-snug text-slate-300">{inc.cause_summary}</div>
                  <div className="mt-2 flex gap-1.5">
                    <button
                      onClick={() => replayIncident(inc)}
                      className="flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-teal-200 border border-teal-500/40 hover:bg-teal-800 hover:text-white"
                    >
                      <MapPin className="h-3 w-3" /> Replay on 3D Map
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => askParentPlanner(inc.id)}
                      className="flex items-center gap-1 rounded bg-teal-700 px-2 py-1 text-[10px] font-semibold text-white hover:bg-teal-600"
                    >
                      <BrainCircuit className="h-3 w-3" /> Parent Fix
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {drawerTab === "planner" && (
          <div className="space-y-2.5">
            <div className="rounded-lg border border-teal-500/40 bg-teal-950/25 p-2.5 text-[10.5px]">
              <div className="flex items-center justify-between font-bold text-teal-200">
                <span><BrainCircuit className="mr-1 inline h-3.5 w-3.5" />Trained Parent Planner</span>
                <span className="font-mono text-[9px] text-emerald-300">
                  RAG Memory
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-center font-mono text-[9.5px]">
                <div className="rounded bg-slate-900/90 p-1.5">
                  <div className="text-sm font-bold text-sky-300">{plannerMemory?.guidelines_count ?? 0}</div>
                  <div className="text-slate-400">Rules</div>
                </div>
                <div className="rounded bg-slate-900/90 p-1.5">
                  <div className="text-sm font-bold text-emerald-300">{plannerMemory?.simulated_lessons_count ?? 0}</div>
                  <div className="text-slate-400">Sim Lessons</div>
                </div>
                <div className="rounded bg-slate-900/90 p-1.5">
                  <div className="text-sm font-bold text-amber-300">{plannerMemory?.human_feedback_count ?? 0}</div>
                  <div className="text-slate-400">Feedback</div>
                </div>
              </div>
              <button
                disabled={busy}
                onClick={() => askParentPlanner()}
                className="mt-2 w-full rounded-md bg-teal-600 py-1.5 text-[11px] font-bold text-white hover:bg-teal-500 disabled:opacity-50"
              >
                Ask Trained Parent Planner for Better Design
              </button>
            </div>

            {plannerAdvice && (
              <div className="space-y-1.5 rounded-lg border border-emerald-500/40 bg-slate-800/80 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300">{plannerAdvice.plan_title}</span>
                  <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                    {plannerAdvice.provider}
                  </span>
                </div>
                {plannerAdvice.priority_actions.map((a, idx) => (
                  <div key={idx} className="rounded border border-slate-700 bg-slate-950/75 p-2 text-[10.5px]">
                    <div className="flex items-center justify-between font-semibold text-slate-100">
                      <span>{idx + 1}. {a.action}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[8.5px] text-amber-300">
                        {a.cost_tier}
                      </span>
                    </div>
                    <div className="mt-0.5 text-slate-300">{a.why_it_beats_alternatives}</div>
                    <div className="mt-1 font-mono text-[9px] text-teal-300">Cited: {a.cited_lesson}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Design Memory (Guidelines + Learned Outcomes)
              </div>
              {(plannerMemory?.lessons || []).slice(0, 8).map((l) => (
                <div key={l.id} className="rounded border border-slate-800 bg-slate-800/60 p-2 text-[10px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-100">L{l.id}: {l.title}</span>
                    <span className="rounded bg-slate-950 px-1 py-0.5 font-mono text-[8.5px] text-sky-300">
                      {l.source === "SIMULATED_LESSON" ? "LEARNED" : l.source === "HUMAN_FEEDBACK" ? "HUMAN" : "RULE"}
                    </span>
                  </div>
                  <div className="mt-0.5 leading-snug text-slate-400">{l.lesson_text}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {drawerTab === "ai" && (
          <>
            {!investigation ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-slate-400">
                <Bot className="mx-auto mb-2 h-8 w-8 text-teal-400/70" />
                Click <b>AI Diagnose & Propose</b> on any problem in the QA tab to invoke the
                6-node cyclic LangGraph multi-agent team.
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-teal-500/40 bg-slate-800/80 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-300">
                      <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                      {investigation.llm_provider_used}
                    </span>
                    <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-300">
                      {investigation.fallback_used ? "FALLBACK" : "LIVE LLM"} • R{investigation.revision_rounds}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-200">
                    <b>Root Cause:</b> {investigation.diagnosis.root_causes.join(" ")}
                  </div>
                  {investigation.equity_findings.length > 0 && (
                    <div className="mt-1.5 text-[10.5px] text-amber-200">
                      <b>Equity Note:</b> {investigation.equity_findings[0]}
                    </div>
                  )}
                  <div className="mt-1.5 text-[10.5px] text-slate-300">
                    <b>Critic:</b> {investigation.critic_summary}
                  </div>
                  <div className="mt-1.5 font-mono text-[9.5px] text-slate-400">
                    Verified Citations: {investigation.diagnosis.cited_event_ids.slice(0, 5).join(", ") || "aggregate"}
                  </div>
                </div>

                {/* Human Approval Gate */}
                <div className="space-y-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-red-300">
                    Human-in-the-Loop Gate (Mandatory Approval)
                  </div>
                  {investigation.proposals.map((pr) => (
                    <div
                      key={pr.intervention_id}
                      className="rounded-lg border border-slate-700 bg-slate-950/80 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-slate-100">{pr.title}</div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                            pr.critic_status === "PASS"
                              ? "bg-emerald-950 text-emerald-300"
                              : "bg-amber-950 text-amber-300"
                          }`}
                        >
                          {pr.critic_status}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-slate-400">{pr.rationale}</p>
                      <div className="mt-2 flex gap-1.5">
                        <button
                          disabled={busy}
                          onClick={() => submitApproval(pr.intervention_id, "APPROVE", `Approved: ${pr.title}`)}
                          className="flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve & Re-run v2
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => submitApproval(pr.intervention_id, "REJECT", "Rejected by planner")}
                          className="flex items-center gap-1 rounded bg-red-900/90 px-2 py-1 text-[10.5px] font-semibold text-red-100 hover:bg-red-800 disabled:opacity-50"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Human Challenge Re-Entry */}
                <div className="rounded-lg border border-amber-500/30 bg-slate-800/70 p-2.5">
                  <div className="text-[10.5px] font-semibold text-amber-300">
                    Challenge AI Assumption
                  </div>
                  <input
                    value={challengeNote}
                    onChange={(e) => setChallengeNote(e.target.value)}
                    placeholder="e.g., Protect elderly residents near Barisha interior lanes"
                    className="mt-1.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-amber-400"
                  />
                  <button
                    disabled={busy}
                    onClick={() =>
                      submitApproval(
                        investigation.proposals[0]?.intervention_id || "INT_ADD_CLINIC",
                        "CHALLENGE_AND_REINVESTIGATE",
                        challengeNote || "Focus deeper on interior elderly access"
                      )
                    }
                    className="mt-1.5 flex items-center gap-1 rounded bg-amber-700 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-amber-600"
                  >
                    <RotateCcw className="h-3 w-3" /> Challenge & Re-Investigate
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {drawerTab === "infra" && (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-800/70 p-2.5">
              <div className="mb-1.5 font-bold text-slate-100">Clinic Peak Utilization (%)</div>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clinicChartData} margin={{ top: 4, right: 6, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 9 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} />
                    <Tooltip contentStyle={{ background: "#0f172a", borderColor: "#334155", fontSize: 11 }} />
                    <Bar dataKey="UtilPct" fill="#0f766e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {utilityReport && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-950/25 p-2.5">
                <div className="flex items-center gap-1.5 font-bold text-sky-300">
                  <Droplets className="h-3.5 w-3.5" /> Water Demand Proxy (CPHEEO 135 LPCD)
                </div>
                <div className="mt-1 text-[11px] text-slate-200">
                  Total est.: <b>{utilityReport.total_est_water_kld} KLD</b> (Surge residents: +
                  {utilityReport.extra_surge_residents})
                </div>
                <div className="mt-1 text-[9.5px] text-slate-400">
                  {utilityReport.scale_factor_note}
                </div>
                {utilityReport.overloaded_residential_blocks.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {utilityReport.overloaded_residential_blocks.map((b) => (
                      <div key={b.poi_id} className="rounded bg-red-950/60 px-2 py-1 text-[10px] text-red-200">
                        {b.name}: <b>{b.density_ratio}×</b> slots ({b.est_water_demand_kld} KLD)
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
