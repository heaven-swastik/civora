import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { AGENTS } from '../sim/data';
import { isVerified, useSim } from '../sim/store';
import { focusedAgent, useStory } from '../shared/story';
import { Card, Heading, Panel } from './Panel';
import CtaButton from './CtaButton';

const fade = { initial: { opacity: 0, y: 30 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -20 }, transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number] } };
const between = (a: number, b: number) => (s: number) => s >= a && s < b;

export default function Scenes({ onAgent, onEnter }: { onAgent: (index: number) => void; onEnter: () => void }) {
  const { issue, reports, actions } = useSim();
  const verified = isVerified({ issue, reports, actions });
  const depth = issue.depth.toFixed(2);
  const agent = AGENTS[useStory((s) => focusedAgent(s - 3))];
  const explore = useStory((s) => (s < 5.02 || s >= 5.9 ? 0 : s > 5.68 ? 4 : s > 5.56 ? 3 : s > 5.42 ? 2 : 1));
  const count = (...st: string[]) => actions.filter((a) => st.includes(a.status)).length;

  return (
    <>
      <AnimatePresence>
        {useStory(between(3.02, 3.9)) && (
          <motion.div key={`ghost-${agent.name}`} initial={{ opacity: 0, x: '12vw' }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number] }}
            className="pointer-events-none fixed inset-x-0 top-[12vh] z-[1] whitespace-nowrap text-center font-brand text-[22vw] font-bold uppercase leading-none tracking-[-0.05em] text-transparent [-webkit-text-stroke:1.5px_rgba(214,224,255,.34)] md:text-[13vw]">
            {agent.name.split(' ')[0]}
          </motion.div>
        )}
        {useStory((s) => s < 0.45) && (
          <motion.div key="hero" {...fade} className="pointer-events-none fixed inset-0 z-20 flex select-none flex-col justify-end bg-gradient-to-t from-night/80 via-transparent via-45% to-transparent px-[5vw] pb-[5vh] md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-brand text-2xl font-light tracking-[-0.03em] md:text-[40px]">The city that notices.</h2>
              <p className="mt-2 max-w-md text-[15px] text-ink/85">Residents move, watch and report. One Parent AI turns what they see into action.</p>
              <div className="mt-4 flex flex-wrap gap-2 font-mono text-[11px]">
                {['6 resident agents', '1 Parent AI', 'Behala Ward 130'].map((chip) => <span key={chip} className="rounded-full border border-white/30 bg-night/30 px-3 py-1.5">{chip}</span>)}
              </div>
            </div>
            <div className="mt-4 md:text-right">
              <div className="flex flex-wrap gap-3 md:justify-end">
                <button type="button" onClick={onEnter} className="pointer-events-auto rounded-full border border-white/40 px-5 py-3 font-brand text-[11px] uppercase tracking-[0.14em] transition-transform hover:scale-105">Enter the city ↓</button>
                <CtaButton />
              </div>
              <p className="kicker mt-3">Drag to turn · tap a resident</p>
            </div>
          </motion.div>
        )}
        {useStory(between(0.6, 1.02)) && (
          <motion.h2 key="rose" {...fade} className="headline fixed inset-x-0 top-[38vh] z-20 text-center italic">Then the water rose.</motion.h2>
        )}
        {useStory(between(3.02, 3.9)) && (
          <motion.div key="team" {...fade} className="pointer-events-none fixed inset-0 z-20">
            <div className="absolute left-[5vw] top-[13vh]"><p className="kicker mb-3">The team</p><h2 className="headline">Intelligence, <br className="hidden md:block" />deployed.</h2></div>
            <div className="absolute bottom-[5vh] left-[5vw] w-[min(470px,90vw)]">
              <AnimatePresence mode="wait">
                <motion.div key={agent.name} initial={{ opacity: 0, rotateY: -35, x: -40 }} animate={{ opacity: 1, rotateY: 0, x: 0 }} exit={{ opacity: 0, rotateY: 25, x: 30 }} transition={{ duration: 0.4 }} style={{ transformPerspective: 900 }}>
                  <p className="kicker">Resident agent {AGENTS.indexOf(agent) + 1} of {AGENTS.length}</p>
                  <h3 className="font-brand text-[clamp(34px,4.6vw,72px)] font-medium leading-[1.05] tracking-[-0.04em]">{agent.name}</h3>
                  <dl className="glass mt-3 grid grid-cols-[96px_1fr] gap-x-3 gap-y-1 border-l-[3px] p-4 text-xs" style={{ borderLeftColor: agent.shirt }}>
                    <dt className="text-mist">Role</dt><dd>Citizen agent: observes, decides, reports</dd>
                    <dt className="text-mist">In this run</dt><dd>{agent.seen}</dd>
                    <dt className="text-mist">Personality*</dt><dd>{agent.persona}</dd>
                    <dt className="text-mist">Routine*</dt><dd>{agent.routine}</dd>
                    <dd className="col-span-2 mt-1 text-mist">*Sample profile text until your agent config is connected.</dd>
                  </dl>
                </motion.div>
              </AnimatePresence>
              <div className="pointer-events-auto mt-3 flex flex-wrap gap-1.5">
                {AGENTS.map((a, i) => (
                  <button key={a.name} type="button" onClick={() => onAgent(i)} className={`rounded-full border border-white/20 px-3 py-1.5 text-xs transition-colors ${a === agent ? 'bg-white text-night' : 'bg-night/50'}`}>{a.name}</button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
        {useStory(between(9.1, 10)) && (
          <motion.div key="final" {...fade} className="fixed inset-0 z-20 flex flex-col items-center justify-between px-[5vw] pb-[4vh] pt-[10vh] text-center">
            <div className="flex flex-col items-center">
              <h2 className="max-w-[20ch] font-brand text-[clamp(28px,3.8vw,64px)] font-light leading-[1.1] tracking-[-0.035em]">A city that doesn’t wait to be fixed.</h2>
              <p className="mt-4 text-sm">Autonomous intelligence. Collective decisions. Continuously evolving cities.</p>
              <p className="kicker mt-3">{verified ? 'Verified outcome' : 'The calm city shown is a simulated outcome, not a verified one'}</p>
              <div className="mt-6"><CtaButton /></div>
            </div>
            <div className="grid w-full grid-cols-3 gap-2 text-left md:grid-cols-5">
              {[[1, 'Issues detected'], [actions.length, 'Interventions proposed (sample)'], [count('completed', 'verified'), 'Actions completed'], [count('verified'), 'Actions verified'], [verified ? 0 : 1, 'Unresolved problems']].map(([n, label]) => (
                <div key={label} className="glass px-3 py-3 text-xs text-mist"><b className="block font-brand text-3xl font-medium text-ink">{n}</b>{label}</div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Panel show={useStory(between(1.02, 2.82))}>
        <Heading kicker="Problems emerge">One junction, three consequences.</Heading>
        <Card tag="Detected" tone="alert" title={`Waterlogging · ${depth} m`}>{issue.location}. Water stands across the crossing. The run shown gives no severity score.</Card>
        <Card tag="On the map" tone="alert" title="Road connectivity">The direct route runs through the flood. A green detour goes around it.</Card>
        <Card tag="On the map" tone="dawn" title="Emergency access">Ambulance AMB-01 is near the flooded crossing and needs the detour.</Card>
        <Card tag="No data" tone="mist" title="Traffic and power">Nothing detected in this replay, so nothing is highlighted.</Card>
      </Panel>

      <Panel show={useStory(between(4.04, 4.92))} side="left">
        <Heading kicker="Deployment">Into the streets.</Heading>
        <Card tag="6 residents" tone="calm" title="Each one drops into a post">Every landing marks the spot they watch from.</Card>
      </Panel>

      <Panel show={explore > 0} side="left">
        <Heading kicker="Autonomous exploration">Someone walks up to it.</Heading>
        {explore >= 1 && <Card tag="1 · Approach" tone="dawn" title="Kamala Devi heads for the crossing">She stops at the water’s edge.</Card>}
        {explore >= 2 && <Card tag="2 · Inspect" tone="dawn" title="Reading the water">She looks over what is in front of her.</Card>}
        {explore >= 3 && <Card tag="3 · Detection" tone="alert" title={`${depth} m at ${issue.location}`}>The area turns red and a marker appears.</Card>}
        {explore >= 4 && <Card tag="4 · Report ready" tone="calm" title={reports[0]?.action ?? 'No report yet'}>{reports[0]?.text}</Card>}
      </Panel>

      <Panel show={useStory(between(6.02, 6.92))}>
        <Heading kicker="Report transmission">Signals travel up.</Heading>
        {reports.map((r, i) => (
          <Card key={i} tag="Report received" tone="alert" title={`${r.agent} · ${r.action}`}>“{r.text}” Location {issue.location}, depth {depth} m. {r.meta}</Card>
        ))}
      </Panel>

      <Panel show={useStory(between(7.02, 7.92))}>
        <Heading kicker="Parent AI">Weigh. Choose. Assign.</Heading>
        <Card tag="Consolidate" tone="calm" title={`${reports.length} report · 1 location`}>All evidence points to {issue.location}.</Card>
        {actions.map((a, i) => (
          <Card key={i} tag={a.status} tone={a.status === 'verified' ? 'calm' : 'dawn'} title={`${i + 1}. ${a.title}`}>Assigned to {a.who} · sample decision</Card>
        ))}
      </Panel>

      <Panel show={useStory(between(8.02, 8.92))} side="left">
        <Heading kicker="Reconstruction">{verified ? 'The ward recovers.' : 'A preview of recovery.'}</Heading>
        <Card tag={verified ? 'Verified' : 'Simulated · not verified'} tone={verified ? 'calm' : 'dawn'} title="Water drains, residents revisit">Red fades to blue-white as the level falls.</Card>
        <Card tag={verified ? 'Confirmed' : 'Awaiting'} tone={verified ? 'calm' : 'mist'} title="Verification">{verified ? 'Confirmed by the system.' : 'Nothing is marked complete until the system sends intervention_verified.'}</Card>
        <Link to="/dashboard" className="mt-3 inline-block text-sm underline underline-offset-4">Follow it in the dashboard →</Link>
      </Panel>
    </>
  );
}
