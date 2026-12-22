import React from "react";
import type { ApprovePayload, SimMetrics } from "./types";

const ROWS: Array<[keyof SimMetrics, string]> = [
  ["cut_off_residents", "People cut off"],
  ["rerouted_residents", "People forced to detour"],
  ["total_delay_min", "Total delay (min)"],
  ["flooded_junctions", "Flooded junctions"],
  ["peak_water_depth_m", "Deepest water (m)"],
];

export const ProofTable: React.FC<{ d: ApprovePayload; extreme: boolean; onToggle: () => void }> = ({ d, extreme, onToggle }) => {
  const after = (extreme ? d.extreme_storm_sim : d.approved_sim).metrics;
  const all = d.citizen_confirmations || [];
  const stuck = all.filter((c) => c.status !== "CONFIRMED");
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-600">
      <button className="mb-2 underline" onClick={onToggle}>
        {extreme ? "Showing heavier storm (128 mm/hr). Go back" : "Test against a heavier storm (128 mm/hr)"}
      </button>
      <table className="w-full">
        <thead><tr className="text-left text-slate-500"><th>Measure</th><th>Before</th><th>After{extreme ? " (heavier storm)" : ""}</th></tr></thead>
        <tbody>
          {ROWS.map(([k, label]) => (
            <tr key={k}><td>{label}</td><td>{String(d.baseline_sim.metrics[k])}</td><td className="font-bold text-white">{String(after[k])}</td></tr>
          ))}
        </tbody>
      </table>
      {extreme && <p className="text-slate-500">“Before” is the original storm, so this is not a like-for-like comparison.</p>}
      <h4 className="mt-3 font-bold text-white">What is still not fixed</h4>
      {stuck.map((c) => <p key={c.resident_id} className="text-red-700">{c.resident_name}: {c.confirmation_line}</p>)}
      {!stuck.length && <p>{all.length ? `All ${all.length} sampled residents report a fix. This is a sample, not the whole population.` : "No resident checks returned."}</p>}
      <p>{d.approved_option.tradeoffs.residual_risk_note}</p>
    </div>
  );
};
