import React from "react";
import { User, X } from "lucide-react";
import { useCityStore } from "../store/useCityStore";

const STATE_LABELS = ["At Home", "Traveling", "At Activity", "In Queue", "FAILED / BLOCKED"];

export const AgentInspector: React.FC = () => {
  const selected = useCityStore((s) => s.selectedAgent);
  const clear = useCityStore((s) => s.clearSelectedAgent);
  if (!selected) return null;

  return (
    <div className="absolute left-2.5 top-[68px] z-20 w-[275px] rounded-xl border border-slate-700 bg-slate-900/95 p-3 text-[11px] shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-teal-700">
          <User className="h-3.5 w-3.5" /> {selected.agentId}
        </div>
        <button onClick={clear} className="rounded p-0.5 text-slate-600 hover:bg-slate-800 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-1 text-slate-600">
        Role: <b className="text-white">{selected.role}</b> •{" "}
        <span className={selected.state === 4 ? "font-bold text-red-700" : "text-emerald-700"}>
          {STATE_LABELS[selected.state] || "Active"}
        </span>
      </div>
      <div className="mt-2 font-semibold text-slate-600">SQLite Logged Trip History</div>
      <div className="mt-1 max-h-48 space-y-1.5 overflow-y-auto">
        {selected.loading ? (
          <div className="text-slate-500">Loading trips...</div>
        ) : selected.events.length === 0 ? (
          <div className="text-slate-500">No trips recorded for this slot.</div>
        ) : (
          selected.events.map((ev) => (
            <div
              key={ev.id}
              className={`rounded border-l-2 bg-slate-800/80 p-1.5 text-[10.5px] ${
                ev.failed ? "border-red-500" : "border-emerald-500"
              }`}
            >
              <div className="font-semibold text-slate-600">
                Day {ev.sim_day}: {ev.activity} → {ev.dest_poi_id || "NONE"}
              </div>
              <div className="text-slate-600">
                {ev.mode} • {ev.travel_min}m + {ev.wait_min}m wait •{" "}
                <span className={ev.failed ? "text-red-700" : "text-emerald-700"}>{ev.reason}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
