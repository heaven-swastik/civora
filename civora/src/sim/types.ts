export type Status = 'proposed' | 'assigned' | 'completed' | 'verified';

export interface Agent {
  name: string;
  shirt: string;
  hair: string;
  seen: string;
  persona: string;
  routine: string;
  post: [number, number];
}
export interface Issue { id: string; title: string; location: string; depth: number }
export interface Report { agent: string; action: string; text: string; meta: string }
export interface Intervention { title: string; who: string; status: Status }
export interface SimState { issue: Issue; reports: Report[]; actions: Intervention[] }

export type SimEvent =
  | { type: 'agent_detected_issue'; issue: Partial<Issue> }
  | { type: 'report_submitted'; report: Report }
  | { type: 'parent_ai_decision'; actions: Omit<Intervention, 'status'>[] }
  | { type: 'intervention_assigned'; index: number; who?: string }
  | { type: 'intervention_completed'; index: number }
  | { type: 'intervention_verified'; index: number };
