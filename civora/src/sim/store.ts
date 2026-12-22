import { useSyncExternalStore } from 'react';
import { INITIAL_STATE } from './data';
import type { Intervention, SimEvent, SimState, Status } from './types';

let state: SimState = INITIAL_STATE;
const listeners = new Set<() => void>();

const patch = (index: number, change: Partial<Intervention>): SimState => ({
  ...state,
  actions: state.actions.map((a, i) => (i === index ? { ...a, ...change } : a)),
});
const setStatus = (index: number, status: Status) => patch(index, { status });

function reduce(event: SimEvent): SimState {
  switch (event.type) {
    case 'agent_detected_issue': return { ...state, issue: { ...state.issue, ...event.issue } };
    case 'report_submitted': return { ...state, reports: [...state.reports, event.report] };
    case 'parent_ai_decision': return { ...state, actions: event.actions.map((a) => ({ ...a, status: 'proposed' })) };
    case 'intervention_assigned': return patch(event.index, event.who ? { status: 'assigned', who: event.who } : { status: 'assigned' });
    case 'intervention_completed': return setStatus(event.index, 'completed');
    case 'intervention_verified': return setStatus(event.index, 'verified');
  }
}

/** The single entry point for your orchestrator (WebSocket, SSE, polling). */
export function emit(event: SimEvent) {
  state = reduce(event);
  listeners.forEach((l) => l());
}
export const getSim = () => state;
export const isVerified = (s: SimState) => s.actions.length > 0 && s.actions.every((a) => a.status === 'verified');
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useSim = () => useSyncExternalStore(subscribe, getSim);

if (typeof window !== 'undefined') Object.assign(window, { civora: { emit } });
