import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Brain,
  Briefcase,
  Clock,
  Compass,
  Cpu,
  Database,
  Home,
  MessageSquare,
  Radio,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { AgentAvatarSvg } from "./AgentAvatarSvg";
import type { LifeLogEntry } from "./LifeFeedDrawer";
import type { MPResident, TimeKey, WeatherKey } from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

type FilterKey = "all" | "vulnerable" | "emergency" | "disrupted";

interface Props {
  open: boolean;
  onClose: () => void;
  residents: MPResident[];
  initialResidentId?: string | null;
  weather: WeatherKey;
  timeOfDay: TimeKey;
  activeDesignId: string;
  onFocusResident3D: (r: MPResident) => void;
  onLifeUpdated?: () => void;
}

const VULNERABLE_MOBILITY = new Set(["child_assisted", "slow_cane", "wheelchair_or_slow", "maternal_priority", "standard_senior"]);

export const ResidentsDrawer: React.FC<Props> = ({
  open,
  onClose,
  residents,
  initialResidentId,
  weather,
  timeOfDay,
  activeDesignId,
  onFocusResident3D,
  onLifeUpdated,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selectedId, setSelectedId] = useState<string>("R-004");
  const [memories, setMemories] = useState<LifeLogEntry[]>([]);
  const [activity, setActivity] = useState("");
  const [busyThink, setBusyThink] = useState(false);
  const [voiceLine, setVoiceLine] = useState<{ text: string; provider: string } | null>(null);
  const [busyVoice, setBusyVoice] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialResidentId) {
      setSelectedId(initialResidentId);
    }
  }, [open, initialResidentId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return residents.filter((r) => {
      if (filter === "vulnerable" && !VULNERABLE_MOBILITY.has(r.mobility)) return false;
      if (filter === "emergency" && r.mobility !== "emergency_vehicle" && r.id !== "R-008" && r.id !== "R-012") return false;
      if (filter === "disrupted" && r.status === "CLEAR") return false;
      if (!q) return true;
      return [r.id, r.name, r.house_no, r.job, r.role, r.lifestyle, r.household]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [residents, query, filter]);

  const activeRes = useMemo(
    () => residents.find((r) => r.id === selectedId) || filtered[0] || residents[0],
    [residents, selectedId, filtered]
  );

  useEffect(() => {
    if (!activeRes) return;
    setVoiceLine(null);
    setErr(null);
    const defaultAct =
      activeRes.id === "R-004"
        ? "Going to a friend's evening party at Parkside Cafe via usual Central Blvd"
        : activeRes.id === "R-010"
        ? "Responding to urgent emergency dispatch along ROAD_005 to Eastgate Homes"
        : activeRes.destination_label
        ? `Traveling to ${activeRes.destination_label}`
        : "Daily neighborhood commute";
    setActivity(defaultAct);
  }, [activeRes?.id]);

  async function loadMemories(rid: string) {
    try {
      const r = await fetch(`${API}/life/log?resident_id=${encodeURIComponent(rid)}&limit=12`);
      const d = await r.json();
      setMemories(d.entries || []);
    } catch {
      setMemories([]);
    }
  }

  useEffect(() => {
    if (open && activeRes) {
      loadMemories(activeRes.id);
    }
  }, [open, activeRes?.id]);

  async function askResidentToThink() {
    if (!activeRes) return;
    setBusyThink(true);
    setErr(null);
    try {
      const nextDay = (memories.reduce((m, x) => Math.max(m, x.sim_day), 0) || 0) + 1;
      const r = await fetch(`${API}/life/decide-one`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resident_id: activeRes.id,
          sim_day: nextDay,
          time_label: timeOfDay === "evening" ? "19:30" : timeOfDay === "night" ? "22:30" : timeOfDay === "midday" ? "13:15" : "08:42",
          weather,
          design_id: activeDesignId,
          activity: activity || `Daily trip as ${activeRes.job || activeRes.role}`,
          time_of_day: timeOfDay,
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await loadMemories(activeRes.id);
      onLifeUpdated?.();
    } catch (e: any) {
      setErr(`LLM request failed: ${e.message}`);
    } finally {
      setBusyThink(false);
    }
  }

  async function hearVoice() {
    if (!activeRes) return;
    setBusyVoice(true);
    try {
      const r = await fetch(`${API}/masterplan/resident-voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resident_name: activeRes.name,
          resident_role: activeRes.job || activeRes.role,
          age: activeRes.age,
          incident_headline: `${activeRes.status} heading to ${activeRes.destination_label || activeRes.destination}`,
          delay_min: activeRes.delay_min,
          weather,
          time_of_day: timeOfDay,
          design_id: activeDesignId,
        }),
      });
      const d = await r.json();
      setVoiceLine({ text: d.quote, provider: d.provider });
    } catch {
      setVoiceLine({ text: "Could not reach voice endpoint.", provider: "offline" });
    } finally {
      setBusyVoice(false);
    }
  }

  if (!open || !activeRes) return null;

  const riskLevel = activeRes.risk_tolerance || "MEDIUM";
  const riskPct = riskLevel === "HIGH" ? "85%" : riskLevel === "MEDIUM" ? "52%" : "22%";
  const riskColor = riskLevel === "HIGH" ? "#1f9e7a" : riskLevel === "MEDIUM" ? "#2f4bd8" : "#d9432e";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md">
      <div className="flex h-[84vh] w-[1120px] max-w-[97vw] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#ffffff]/90 shadow-[0_32px_120px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
        {/* Top Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.22em] text-[#2f4bd8]">
              <Users className="h-3.5 w-3.5" /> SYNTHETIC CITIZEN REGISTRY & COGNITIVE PROFILES
            </div>
            <h2 className="mt-0.5 text-base font-bold tracking-tight text-white">
              All {residents.length} Living City Agents — Homes, Jobs, Lifestyles & Independent Thinking
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-[#1b2559]/75 hover:bg-white/10 hover:text-white"
            aria-label="Close Citizens Registry"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two-Pane Split */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* LEFT: Searchable Citizen Directory */}
          <div className="flex w-full shrink-0 flex-col border-b border-white/10 bg-black/20 md:w-[340px] md:border-b-0 md:border-r">
            <div className="space-y-2 border-b border-white/10 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#1b2559]/45" />
                <input
                  id="citizen-search"
                  name="citizen-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, house no, job, lifestyle..."
                  className="w-full rounded-xl border border-white/15 bg-[#ffffff]/90 py-1.5 pl-8 pr-2.5 text-[11px] text-white outline-none focus:border-[#2f4bd8]"
                />
              </div>
              <div className="flex flex-wrap gap-1 font-mono text-[8.5px]">
                {(
                  [
                    ["all", `All (${residents.length})`],
                    ["vulnerable", "Vulnerable"],
                    ["emergency", "Health/EMS"],
                    ["disrupted", "Disrupted Now"],
                  ] as Array<[FilterKey, string]>
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setFilter(k)}
                    className={`rounded-full border px-2 py-0.5 font-bold transition ${
                      filter === k
                        ? "border-[#2f4bd8]/70 bg-[#2f4bd8]/20 text-[#2a3fb8]"
                        : "border-white/10 bg-white/5 text-[#1b2559]/70 hover:text-white"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {filtered.map((r) => {
                const isSel = r.id === activeRes.id;
                const statusColor =
                  r.status === "CUT_OFF"
                    ? "bg-[#e8503a]/25 text-[#b8321f]"
                    : r.status === "REROUTED"
                    ? "bg-[#2f4bd8]/20 text-[#2a3fb8]"
                    : "bg-[#1f9e7a]/20 text-[#12795d]";
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      isSel
                        ? "border-[#2f4bd8]/80 bg-[#2f4bd8]/15 shadow-lg"
                        : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AgentAvatarSvg r={r} size={38} />
                        <div className="min-w-0">
                          <div className="truncate text-[11.5px] font-bold text-white">
                            {r.name} <span className="font-normal text-[#1b2559]/55">({r.age})</span>
                          </div>
                          <div className="truncate font-mono text-[8.5px] text-[#1b2559]/60">
                            {r.id} · {r.house_no || r.household}
                          </div>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[7.5px] font-bold ${statusColor}`}>
                        {r.status}
                      </span>
                    </div>
                    <div className="mt-1.5 truncate text-[10px] text-[#1b2559]/80">
                      {r.job || r.role}
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[8px]">
                      <span className="rounded bg-black/30 px-1.5 py-0.5 text-[#2a3fb8]/90">
                        {r.lifestyle || r.role}
                      </span>
                      <span className="text-[#1b2559]/45">{r.risk_tolerance || "MED"} risk</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Full Agent Profile + Independent Mind Architecture + Live Memory */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Hero Identity Card */}
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 p-4">
              <div className="flex items-start gap-3.5">
                <AgentAvatarSvg r={activeRes} size={64} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-white">{activeRes.name}</h3>
                    <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[9px] text-[#1b2559]">
                      {activeRes.id} · Age {activeRes.age}
                    </span>
                    <span className="rounded-full border border-[#2f4bd8]/50 bg-[#2f4bd8]/20 px-2 py-0.5 font-mono text-[9px] font-bold text-[#2a3fb8]">
                      {activeRes.lifestyle || activeRes.role}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#1b2559]/80">
                    <span className="flex items-center gap-1">
                      <Home className="h-3.5 w-3.5 text-[#2f4bd8]" />
                      <b>{activeRes.house_no || activeRes.household}</b>
                      <span className="font-mono text-[9px] text-[#1b2559]/45">({activeRes.household})</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-[#12795d]" />
                      {activeRes.job || activeRes.role}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onFocusResident3D(activeRes);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[9.5px] font-bold text-white hover:bg-white/20"
                >
                  <Compass className="h-3.5 w-3.5 text-[#2f4bd8]" /> Focus in 3D
                </button>
                <button
                  disabled={busyVoice}
                  onClick={hearVoice}
                  className="flex items-center gap-1.5 rounded-xl border border-[#2f4bd8]/50 bg-[#2f4bd8]/15 px-3 py-1.5 font-mono text-[9.5px] font-bold text-[#2a3fb8] hover:bg-[#2f4bd8]/25"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> {busyVoice ? "..." : "Voice"}
                </button>
              </div>
            </div>

            {voiceLine && (
              <div className="rounded-xl border border-[#2f4bd8]/45 bg-[#2f4bd8]/10 px-4 py-2 text-[11.5px] italic text-[#1b2559]">
                “{voiceLine.text}” <span className="ml-2 not-italic font-mono text-[8.5px] text-[#1b2559]/55">via {voiceLine.provider}</span>
              </div>
            )}

            {/* Routine + Mobility Strip */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-black/25 p-3 md:col-span-2">
                <div className="flex items-center gap-1.5 font-mono text-[8.5px] font-bold tracking-wider text-[#2f4bd8]">
                  <Clock className="h-3 w-3" /> DAILY LIFESTYLE ROUTINE
                </div>
                <div className="mt-1.5 text-[11px] leading-relaxed text-[#1b2559]">
                  {activeRes.daily_routine || `Home (${activeRes.origin}) → ${activeRes.destination_label || activeRes.destination}`}
                </div>
                <div className="mt-1 font-mono text-[9px] text-[#1b2559]/55">
                  Current Trip: {activeRes.origin} → {activeRes.destination_label || activeRes.destination} ({activeRes.travel_min.toFixed(1)} min · +{activeRes.delay_min.toFixed(1)}m delay)
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[8.5px] font-bold tracking-wider text-[#12795d]">
                  <Activity className="h-3 w-3" /> MOBILITY & PACE
                </div>
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {activeRes.walk_speed_mps.toFixed(2)} m/s
                </div>
                <div className="font-mono text-[9px] uppercase text-[#1b2559]/60">
                  {activeRes.mobility.replace(/_/g, " ")} · {activeRes.mode}
                </div>
              </div>
            </div>

            {/* HOW THIS AGENT INDEPENDENTLY THINKS */}
            <div className="rounded-2xl border border-[#1f9e7a]/40 bg-[#1f9e7a]/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#12795d]">
                  <Brain className="h-4 w-4" /> HOW {activeRes.name.toUpperCase()} INDEPENDENTLY THINKS
                </div>
                <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[8.5px] text-[#1b2559]/80">
                  Priority: <b>{activeRes.decision_priority || "Safety"}</b>
                </span>
              </div>

              <p className="mt-2 text-[11.5px] leading-relaxed text-[#1b2559]">
                {activeRes.thinking_profile || "Evaluates road flooding, lane clearance, and previous-day memories before selecting a route or escalating to Ward 130 Command."}
              </p>

              {/* Risk Tolerance Bar + Report Trigger */}
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl bg-black/25 p-2.5">
                  <div className="flex items-center justify-between font-mono text-[8.5px]">
                    <span className="text-[#1b2559]/65">RISK TOLERANCE</span>
                    <span className="font-bold" style={{ color: riskColor }}>{riskLevel}</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: riskPct, backgroundColor: riskColor }}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-black/25 p-2.5">
                  <div className="flex items-center gap-1 font-mono text-[8.5px] text-[#b8321f]">
                    <ShieldAlert className="h-3 w-3" /> MUNICIPAL REPORT TRIGGER
                  </div>
                  <div className="mt-1 text-[10px] text-[#1b2559]/85">
                    {activeRes.report_threshold || "Flood depth ≥ 0.10m or blocked critical access"}
                  </div>
                </div>
              </div>

              {/* Transparent 3-Layer Cognition Pipeline */}
              <div className="mt-3 grid grid-cols-1 gap-2 font-mono text-[9px] md:grid-cols-3">
                <div className="rounded-lg border border-white/10 bg-black/30 p-2">
                  <div className="flex items-center gap-1 font-bold text-[#5d6896]"><Cpu className="h-3 w-3" /> 1. PHYSICS & GRAPH</div>
                  <div className="mt-0.5 text-[#1b2559]/65">NetworkX checks real water depth, width & clinic hours.</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/30 p-2">
                  <div className="flex items-center gap-1 font-bold text-[#2a3fb8]"><Database className="h-3 w-3" /> 2. SQLITE MEMORY</div>
                  <div className="mt-0.5 text-[#1b2559]/65">Reads past {memories.length} logged days for habitual contrast.</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/30 p-2">
                  <div className="flex items-center gap-1 font-bold text-[#12795d]"><Sparkles className="h-3 w-3" /> 3. LIVE LLM MIND</div>
                  <div className="mt-0.5 text-[#1b2559]/65">Groq → lazy Ollama decides route, mood & ticket.</div>
                </div>
              </div>
            </div>

            {/* Test Independent Thought Live */}
            <div className="rounded-2xl border border-white/15 bg-black/25 p-3.5">
              <div className="mb-2 font-mono text-[9px] font-bold tracking-wider text-[#2f4bd8]">
                TRIGGER AN INDEPENDENT LLM DECISION FOR {activeRes.name.split(" ")[0].toUpperCase()}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  id="agent-thought-activity"
                  name="agent-thought-activity"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="min-w-[240px] flex-1 rounded-xl border border-white/15 bg-[#ffffff]/90 px-3 py-1.5 text-[11px] text-white outline-none focus:border-[#2f4bd8]"
                  placeholder="Enter a scenario or activity..."
                />
                <button
                  disabled={busyThink}
                  onClick={askResidentToThink}
                  className="flex items-center gap-1.5 rounded-xl bg-[#2f4bd8] px-4 py-1.5 font-mono text-[10px] font-extrabold text-[#ffffff] shadow-lg transition hover:bg-[#4d66e6] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {busyThink ? "THINKING..." : "THINK NOW (LIVE LLM)"}
                </button>
              </div>
              {err && <div className="mt-2 font-mono text-[9.5px] text-[#b8321f]">{err}</div>}
            </div>

            {/* Agent's Personal SQLite Memory Log */}
            <div>
              <div className="mb-2 font-mono text-[9.5px] font-bold tracking-wider text-[#1b2559]/75">
                PERSISTENT MEMORY LOG ({memories.length} RECORDED THOUGHTS)
              </div>
              {memories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/5 p-4 text-center text-[10.5px] text-[#1b2559]/55">
                  No recorded decisions yet for {activeRes.name}. Click <b>THINK NOW (LIVE LLM)</b> above to generate their first real memory!
                </div>
              ) : (
                <div className="space-y-2">
                  {memories.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 text-[10.5px] ${
                        m.reported_to_parent
                          ? "border-[#e8503a]/50 bg-[#e8503a]/10"
                          : "border-white/10 bg-white/5"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[8.5px]">
                        <span className="text-[#1b2559]/80">
                          <b>D{m.sim_day} · {m.time_label}</b> · {m.weather} · {m.water_depth_m.toFixed(2)}m · <span className="text-[#2a3fb8]">{m.chosen_action}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {m.reported_to_parent && (
                            <span className="flex items-center gap-0.5 rounded bg-[#e8503a] px-1.5 py-0.5 text-[7.5px] font-bold text-[#fff]">
                              <Radio className="h-2.5 w-2.5" /> REPORTED
                            </span>
                          )}
                          <span className="text-[#1b2559]/45">{m.llm_provider}</span>
                        </div>
                      </div>
                      <div className="mt-1 text-[#1b2559]/75">{m.activity}</div>
                      <p className="mt-1 italic text-[#1b2559]">“{m.reason}”</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
