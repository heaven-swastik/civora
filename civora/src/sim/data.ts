import type { Agent, SimState } from './types';

/** `seen` comes from the supplied screenshots. `persona` and `routine` are SAMPLE text. */
export const AGENTS: Agent[] = [
  { name: 'Kamala Devi', shirt: '#8d2fc4', hair: '#1c1412', seen: 'Reported water at JUNCTION_002 and chose DELAY_DEPARTURE.', persona: 'Cautious. Listens for warnings before stepping out.', routine: 'Morning errands on the main road.', post: [-3.6, 4.6] },
  { name: 'Priya', shirt: '#12927c', hair: '#b9b4ae', seen: 'Present in the run. No report in the data supplied.', persona: 'Patient, knows every shortcut.', routine: 'Walks the park edge daily.', post: [5.2, 7.5] },
  { name: 'Maya', shirt: '#e2603a', hair: '#241812', seen: 'Present in the run. No report in the data supplied.', persona: 'Quick and curious.', routine: 'Carries deliveries between blocks.', post: [-8.6, -3.4] },
  { name: 'Tapan', shirt: '#6f7a2a', hair: '#8d8781', seen: 'Present in the run. No report in the data supplied.', persona: 'Methodical. Checks drains and kerbs.', routine: 'Keeps to the eastern lane.', post: [9.2, -3.6] },
  { name: 'Meera', shirt: '#3f7d62', hair: '#d8d3cc', seen: 'Present in the run. No report in the data supplied.', persona: 'Neighbourly, passes news on.', routine: 'Evening visits across the ward.', post: [3.6, -8.2] },
  { name: 'Rohan', shirt: '#2b6f9e', hair: '#15110f', seen: 'Present in the run. No report in the data supplied.', persona: 'Restless commuter.', routine: 'Crosses the junction twice a day.', post: [-3.4, -9.5] },
];

/** Scripted replay. The three actions are SAMPLE decisions. */
export const INITIAL_STATE: SimState = {
  issue: { id: 'FLOOD-J002', title: 'Waterlogging', location: 'JUNCTION_002', depth: 0.29 },
  reports: [{ agent: 'Kamala Devi', action: 'DELAY_DEPARTURE', text: 'Water hit 0.29m at JUNCTION_002 — heard the warning and staying back.', meta: 'Wave 2 · ollama:qwen2.5:1.5b · 21005 ms' }],
  actions: [
    { title: 'Drain the junction', who: 'Tapan', status: 'proposed' },
    { title: 'Keep AMB-01 on the green detour', who: 'AMB-01', status: 'proposed' },
    { title: 'Warn residents to delay departure', who: 'Maya', status: 'proposed' },
  ],
};
