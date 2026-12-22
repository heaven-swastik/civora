import React, { useEffect, useState } from "react";
import { Database, Map as MapIcon, X } from "lucide-react";
import { CityMap3D } from "../components/CityMap3D";
import { api } from "../api/client";
import { useCityStore } from "../store/useCityStore";
import type { PlannerMemoryResponse } from "../types/contract";

interface Props {
  open: boolean;
  onClose: () => void;
}

export const OsmContextDrawer: React.FC<Props> = ({ open, onClose }) => {
  const booted = useCityStore((s) => s.booted);
  const bootstrap = useCityStore((s) => s.bootstrap);
  const simResult = useCityStore((s) => s.simResult);
  const [memory, setMemory] = useState<PlannerMemoryResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!booted) bootstrap();
    api.plannerMemory().then(setMemory).catch(() => {});
  }, [open, booted, bootstrap]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-[780px] flex-col border-l border-[#1b2559]/20 bg-[#ffffff] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1b2559]/15 px-4 py-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10.5px] font-bold tracking-[0.18em] text-[#2f4bd8]">
              <MapIcon className="h-3.5 w-3.5" /> BEHALA WARD 130 OSM CONTEXT
            </div>
            <div className="mt-0.5 text-[11px] text-[#1b2559]/70">
              Real OpenStreetMap street graph (1,842 nodes · 1,894 edges · 11 GIS facilities) · E2SFCA &amp; 500-agent verification
            </div>
          </div>
          <button onClick={onClose} className="rounded border border-[#1b2559]/20 p-1 text-[#1b2559]/70 hover:text-white" aria-label="Close OSM Context">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative h-[58%] w-full border-b border-[#1b2559]/15">
          <CityMap3D frameIndex={0} />
          <div className="pointer-events-none absolute left-3 top-3 rounded border border-[#1b2559]/20 bg-[#ffffff]/90 px-2.5 py-1 font-mono text-[9.5px] text-[#1b2559]">
            ● behala_parcel_01 anchored near Diamond Harbour Rd (22.4872°N, 88.3136°E)
            {simResult && ` · QA: ${simResult.qa_status}`}
          </div>
        </div>

        {/* Planner Memory Ledger */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#12795d]">
              <Database className="h-3.5 w-3.5" /> PLANNER EPISODIC MEMORY (planner_lessons · SQLite)
            </div>
            {memory && (
              <span className="font-mono text-[9.5px] text-[#1b2559]/65">
                {memory.guidelines_count} Rules · {memory.simulated_lessons_count} Learned · {memory.human_feedback_count} Human
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {(memory?.lessons || []).slice(0, 12).map((l) => (
              <div key={l.id} className="rounded border border-[#1b2559]/12 bg-[#ffffff] p-2.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1b2559]">L{l.id}: {l.title}</span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-bold ${l.source === "SIMULATED_LESSON" ? "bg-[#1f9e7a]/25 text-[#12795d]" : "bg-[#1b2559]/10 text-[#2a3fb8]"}`}>
                    {l.source === "SIMULATED_LESSON" ? "LEARNED" : l.source}
                  </span>
                </div>
                <div className="mt-0.5 text-[#1b2559]/65">{l.lesson_text}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
