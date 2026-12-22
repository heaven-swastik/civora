import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  History,
  LocateFixed,
  Radio,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { AgentAvatarSvg } from "./AgentAvatarSvg";
import type { MPResident } from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

export interface PastIncident {
  source: string;
  id: string;
  when: string;
  weather: string;
  resident_id: string | null;
  resident_name: string;
  resident_role: string;
  severity: string;
  action_taken: string;
  water_depth_m: number;
  delay_min: number;
  headline: string;
  reason: string;
  llm_provider: string;
}

export interface MLMetrics {
  algorithm: string;
  n_samples: number;
  n_train: number;
  n_test: number;
  r2_depth: number;
  mae_depth_m: number;
  r2_disrupted: number;
  mae_disrupted: number;
  feature_importances: Record<string, number>;
  train_elapsed_ms: number;
  honesty_note: string;
}

export interface MLRankedOption {
  option_id: string;
  label: string;
  capex_tier: string;
  plaza_loss_pct: number;
  ml_pred_depth_m: number;
  ml_pred_disrupted: number;
  ml_score: number;
}

interface Props {
  open: boolean;
  scene: number; // 1..5
  onSceneChange: (scene: number) => void;
  onClose: () => void;
  residents: MPResident[];
  selectedAgentId: string;
  onSelectAgent: (rid: string) => void;
  activeThought?: {
    action: string;
    quote: string;
    reported: boolean;
    provider: string;
    delay_min?: number;
    water_depth_m?: number;
    memory_reads?: number;
    latency_ms?: number;
  } | null;
  onAskAgentThink: (rid: string) => Promise<void>;
  thinkingBusy: boolean;
  onOpenAiCouncil: () => void;
  onOpenReports: () => void;
  hasApprovedFix: boolean;
}

const SCENE_TITLES = [
  "1 · Past Incidents (SQLite)",
  "2 · Citizen in Danger (Live Follow)",
  "3 · SOS Report → Parent AI",
  "4 · ML Ranker & Parent Redesign",
  "5 · Approved Fix & Proof",
];

