import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { emit, useSim } from '../sim/store';
import type { Status } from '../sim/types';
import LiveScene from '../three/LiveScene';

const NEXT: Partial<Record<Status, { label: string; type: 'intervention_assigned' | 'intervention_completed' | 'intervention_verified' }>> = {
  proposed: { label: 'Assign', type: 'intervention_assigned' },
  assigned: { label: 'Mark completed', type: 'intervention_completed' },
  completed: { label: 'Verify', type: 'intervention_verified' },
};

/** Starter dashboard. Replace with your own screens, or point VITE_DASHBOARD_URL at them. */
export default function Dashboard() {
  const { issue, reports, actions } = useSim();
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7 }} className="flex min-h-screen flex-col lg:h-screen lg:flex-row">
      <div className="relative h-[55vh] flex-1 bg-gradient-to-b from-[#16254e] to-[#7591c0] lg:h-auto">
        <LiveScene />
        <Link to="/" className="absolute left-5 top-5 font-brand text-sm font-extrabold tracking-[0.42em]">← CIVORA</Link>
      </div>
      <aside className="w-full space-y-3 overflow-y-auto p-5 lg:w-[420px]">
        <p className="kicker">Scripted replay · buttons simulate events</p>
        <div className="glass p-4">
          <h2 className="font-brand text-xl font-light">{issue.title}</h2>
          <p className="font-mono text-xs text-alert">{issue.location} · {issue.depth.toFixed(2)} m</p>
        </div>
        <h3 className="kicker pt-2">Reports</h3>
        {reports.map((r, i) => (
          <div key={i} className="glass p-4 text-sm">
            <b>{r.agent}</b> <span className="font-mono text-xs text-dawn">{r.action}</span>
            <p className="mt-1 text-mist">{r.text}</p>
            <p className="mt-1 font-mono text-[10px] text-mist">{r.meta}</p>
          </div>
        ))}
        <h3 className="kicker pt-2">Interventions (sample)</h3>
        {actions.map((a, i) => {
          const next = NEXT[a.status];
          return (
            <div key={i} className="glass flex items-center justify-between gap-3 p-4 text-sm">
              <div><b>{a.title}</b><p className="font-mono text-[10px] uppercase text-mist">{a.who} · {a.status}</p></div>
              {next && <button type="button" onClick={() => emit({ type: next.type, index: i })} className="rounded-full border border-white/30 px-3 py-1.5 text-xs">{next.label}</button>}
            </div>
          );
        })}
      </aside>
    </motion.div>
  );
}