export const DemoModePanel: React.FC<Props> = ({
  open,
  scene,
  onSceneChange,
  onClose,
  residents,
  selectedAgentId,
  onSelectAgent,
  activeThought,
  onAskAgentThink,
  thinkingBusy,
  onOpenAiCouncil,
  onOpenReports,
  hasApprovedFix,
}) => {
  const [pastIncidents, setPastIncidents] = useState<PastIncident[]>([]);
  const [mlMetrics, setMlMetrics] = useState<MLMetrics | null>(null);
  const [ranked, setRanked] = useState<MLRankedOption[]>([]);
  const [mlBusy, setMlBusy] = useState(false);

  async function loadPast() {
    try {
      const r = await fetch(`${API}/demo/past-incidents?limit=8`);
      const d = await r.json();
      setPastIncidents(d.incidents || []);
    } catch {
      /* ignore transient */
    }
  }

  async function loadMl() {
    try {
      const r = await fetch(`${API}/ml/rank-redesigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weather: "monsoon" }),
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
    if (!open) return;
    loadPast();
    loadMl();
  }, [open]);

  if (!open) return null;

  const activeAgent = residents.find((r) => r.id === selectedAgentId) || residents[0];

  return (
    <aside className="fixed bottom-4 left-4 top-16 z-40 flex max-h-[calc(100vh-80px)] w-[360px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-[#2f4bd8]/50 bg-[#ffffff]/90 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
      {/* Header */}
      <div className="border-b border-white/10 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-mono text-[9.5px] font-bold tracking-[0.2em] text-[#2f4bd8]">
              GUIDED JUDGE DEMO MODE
            </div>
            <div className="mt-0.5 text-[12px] font-bold text-white">
              {SCENE_TITLES[Math.max(0, Math.min(4, scene - 1))]}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-[#1b2559]/60 hover:bg-white/10 hover:text-white" aria-label="Close Demo Mode">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 5-Scene Progress Pills */}
        <div className="mt-2.5 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => onSceneChange(n)}
              className={`h-1.5 flex-1 rounded-full transition ${
                n === scene ? "bg-[#2f4bd8]" : n < scene ? "bg-[#1f9e7a]" : "bg-white/15"
              }`}
              title={SCENE_TITLES[n - 1]}
            />
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        {/* SCENE 1: PAST INCIDENTS STORED IN SQLITE */}
        {scene === 1 && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold text-[#2a3fb8]">
              <History className="h-3.5 w-3.5" /> REAL STORED PAST INCIDENTS (SQLite)
            </div>
            <p className="text-[10.5px] leading-snug text-[#1b2559]/75">
              Because judges can&apos;t wait 30 days for rain events, here are the city&apos;s real recorded past incidents stored in SQLite (`resident_life_log` + `incident_archive`):
            </p>
            <div className="space-y-1.5">
              {pastIncidents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/5 p-3 text-[10px] text-[#1b2559]/55">
                  No past reported incidents yet — click Scene 2 and run Live Think!
                </div>
              ) : (
                pastIncidents.slice(0, 5).map((inc) => (
                  <button
                    key={inc.id}
                    onClick={() => {
                      if (inc.resident_id) onSelectAgent(inc.resident_id);
                      onSceneChange(2);
                    }}
                    className="w-full rounded-xl border border-[#e8503a]/35 bg-[#e8503a]/10 p-2.5 text-left transition hover:border-[#2f4bd8]"
                  >
                    <div className="flex items-center justify-between font-mono text-[8.5px]">
                      <span className="font-bold text-white">{inc.resident_name} · {inc.when}</span>
                      <span className="rounded bg-[#e8503a] px-1 py-0.5 text-[7px] font-bold text-[#fff]">{inc.severity}</span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[#b8321f]">{inc.headline}</div>
                    <div className="mt-0.5 line-clamp-2 text-[9.5px] italic text-[#1b2559]/75">“{inc.reason}”</div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* SCENE 2: CITIZEN IN DANGER — FOLLOW & SEE INNER MIND */}
        {scene === 2 && activeAgent && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 font-mono text-[9px] font-bold text-[#b8321f]">
                <AlertTriangle className="h-3.5 w-3.5" /> FOLLOW ANY AGENT IN DANGER
              </span>
              <span className="flex items-center gap-1 font-mono text-[8px] text-[#12795d]">
                <LocateFixed className="h-3 w-3" /> Camera Guard ON
              </span>
            </div>

            <select
              id="demo-agent-picker"
              value={selectedAgentId}
              onChange={(e) => onSelectAgent(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#ffffff] px-2.5 py-1.5 font-mono text-[10px] text-white outline-none"
            >
              {residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.name} ({r.status})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-2.5">
              <AgentAvatarSvg r={activeAgent} size={48} />
              <div className="min-w-0">
                <div className="truncate text-[12px] font-bold text-white">{activeAgent.name} ({activeAgent.age})</div>
                <div className="truncate font-mono text-[8.5px] text-[#2a3fb8]">{activeAgent.house_no}</div>
                <div className="truncate text-[9.5px] text-[#1b2559]/75">{activeAgent.job || activeAgent.role}</div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#e8503a]/45 bg-[#e8503a]/10 p-3 text-[10px]">
              <div>
                <div className="font-mono text-[8px] font-bold text-[#b8321f]">THINKING RIGHT NOW</div>
                <div className="mt-0.5 italic text-[#1b2559]">
                  {activeThought ? `“${activeThought.quote}”` : "Click below to trigger a real live LLM thought for this citizen."}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2 font-mono text-[8.5px]">
                <div>
                  <div className="text-[#1b2559]/50">STEP TAKEN</div>
                  <div className="font-bold text-[#2a3fb8]">{activeThought?.action || activeAgent.status}</div>
                </div>
                <div>
                  <div className="text-[#1b2559]/50">REPORTED?</div>
                  <div className={activeThought?.reported ? "font-bold text-[#b8321f]" : "font-bold text-[#12795d]"}>
                    {activeThought?.reported ? "YES → COMM_001" : "NOT YET"}
                  </div>
                </div>
              </div>
              <div className="border-t border-white/10 pt-2">
                <div className="font-mono text-[8px] font-bold text-[#5d6896]">WHY</div>
                <div className="mt-0.5 text-[#1b2559]/80">
                  {activeAgent.thinking_profile}
                </div>
              </div>
              {activeThought && (
                <div className="font-mono text-[7.5px] text-[#12795d]">
                  Source: {activeThought.provider}
                  {activeThought.memory_reads !== undefined ? ` · read ${activeThought.memory_reads} memories` : ""}
                </div>
              )}
            </div>

            <button
              disabled={thinkingBusy}
              onClick={() => onAskAgentThink(activeAgent.id)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2f4bd8] py-2 font-mono text-[10px] font-extrabold text-[#ffffff] shadow hover:bg-[#4d66e6] disabled:opacity-50"
            >
              <Brain className="h-3.5 w-3.5" /> {thinkingBusy ? "THINKING LIVE..." : `ASK ${activeAgent.name.split(" ")[0].toUpperCase()} TO THINK NOW (LLM)`}
            </button>
          </div>
        )}

        {/* SCENE 3: SOS REPORT -> PARENT AI COMMAND */}
        {scene === 3 && activeAgent && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold text-[#b8321f]">
              <Radio className="h-3.5 w-3.5" /> LIVE ESCALATION TO PARENT AI
            </div>
            <p className="text-[10.5px] leading-snug text-[#1b2559]/80">
              Look at the <b>curved SOS signal arc</b> firing from <b>{activeAgent.name}</b> straight into <b>COMM_001 (Ward 130 Parent AI)</b>!
            </p>
            <div className="rounded-xl border border-[#2f4bd8]/45 bg-black/30 p-3 font-mono text-[9px] space-y-1.5">
              <div className="flex justify-between"><span className="text-[#1b2559]/55">Sender</span><b className="text-white">{activeAgent.id} · {activeAgent.name}</b></div>
              <div className="flex justify-between"><span className="text-[#1b2559]/55">Receiver</span><b className="text-[#2a3fb8]">COMM_001 · Parent AI</b></div>
              <div className="flex justify-between"><span className="text-[#1b2559]/55">Step Taken</span><b className="text-[#b8321f]">{activeThought?.action || "SOS_REPORT"}</b></div>
              <div className="flex justify-between"><span className="text-[#1b2559]/55">Delay Logged</span><b>+{activeAgent.delay_min.toFixed(1)} min</b></div>
            </div>
            <div className="rounded-xl border border-[#1f9e7a]/40 bg-[#1f9e7a]/10 p-2.5 text-[10px] text-[#1b2559]/80">
              Next, Parent AI combines this with real SQLite <code>EVT_####</code> records and scores candidate redesigns using our <b>trained scikit-learn RandomForest model</b>!
            </div>
          </div>
        )}

        {/* SCENE 4: REAL TRAINED ML REDESIGN RANKER + PARENT COUNCIL */}
        {scene === 4 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-mono text-[9px] font-bold text-[#12795d]">
                <Cpu className="h-3.5 w-3.5" /> TRAINED ML REDESIGN RANKER
              </span>
              <button
                disabled={mlBusy}
                onClick={retrainMl}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[8px] font-bold text-[#2a3fb8] hover:border-[#2f4bd8]"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${mlBusy ? "animate-spin" : ""}`} /> {mlBusy ? "Training..." : "Re-Train"}
              </button>
            </div>

            {mlMetrics && (
              <div className="rounded-xl border border-white/10 bg-black/30 p-2.5 font-mono text-[8.5px] space-y-1">
                <div className="font-bold text-white">{mlMetrics.algorithm}</div>
                <div className="grid grid-cols-2 gap-1 text-[#1b2559]/80">
                  <span>Samples: <b>{mlMetrics.n_samples}</b> ({mlMetrics.n_train}/{mlMetrics.n_test})</span>
                  <span>Time: <b>{mlMetrics.train_elapsed_ms}ms</b></span>
                  <span>Depth R²: <b className="text-[#12795d]">{mlMetrics.r2_depth}</b></span>
                  <span>MAE: <b>{mlMetrics.mae_depth_m}m</b></span>
                </div>
                <div className="pt-1 text-[7.5px] text-[#1b2559]/55">
                  Top features: {Object.entries(mlMetrics.feature_importances).slice(0, 3).map(([k, v]) => `${k} (${Math.round(v * 100)}%)`).join(", ")}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {ranked.map((opt, idx) => (
                <div
                  key={opt.option_id}
                  className={`rounded-xl border p-2 font-mono text-[8.5px] ${
                    idx === 0 ? "border-[#1f9e7a] bg-[#1f9e7a]/15" : "border-white/10 bg-white/5"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-white">
                    <span>#{idx + 1} · {opt.option_id.replace("opt_", "").toUpperCase()}</span>
                    <span className={idx === 0 ? "text-[#12795d]" : "text-[#2a3fb8]"}>Score {opt.ml_score}</span>
                  </div>
                  <div className="mt-0.5 text-[9px] text-[#1b2559]/75">
                    Pred depth <b>{opt.ml_pred_depth_m.toFixed(3)}m</b> · Pred disrupted <b>{opt.ml_pred_disrupted}</b> · CapEx {opt.capex_tier}
                  </div>
                </div>
              ))}
            </div>

            {mlMetrics && (
              <div className="rounded-lg bg-white/5 p-2 text-[8.5px] text-[#1b2559]/60">
                <b className="text-[#2a3fb8]">Honesty:</b> {mlMetrics.honesty_note}
              </div>
            )}

            <button
              onClick={onOpenAiCouncil}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2f4bd8] py-2 font-mono text-[10px] font-extrabold text-[#ffffff] shadow hover:bg-[#4d66e6]"
            >
              <Sparkles className="h-3.5 w-3.5" /> OPEN STEP-BY-STEP AI COUNCIL →
            </button>
          </div>
        )}

        {/* SCENE 5: APPROVED FIX & REPORT PROOF */}
        {scene === 5 && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold text-[#12795d]">
              <CheckCircle2 className="h-4 w-4" /> FINAL PROOF &amp; DOWNLOADABLE AUDIT
            </div>
            <p className="text-[11px] leading-snug text-[#1b2559]/85">
              {hasApprovedFix
                ? "Work order approved! Water smoothly receded, green citizen confirmations fired back to COMM_001, and a verified lesson was saved to SQLite RAG memory."
                : "Approve B1 / B2 / B3 inside the AI Council to watch the 3D fix morph live and capture BEFORE vs. AFTER proof."}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {!hasApprovedFix && (
                <button
                  onClick={onOpenAiCouncil}
                  className="rounded-xl bg-[#2f4bd8] py-2 font-mono text-[10px] font-extrabold text-[#ffffff]"
                >
                  Open AI Council to Approve Fix →
                </button>
              )}
              <button
                onClick={onOpenReports}
                className="rounded-xl border border-[#1f9e7a]/60 bg-[#1f9e7a]/20 py-2 font-mono text-[10px] font-bold text-[#12795d] hover:bg-[#1f9e7a]/30"
              >
                Open Side-by-Side Before/After Report →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer Nav */}
      <div className="flex items-center justify-between border-t border-white/10 px-3.5 py-2.5 font-mono text-[9.5px]">
        <button
          disabled={scene <= 1}
          onClick={() => onSceneChange(scene - 1)}
          className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[#1b2559] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <span className="text-[#1b2559]/55">Scene {scene}/5</span>
        <button
          disabled={scene >= 5}
          onClick={() => onSceneChange(scene + 1)}
          className="flex items-center gap-1 rounded-lg bg-[#2f4bd8] px-2.5 py-1 font-extrabold text-[#ffffff] disabled:opacity-40"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
};
