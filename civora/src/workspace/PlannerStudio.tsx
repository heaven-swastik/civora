import { useEffect, useMemo, useRef, useState } from "react";
import { CityScene } from "../city/CityScene";
import { plannerLife, type Issue, type Layer, type ModelDecision, type Observation, type PlannerLeg, type PlannerSession, type Score, type Slot } from "../city/plannerTypes";
import type { MasterplanData, SimSnapshot } from "../city/types";
import { clockLabel } from "../city/dailyLife";
import { api, money, pretty, type Runtime, type Weather } from "./api";
import preview from "../city/preview.json";
import { ReviewTools, RootSurvey } from "./ReviewTools";
import { FindingEvidence } from "./FindingEvidence";
import { TeamStudio } from "./TeamStudio";
import { AssurancePanel } from "./AssurancePanel";
import "./planner.css";
import "./mapStudio.css";

const layers: {id:Layer; label:string}[] = [
  {id:"residents",label:"Residents"},{id:"movement",label:"Journeys"},{id:"facilities",label:"Facilities"},
  {id:"issues",label:"Reported issues"},{id:"verified",label:"Verified issues"},{id:"accessibility",label:"Access"}
];
const steps=["City life","Reports","Investigate","Compare plans","Outcomes"];
const actionLabels:Record<string,string>={investigate:"Investigate the evidence",monitor:"Keep monitoring",prioritize:"Prioritize this issue",defer:"Defer for now",
  opt_b1_tactical:"Tactical relief",opt_b2_balanced:"Sponge park and access",opt_b3_heavy_grey:"Heavy civil works",accept:"Accept the evidence",
  revise:"Request revision",recommend:"Recommend the plan",custom:"Custom intervention"};
const actionLabel=(s:string)=>actionLabels[s] || pretty(s);
const roleNames:Record<string,string>={mobility:"Travel specialist",environment:"Street conditions specialist",equity:"Accessibility specialist",
  parent:"Parent AI",engineer:"Design specialist",auditor:"Review specialist",planner:"Planning advisor"};
const weatherLabels:Record<string,string>={clear:"Dry day",light_rain:"Light rain",monsoon:"Monsoon rain",extreme_storm:"Extreme storm"};
const changeLabel=(key:string)=>({width_m:"Road width",outflow_m3_per_min:"Drain capacity",storage_area_m2:"Storage area",
  infiltration_mm_hr:"Infiltration rate",clinic_hours:"Clinic hours",enabled:"Enabled",
  ped_allowed:"Pedestrian access",amb_allowed:"Ambulance access",open:"Clinic open"}[key] || pretty(key));
function changeValue(key:string,value:unknown){
  if(typeof value==="boolean")return value?"Yes":"No";
  if(key==="clinic_hours")return ({daytime:"Daytime",extended_20:"08:00–20:00","24x7":"24 hours"}[String(value)] || String(value));
  const units:Record<string,string>={width_m:" m",outflow_m3_per_min:" m³/min",storage_area_m2:" m²",infiltration_mm_hr:" mm/h"};
  return value==null?"Not set":String(value)+(typeof value==="number"?(units[key]||""):"");
}
const slotAt=(m:number):Slot=>m<660?"morning":m<960?"midday":m<1200?"evening":"night";
function describeFact(issue:Issue) {
  if(issue.kind==="availability") return "The local clinic is closed during this period. Residents must travel to an alternative.";
  if(issue.kind==="width") return `The lane is ${issue.facts.width_m} m wide. The simulated ambulance requires 3.2 m of clearance.`;
  if(issue.kind==="flood") return `The model estimates ${Math.round(Number(issue.facts.water_depth_m)*1000)} mm of water on this road. The affected journeys encounter a crossing limit.`;
  return "A closed road interrupts the affected journeys.";
}
function explainResponse(o:Observation){
  const response=o.impact==="Trip interrupted" ? "The trip stops here because no passable route was found." :
    o.kind==="availability" ? "The trip goes to the alternative hospital." : "The route continues along a passable detour.";
  if(o.kind==="width")return `The lane is ${o.facts.width_m} m wide. The ambulance needs 3.2 m. ${response}`;
  if(o.kind==="flood")return `The modeled water on the usual road is ${Math.round(Number(o.facts.water_depth_m)*1000)} mm. ${response}`;
  if(o.kind==="availability")return "The clinic is closed at departure. The trip goes to the alternative hospital.";
  return `The usual road is closed. ${response}`;
}
function detectionText(o:Observation){
  const d=o.detection;
  if(!d)return explainResponse(o);
  if(d.measurement!==undefined && d.limit!==undefined)
    return `${d.rule}. Modeled value · ${d.measurement} ${d.unit}. Reference limit · ${d.limit} ${d.unit}.`;
  return d.rule+".";
}
function activityText(life:ReturnType<typeof plannerLife>){
  if(!life)return "At home";
  if(life.moving)return "Travelling to "+life.destination;
  return life.activity==="At home" ? "At home" : life.activity==="Trip interrupted" ? "Trip interrupted" : "At "+life.destination;
}
function request<T>(path:string,body?:unknown){return api<T>("/planning"+path,body);}
const liveCityKey="civora-live-city-v2";
let bootPromise:Promise<{session:PlannerSession;minute:number}>|null=null;
function openLiveCity(){
  if(!bootPromise){
    bootPromise=(async()=>{
      const saved=localStorage.getItem(liveCityKey);
      const minute=Math.max(420,Math.min(1439,Number(localStorage.getItem(liveCityKey+"-time")) || 420));
      if(saved){
        try{return {session:await request<PlannerSession>(`/sessions/${saved}?minute=${minute}`),minute};}
        catch(e){if(!(e instanceof Error) || !e.message.includes("not found"))throw e;}
      }
      const session=await request<PlannerSession>("/sessions",{weather:"monsoon"});
      localStorage.setItem(liveCityKey,session.id);
      return {session,minute:420};
    })().finally(()=>{bootPromise=null;});
  }
  return bootPromise;
}

export function PlannerStudio({city,runtime,online,onRetry}:{city:MasterplanData|null;runtime:Runtime|null;online:boolean;onRetry:()=>void}) {
  const [session,setSession]=useState<PlannerSession|null>(null);
  const [scene,setScene]=useState<SimSnapshot>(preview.scene as unknown as SimSnapshot);
  const [weather,setWeather]=useState<Weather>("monsoon");
  const [step,setStep]=useState(0), [minute,setMinute]=useState(420);
  const [playing,setPlaying]=useState(false), [speed,setSpeed]=useState(.25);
  const [booting,setBooting]=useState(false), [bootRetry,setBootRetry]=useState(0), [day,setDay]=useState(1);
  const [returnMinute,setReturnMinute]=useState<number|null>(null);
  const [followId,setFollowId]=useState(""), [heldEncounter,setHeldEncounter]=useState<number|null>(null);
  const [tripComplete,setTripComplete]=useState(false);
  const seenEncounters=useRef(new Set<string>());
  const sessionRef=useRef(session);
  sessionRef.current=session;
  const [selected,setSelected]=useState<string>(""), [layer,setLayer]=useState<Layer>("residents");
  const [mode,setMode]=useState<"live"|"demo">("live");
  const [busy,setBusy]=useState(false), [error,setError]=useState("");
  const [plan,setPlan]=useState(""), [view,setView]=useState<"current"|"proposed">("current");
  const [filter,setFilter]=useState("All"), [query,setQuery]=useState("");
  const [score,setScore]=useState<Score|null>(null), [findings,setFindings]=useState<string[]>([]);
  const [note,setNote]=useState(""), [reset,setReset]=useState(0);
  const [activeInvestigation,setActiveInvestigation]=useState("");
  const [humanOverride,setHumanOverride]=useState(false);
  const [revision,setRevision]=useState("");
  const [showEvidence,setShowEvidence]=useState(false);
  const [decisionIndex,setDecisionIndex]=useState(0);
  const [findingPlaying,setFindingPlaying]=useState(false);
  const [sceneError,setSceneError]=useState("");
  const [sceneRetry,setSceneRetry]=useState(0);
  const [panelOpen,setPanelOpen]=useState(true);
  const [tool,setTool]=useState<"log"|"blind"|null>(null);
  const [teamOpen,setTeamOpen]=useState(false);
  const [directory,setDirectory]=useState(false), [residentQuery,setResidentQuery]=useState("");
  const [showNames,setShowNames]=useState(true), [observationId,setObservationId]=useState("");
  const [showActivities,setShowActivities]=useState(true);
  const [replayMinute,setReplayMinute]=useState<number|null>(null), [replaying,setReplaying]=useState(false);
  const [legs,setLegs]=useState<PlannerLeg[]|null>(null);
  useEffect(()=>{if(runtime && !runtime.installed)setMode("demo");},[runtime?.installed]);
  const minuteRef=useRef(minute);
  minuteRef.current=minute;
  const judge=new URLSearchParams(window.location.search).get("mode")==="judge";
  const issue=session?.issues.find(i=>i.id===selected);
  const resident=session?.residents.find(r=>r.id===selected);
  const investigation=(issue && step<2
    ? session?.investigations.filter(i=>i.issue_id===issue.id).at(-1)
    : session?.investigations.find(i=>i.id===activeInvestigation)
      || (issue ? session?.investigations.filter(i=>i.issue_id===issue.id).at(-1) : session?.investigations.at(-1)));
  const result=investigation?.result;
  const proposal=result?.proposals?.[plan || result.selected];
  const outcome=session?.history.filter(h=>h.investigation_id===investigation?.id && h.outcome).at(-1)?.outcome;
  const approvedHistory=session?.history.filter(h=>h.outcome) || [];
  const needsOverride=!!result && !!proposal && (proposal.id!==result.selected ||
    result.audit.action!=="accept" || result.recommendation.action!=="recommend");
  const slot=slotAt(minute);
  const displaySlot=issue && replayMinute!==null ? issue.slot : step>=2 && investigation ? session?.issues.find(i=>i.id===investigation.issue_id)?.slot || slot : slot;
  const visibleIssues=useMemo(()=>session?.issues.filter(i=>filter==="All" || i.severity===filter || i.status===filter || i.kind===filter) || [],[session,filter]);
  const currentObservation=session?.observations.filter(o=>o.resident_id===selected && o.minute<=minute).at(-1);
  const life=session && resident ? plannerLife(legs || session.legs,resident.id,minute) : undefined;
  const activeObservation=session?.observations.filter(o=>o.minute<=minute).at(-1);
  const names=useMemo(()=>Object.fromEntries((session?.residents || []).map(r=>[r.id,r.name])),[session?.residents]);
  const storyIssue=issue || (step===2 ? session?.issues.find(i=>i.id===investigation?.issue_id) : undefined);
  const observations=session?.observations.filter(o=>o.issue_id===storyIssue?.id) || [];
  const decisions:ModelDecision[]=result?.trace || (investigation?.events.filter(e=>e.kind==="decision").map(e=>e.data as ModelDecision) || []);
  const finding=decisions[decisionIndex];
  const observation=observations.find(o=>o.id===observationId) ||
    observations.find(o=>finding?.evidence_ids?.includes(o.id)) || observations[0];
  const encounterLeg=session?.legs.find(l=>l.observation_id===observation?.id);
  const mapMinute=replayMinute ?? minute;
  const encounterStage=replayMinute===null ? null : replayMinute < (observation?.minute ?? 0) ? "approach" :
    replayMinute >= (encounterLeg?.arrival ?? Infinity) ? "response" : "encounter";
  const followed=session?.residents.find(r=>r.id===followId);
  const followedLeg=(legs || session?.legs || []).filter(l=>l.resident_id===followId && l.start<=minute).at(-1);
  const nextFollowLeg=(session?.legs || []).find(l=>l.resident_id===followId && l.start>minute+.01);
  const followedObservation=session?.observations.filter(o=>o.resident_id===followId && o.minute<=minute+.01 &&
    (heldEncounter===null || Math.abs(o.minute-heldEncounter)<.01)).at(-1);
  const followLife=session && followId ? plannerLife(legs || session.legs,followId,minute) : undefined;
  const liveReports=(session?.observations || []).filter(o=>o.minute<=minute).slice().reverse().slice(0,6);
  const residentActivities=useMemo(()=>session ? session.residents.map(r=>({
    resident:r,life:plannerLife(session.legs,r.id,minute)
  })) : [],[session?.legs,session?.residents,minute]);
  useEffect(()=>{
    if(!replaying || !observation || !encounterLeg)return;
    const end=observation.minute;
    const increment=Math.max(.05,(end-encounterLeg.start)/70);
    const timer=window.setInterval(()=>setReplayMinute(m=>Math.min(end,(m ?? encounterLeg.start)+increment)),100);
    return ()=>window.clearInterval(timer);
  },[replaying,observation?.id,encounterLeg?.start]);
  useEffect(()=>{
    if(replaying && observation && replayMinute!==null && replayMinute>=observation.minute)setReplaying(false);
  },[replaying,replayMinute,observation?.id]);
  function replayEncounter(){
    if(!encounterLeg || !observation)return;
    setPlaying(false);setReplayMinute(encounterLeg.start);setReplaying(true);
  }
  function showEncounterStage(stage:"approach"|"encounter"|"response"){
    if(!encounterLeg || !observation)return;
    setPlaying(false);setReplaying(false);
    setReplayMinute(stage==="approach"?encounterLeg.start:stage==="encounter"?observation.minute:encounterLeg.arrival);
  }
  function clearReplay(){setReplaying(false);setReplayMinute(null);setObservationId("");}

  useEffect(()=>{
    if(!online)return;
    let live=true;
    const design=view==="proposed" && proposal ? proposal.id : "design_a";
    const fetchScene=session ? request<SimSnapshot>(`/sessions/${session.id}/scene?slot=${displaySlot}&design=${design}`) :
      api<SimSnapshot>("/masterplan/simulate",{weather,time_of_day:displaySlot});
    fetchScene
      .then(s=>{if(live){setScene(s);setSceneError("");}}).catch(e=>{if(live)setSceneError(e.message);});
    return ()=>{live=false;};
  },[session?.id,displaySlot,view,proposal?.id,weather,online,sceneRetry]);
  useEffect(()=>{
    if(!online || !sceneError)return;
    const timer=window.setTimeout(()=>setSceneRetry(v=>v+1),5000);
    return ()=>window.clearTimeout(timer);
  },[online,sceneError,sceneRetry]);
  useEffect(()=>{
    if(!session) {setLegs(null);return;}
    let live=true;
    if(view==="current" || !proposal) {setLegs(session.legs);return;}
    request<PlannerLeg[]>(`/sessions/${session.id}/journeys?design=${proposal.id}`).then(l=>{if(live)setLegs(l);})
      .catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[session?.id,view,proposal?.id]);
  useEffect(()=>{
    if(!playing || !online)return;
    let frame=0, last=performance.now(), cursor=minuteRef.current, rendered=last;
    const tick=(now:number)=>{
      const elapsed=Math.min(250,now-last);last=now;
      const leg=followId ? sessionRef.current?.legs.filter(l=>l.resident_id===followId && l.start<=cursor).at(-1) : undefined;
      const events=sessionRef.current?.encounter_schedule?.filter(e=>e.resident_id===followId && leg &&
        e.minute>=leg.start && e.minute<=leg.arrival) || [];
      const previous=events.filter(e=>e.minute<=cursor && seenEncounters.current.has(e.resident_id+":"+e.minute)).at(-1);
      const boundary=events.find(e=>e.minute>cursor && !seenEncounters.current.has(e.resident_id+":"+e.minute))?.minute ?? leg?.arrival;
      // Give each approach and response at least twelve seconds at normal speed.
      const pace=followId && leg && boundary!==undefined && boundary>(previous?.minute ?? leg.start)
        ? Math.min(1,(boundary-(previous?.minute ?? leg.start))/12)/.25 : 1;
      const next=Math.min(1439,cursor+elapsed/1000*speed*pace);
      const encounter=followId ? sessionRef.current?.encounter_schedule?.find(e=>
        e.resident_id===followId && e.minute>=cursor-.001 && e.minute<=next+.001 &&
        !seenEncounters.current.has(e.resident_id+":"+e.minute)) : undefined;
      if(encounter){
        seenEncounters.current.add(encounter.resident_id+":"+encounter.minute);
        setMinute(encounter.minute);setHeldEncounter(encounter.minute);setPlaying(false);return;
      }
      if(leg && cursor<leg.arrival && next>=leg.arrival){
        setMinute(leg.arrival);setTripComplete(true);setPlaying(false);return;
      }
      cursor=next;
      if(now-rendered>=50 || next===1439){setMinute(next);rendered=now;}
      if(next<1439)frame=requestAnimationFrame(tick);
      else if(!followId && sessionRef.current){
        cursor=420;setMinute(420);setDay(d=>d+1);seenEncounters.current.clear();
        const id=sessionRef.current.id;
        request<PlannerSession>(`/sessions/${id}?minute=420`).then(setSession).catch(()=>{});
        frame=requestAnimationFrame(tick);
      } else setPlaying(false);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,speed,online,followId]);
  useEffect(()=>{
    if(heldEncounter===null || !session)return;
    let live=true;
    request<PlannerSession>(`/sessions/${session.id}?minute=${heldEncounter}`).then(s=>{if(live)setSession(s);})
      .catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[heldEncounter,session?.id]);
  useEffect(()=>{
    if(!findingPlaying || step!==2 || directory || followId)return;
    if(decisionIndex>=decisions.length-1){
      if(investigation?.status!=="running")setFindingPlaying(false);
      return;
    }
    const timer=window.setTimeout(()=>{clearReplay();setDecisionIndex(i=>i+1);},7000);
    return ()=>window.clearTimeout(timer);
  },[findingPlaying,step,directory,followId,decisionIndex,decisions.length,investigation?.status]);
  useEffect(()=>{if(minute===1439)setPlaying(false);},[minute]);
  useEffect(()=>{
    if(!online || !session || !playing && !session.investigations.some(i=>i.status==="running")) return;
    let live=true;
    const timer=window.setInterval(()=>request<PlannerSession>(`/sessions/${session.id}?minute=${minuteRef.current}`)
      .then(s=>{if(live)setSession(s);}).catch(e=>{if(live)setError(e.message);}),playing?2500:1200);
    return ()=>{live=false;window.clearInterval(timer);};
  },[session?.id,playing,online,day,session?.investigations.some(i=>i.status==="running")]);
  useEffect(()=>{
    if(!online || session)return;
    let live=true;
    setBooting(true);
    openLiveCity().then(({session:s,minute:m})=>{
      if(!live)return;
      setSession(s);setWeather(s.weather as Weather);setMinute(m);setStep(0);setPlaying(true);setBooting(false);
    }).catch(e=>{
      if(live){setBooting(false);setError(e.message);}
    });
    return ()=>{live=false;};
  },[online,session?.id,bootRetry]);
  useEffect(()=>{
    if(online && !session && !booting && error){
      const timer=window.setTimeout(()=>{setError("");setBootRetry(v=>v+1);},5000);
      return ()=>window.clearTimeout(timer);
    }
  },[online,session?.id,booting,error]);
  useEffect(()=>{
    if(!session)return;
    const timer=window.setInterval(()=>localStorage.setItem(liveCityKey+"-time",String(returnMinute ?? minuteRef.current)),2000);
    return ()=>window.clearInterval(timer);
  },[session?.id,returnMinute]);
  async function runAction(fn:()=>Promise<PlannerSession>) {
    setBusy(true);setError("");
    try {const s=await fn();setSession(s);return s;} catch(e){setError((e as Error).message);return null;} finally{setBusy(false);}
  }
  async function deploy() {
    const s=await runAction(()=>request<PlannerSession>("/sessions",{weather}));
    if(s){
      localStorage.setItem(liveCityKey,s.id);localStorage.setItem(liveCityKey+"-time","420");
      seenEncounters.current.clear();setHeldEncounter(null);setTripComplete(false);setReturnMinute(null);
      setMinute(420);setDay(1);setStep(0);setSelected("");setFollowId("");setDirectory(false);setActiveInvestigation("");
      setLayer("residents");setView("current");setScore(null);setFindings([]);setPlaying(true);
    }
  }
  function followResident(id:string){
    clearReplay();setDirectory(false);setFollowId(id);setSelected(id);setHeldEncounter(null);setTripComplete(false);
    const current=session?.legs.find(l=>l.resident_id===id && l.start<=minute && l.arrival>minute);
    setStep(1);setLayer("residents");setView("current");setPanelOpen(true);
    if(!current){setTripComplete(true);setPlaying(false);}else setPlaying(true);
  }
  function presentJourney(){
    if(!session)return;
    const report=liveReports.find(o=>o.kind!=="availability" && (session.legs.find(l=>l.observation_id===o.id)?.start ?? o.minute)<o.minute);
    const upcoming=session.encounter_schedule?.find(e=>e.kind!=="availability" && e.start!==undefined && e.minute>e.start+.1);
    const leg=report ? session.legs.find(l=>l.observation_id===report.id) :
      upcoming ? session.legs.find(l=>l.resident_id===upcoming.resident_id && l.start===upcoming.start) : undefined;
    if(!leg){setError("No moving encounter is available in this scenario yet.");return;}
    setReturnMinute(minute);clearReplay();setDirectory(false);setSelected(leg.resident_id);setFollowId(leg.resident_id);
    setMinute(leg.start);setHeldEncounter(null);setTripComplete(false);setStep(1);setLayer("residents");setView("current");
    seenEncounters.current.clear();setPlaying(true);setPanelOpen(true);
  }
  function returnToCity(){
    const m=returnMinute ?? minute;
    setReturnMinute(null);setFollowId("");setHeldEncounter(null);setTripComplete(false);setSelected("");
    setDirectory(false);setStep(0);setLayer("residents");setMinute(m);setPlaying(true);
    if(session)request<PlannerSession>(`/sessions/${session.id}?minute=${m}`).then(setSession).catch(e=>setError(e.message));
  }
  function resumeFollow(){
    setHeldEncounter(null);
    if(followedLeg && minute>=followedLeg.arrival-.01){setTripComplete(true);setPlaying(false);}
    else {setTripComplete(false);setPlaying(true);}
  }
  function waitForNextTrip(){
    if(!nextFollowLeg)return;
    setMinute(nextFollowLeg.start);setTripComplete(false);setHeldEncounter(null);setPlaying(true);
  }
  async function jump(m:number) {
    setFollowId("");setHeldEncounter(null);setTripComplete(false);
    setPlaying(false);setMinute(m);
    setSelected("");
    if(session) return await runAction(()=>request<PlannerSession>(`/sessions/${session.id}?minute=${m}`));
    return null;
  }
  async function jumpShared() {
    if(!session?.shared_moment) return;
    const next=await jump(Math.ceil(session.shared_moment.minute));
    if(next?.shared_moment?.issue_id){setSelected(next.shared_moment.issue_id);setStep(1);setLayer("issues");}
  }
  async function verify() {
    if(!session || !issue)return;
    await runAction(()=>request<PlannerSession>(`/sessions/${session.id}/verify`,{issue_id:issue.id,minute}));
  }
  async function investigate() {
    if(!session || !issue)return;
    setPlaying(false);
    const s=await runAction(()=>request<PlannerSession>(`/sessions/${session.id}/investigate`,{issue_id:issue.id,minute,mode,revision}));
    if(s){setActiveInvestigation(s.investigations.filter(i=>i.issue_id===issue.id).at(-1)?.id || "");
      setStep(2);setLayer("verified");setPlan("");setView("current");setRevision("");setShowEvidence(true);setDecisionIndex(0);setFindingPlaying(false);}
  }
  async function review(decision:"approve"|"revise"|"reject") {
    if(!session || !investigation)return;
    const s=await runAction(()=>request<PlannerSession>(`/sessions/${session.id}/review?minute=${minute}`,
      {investigation_id:investigation.id,decision,note,design_id:proposal?.id,human_override:humanOverride}));
    if(s){setNote("");setHumanOverride(false);if(decision==="approve"){setStep(4);setView("proposed");setLayer("verified");}else{setView("current");setStep(3);}}
  }
  function select(id:string) {
    if(followId)setPlaying(true);
    setFollowId("");setHeldEncounter(null);setTripComplete(false);
    setSelected(id);setShowEvidence(false);setActiveInvestigation("");setPlan("");setHumanOverride(false);
    clearReplay();
    if(session?.residents.some(r=>r.id===id)){setDirectory(true);setPanelOpen(true);return;}
    if(session?.issues.some(i=>i.id===id)){setPlaying(false);setFilter("All");setDirectory(false);setPanelOpen(true);setLayer("issues");setStep(1);setView("current");}
  }
  function navigate(n:number) {
    if(n===4 && !proposal && approvedHistory.length){
      const h=approvedHistory.at(-1)!;
      setActiveInvestigation(h.investigation_id);setSelected(h.issue_id);setPlan(h.outcome!.design_id);
      setDirectory(false);setFollowId("");setPlaying(false);setStep(4);setView("proposed");setLayer("verified");return;
    }
    clearReplay();setDirectory(false);setFollowId("");setHeldEncounter(null);setTripComplete(false);setFindingPlaying(false);
    setPlaying(n<=1 && !!session);setStep(n);setView(n===4 && (outcome || proposal) ? "proposed":"current");
    if(n>=2 && investigation)setActiveInvestigation(investigation.id);
    if(n===4 && outcome)setPlan(outcome.design_id);
    if(n===2)setShowEvidence(true);
    if(n<=1)setSelected("");
    setLayer(n===0?"residents":n===1?"issues":"verified");
    if(n>=2 && !issue && investigation)setSelected(investigation.issue_id);
  }
  function openTeamReview(id:string){
    const record=session?.investigations.find(i=>i.id===id);
    if(!record)return;
    setActiveInvestigation(id);setSelected(record.issue_id);setPlan("");setDecisionIndex(0);
    setTeamOpen(false);setDirectory(false);setFollowId("");setPlaying(false);setStep(2);
    setLayer("verified");setShowEvidence(true);setFindingPlaying(false);setPanelOpen(true);setView("current");
  }
  async function evaluate() {
    if(!session)return;
    try{setScore(await request<Score>(`/sessions/${session.id}/score`,{findings}));}catch(e){setError((e as Error).message);}
  }
  async function evaluateObserver() {
    if(!session)return;
    try{setScore(await request<Score>(`/sessions/${session.id}/observer-score?minute=${minute}`));}
    catch(e){setError((e as Error).message);}
  }
  const reviewReady=!!result && !result.deferred && !!proposal;
  return <div className={"planner-app "+(panelOpen?"panel-open":"panel-closed")+(followId?" follow-mode":"")}>
    <header className="planner-header"><div className="planner-brand"><span>✦</span> CIVORA <small>Planning studio</small></div>
      <div className="planner-location"><i/> Behala <span>· Synthetic city</span></div>
      <button className="directory-toggle" disabled={!session} onClick={()=>{clearReplay();if(followId)setPlaying(true);setFollowId("");setHeldEncounter(null);setDirectory(true);setSelected("");setPanelOpen(true);}}>Residents</button>
      <button className="teams-toggle" disabled={!session} onClick={()=>setTeamOpen(true)}>Team studio</button>
      <button disabled={!session} onClick={()=>setTool("log")}>Activity log</button>
      <button disabled={!session} onClick={()=>setTool("blind")}>Blind test</button>
      <button className={"connection-pill "+(online?"connected":"")} onClick={onRetry} title="Reconnect to city service"><i/>{online?"City online":"Reconnect"}</button>
      <button className="panel-toggle" aria-expanded={panelOpen} onClick={()=>setPanelOpen(v=>!v)}>{panelOpen?"Hide details":"Show details"}</button></header>
    <nav className="planner-steps" aria-label="Planning workflow">{steps.map((s,i)=><button key={s} className={step===i?"active":""}
      disabled={i>0&&!session || i===3&&!reviewReady || i===4&&!reviewReady&&!approvedHistory.length} onClick={()=>navigate(i)}><b>{String(i+1).padStart(2,"0")}</b>{s}</button>)}</nav>
    <main className="planner-main">
      <div className="planner-title"><div><div className="planner-overline">{followId?"Guided journey":step===0?`City live · Day ${day}`:`Planning studio · ${steps[step]}`}</div>
        <h1>{followId?`Following ${followed?.name || "resident"}`:["City life","Resident reports","Review the evidence","Choose a plan","See the outcome"][step]}</h1>
        <p>{followId?"The camera follows their route. Playback pauses when they encounter a problem.":["Residents are going about their day. Select anyone to see their activity.",
          "Coral markers show reported problems. Select one to inspect it.",
          "Follow each specialist’s finding for the selected problem.",
          "Switch between current and proposed city views.",
          "Compare the approved changes with the original city."][step]}</p></div></div>
      {(!online || error || sceneError) && <div className="connection-notice" role="status">
        <strong>{!online?"City service is connecting":"Action needs attention"}</strong>
        <span>{!online?"The map is available in preview. Simulation controls will unlock automatically when the backend connects.":error || sceneError}</span>
        <button onClick={()=>{setError("");setSceneRetry(v=>v+1);onRetry();}}>Retry connection</button>
      </div>}
      <div className="planner-layout">
        <section className="planner-map">
          <div className="planner-mapbar"><div><strong>{view==="proposed"?"Proposed city":"City map"}</strong><small>{pretty(displaySlot)} · {weatherLabels[weather]}</small></div>
            <label>Map layer<select value={layer} onChange={e=>setLayer(e.target.value as Layer)}>{layers.map(l=><option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
            <button onClick={()=>{setSelected("");setReset(v=>v+1);}}>Reset view</button></div>
          <div className="planner-canvas">{city && scene ? <CityScene city={city} sim={scene} selected={selected || null} onSelect={select}
            animate={playing || replaying} minute={scene.eval_minute} reset={reset} plannerLegs={legs || session?.legs} dayMinute={mapMinute}
            issues={view==="current"?(step===0 && !followId ? session?.issues.filter(i=>liveReports.some(o=>o.issue_id===i.id)) : session?.issues):[]}
            showReports={!followId && step<=1 && view==="current"} changedAssets={view==="proposed"?proposal?.changes.map(c=>c.asset_id):undefined}
            plannedAssets={step===3 && view==="current"?proposal?.changes.map(c=>c.asset_id):undefined}
            story={followId && heldEncounter!==null && followedObservation ? {observation:followedObservation} :
              storyIssue && observation && step<=2 && !directory?{observation,role:finding?.role}:undefined}
            focusKey={step===2 ? `finding-${decisionIndex}-${observation?.id}` : step===3 ? `plan-${proposal?.id}-${view}` : undefined} showNames={showNames}
            follow={!!followId} showActivities={showActivities && step===0} deployed={!!session} layer={session?layer:"residents"}/> : <div className="planner-loading">{sceneError || "Loading the neighborhood…"}</div>}</div>
          {storyIssue && observation && step<=2 && !directory && <section className="map-story" aria-label="Map evidence">
            <div className="story-kicker"><i/> {step===2 ? roleNames[finding?.role || ""] || "Specialist evidence" : "Encounter replay"}</div>
            <strong>{step===2 ? finding?.summary || "Investigation in progress" : observation.name+" · "+observation.title}</strong>
            <p>{encounterStage==="approach" ? (observation.kind==="availability"?"Clinic hours are checked before departure.":`${observation.name} approaches ${observation.location}.`) :
              encounterStage==="encounter" ? observation.cause :
              encounterStage==="response" ? `${observation.impact}. Destination · ${observation.destination}.` :
              step===2 ? "Map highlights the reported location and the resident’s route." : observation.impact+" at "+observation.location+"."}</p>
            {encounterStage==="response" && observation.decision_basis && <p>{observation.decision_basis}</p>}
            {step===2 && finding && <p className="story-decision">Decision · {actionLabels[finding.action] || pretty(finding.action)}</p>}
            {observations.length>1 && <label>Resident report<select value={observation.id} onChange={e=>{clearReplay();setObservationId(e.target.value);}}>
              {observations.map(o=><option key={o.id} value={o.id}>{o.name} · {clockLabel(o.minute)}</option>)}</select></label>}
            <div className="story-actions"><button onClick={replayEncounter} disabled={!encounterLeg || replaying}>Replay approach</button>
              {replayMinute!==null && <button onClick={clearReplay}>End replay</button>}</div>
            {encounterLeg && <div className="story-stages" aria-label="Encounter timeline">
              <button className={encounterStage==="approach"?"chosen":""} onClick={()=>showEncounterStage("approach")}>1 · Approach</button>
              <button className={encounterStage==="encounter"?"chosen":""} onClick={()=>showEncounterStage("encounter")}>2 · Encounter</button>
              <button className={encounterStage==="response"?"chosen":""} onClick={()=>showEncounterStage("response")}>3 · Response</button>
            </div>}
            <small><i className="route-usual"/> Usual route <i className="route-actual"/> Actual route {replayMinute!==null && `· ${clockLabel(replayMinute)}`}</small>
          </section>}
          {step===3 && proposal && !directory && <section className="map-story map-comparison" aria-label="Plan map comparison">
            <div className="story-kicker"><i/> Plan map</div><strong>{actionLabels[proposal.id] || proposal.name}</strong>
            <p>{view==="current"?"Amber outlines mark assets proposed for change.":"Mint overlays mark proposed changes. Blue areas represent modeled water."}</p>
            <div className="story-actions"><button className={view==="current"?"chosen":""} onClick={()=>setView("current")}>Current city</button>
              <button className={view==="proposed"?"chosen":""} onClick={()=>setView("proposed")}>Proposed city</button></div>
            <small>{proposal.changes.length} recorded changes · {money(proposal.cost.total_inr)} estimated capital</small>
          </section>}
          <div className="map-dock">
          {(returnMinute!==null || followId) && <button className="planner-next-event" onClick={returnToCity}>← Return to live city</button>}
          <div className="planner-legend"><span><i className={step===3&&view==="current"?"amber":"green"}/> {step===3&&view==="current"?"Planned change":step===3||step===4?"Proposed change":layer==="movement"?"Journey":"Verified / route"}</span>
            <span><i className="water"/> Modeled water</span>
            <span><i className="coral"/> Reported constraint</span><small>Drag to rotate · Scroll to zoom</small></div>
          {session && <label className="map-label-toggle"><input type="checkbox" checked={showNames} onChange={e=>setShowNames(e.target.checked)}/> Resident names</label>}
          {session && showNames && step===0 && <label className="map-label-toggle"><input type="checkbox" checked={showActivities} onChange={e=>setShowActivities(e.target.checked)}/> Activities</label>}
          {session && <div className="planner-clock"><button className="planner-primary" disabled={!!followId && tripComplete && !nextFollowLeg} onClick={()=>{if(followId){if(playing)setPlaying(false);else if(tripComplete)waitForNextTrip();else resumeFollow();}else{if(minute>=1439)void jump(420);setPlaying(!playing);}}}>{playing?"Pause":followId && tripComplete?"Next trip":"Play"}</button>
            <label>City time <strong>{clockLabel(minute)}</strong>{!followId && <input type="range" min="420" max="1439" value={minute}
              onChange={e=>{setPlaying(false);setMinute(+e.target.value);}} onPointerUp={()=>void jump(minute)} onKeyUp={()=>void jump(minute)}/>}</label>
            <select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(+e.target.value)}><option value={.125}>Slow</option><option value={.25}>Normal</option><option value={1}>Fast</option></select></div>}
          {judge && session && !followId && <div className="planner-jumps"><span>Time shortcuts</span>{[510,795,1065,1350].map(m=><button key={m} onClick={()=>void jump(m)}>{clockLabel(m)}</button>)}</div>}
          {judge && session?.next_observation_minute!=null && !followId && <button className="planner-next-event" onClick={()=>{setStep(1);setSelected("");setLayer("issues");void jump(Math.ceil(session.next_observation_minute!));}}>
            Jump to next reported encounter →</button>}
          {judge && session?.shared_moment && <button className="planner-next-event" onClick={()=>void jumpShared()}>
            Jump to a shared issue →</button>}
          {activeObservation && step===1 && !followId && <button className="planner-latest" onClick={()=>select(activeObservation.issue_id)}>
            Latest report · {activeObservation.name} — {activeObservation.title} →</button>}
          </div>
        </section>
        <aside className="planner-panel" aria-label="Current step details" hidden={!panelOpen}>
          {followId && followed && !directory && <section className="follow-panel">
            <div className="planner-overline">Live resident perspective</div><h2>{followed.name}</h2><p>{followed.role}</p>
            <div className="follow-status"><i className={playing?"live":""}/>{heldEncounter!==null?"Paused at a problem":tripComplete?"Trip complete":playing?"Following journey":"Playback paused"}</div>
            {heldEncounter!==null && <div className="follow-alert"><small>Problem encountered</small>
              <strong>{followedObservation?.title || "Loading the report…"}</strong>
              {followedObservation && <><p>{explainResponse(followedObservation)}</p>
                <div className="detection-proof"><small>How it was detected</small><p>{detectionText(followedObservation)}</p></div>
                <p><i className="route-usual"/> Usual route · <i className="route-actual"/> Actual route</p>
                <button onClick={()=>select(followedObservation.issue_id)}>Inspect this report →</button></>}</div>}
            {heldEncounter!==null && <button className="planner-primary" onClick={resumeFollow}>Continue the journey →</button>}
            {tripComplete && nextFollowLeg && <button className="planner-primary" onClick={waitForNextTrip}>Wait until next trip →</button>}
            <div className="profile-line"><small>What they are doing</small><strong>{followLife?.activity || "Preparing to leave"}</strong>
              <p>Destination · {followLife?.destination || nextFollowLeg?.destination || "Home"}</p>
              {followedLeg && followedLeg.arrival>followedLeg.start && <div className="metric-track proposed"><i style={{width:`${Math.max(0,Math.min(100,(minute-followedLeg.start)/(followedLeg.arrival-followedLeg.start)*100))}%`}}/></div>}</div>
            <div className="profile-line"><small>What guides the choice</small>
              <strong>{followed.decision_priority || "Reach the destination"}</strong>
              <p>{followed.risk_tolerance==="HIGH"?"The simulation chooses the shortest usable route.":
                "The simulation avoids blocked roads and gives wetter roads a higher travel cost."}</p></div>
            {heldEncounter!==null || tripComplete && nextFollowLeg ? null :
              tripComplete ? <p>All scheduled trips are complete.</p> :
              <button className="planner-primary" onClick={()=>setPlaying(v=>!v)}>{playing?"Pause journey":"Resume journey"}</button>}
            <button onClick={()=>{setFollowId("");setHeldEncounter(null);setPlaying(false);setDirectory(true);setSelected("");}}>Follow another resident</button>
            <p className="planner-note">The map shows calculated movement. Route explanations come from the simulation’s recorded rules.</p>
          </section>}
          {directory && <>
            <div className="planner-overline">People of Behala</div>
            {resident ? <>
              <button className="back-link" onClick={()=>setSelected("")}>← All residents</button>
              <h2>{resident.name}</h2><p>{resident.role} · Age {resident.age}</p>
              <button className="planner-primary" onClick={()=>followResident(resident.id)}>Follow this resident →</button>
              <div className="profile-line"><small>Current activity</small><strong>{activityText(life)}</strong></div>
              <div className="profile-line"><small>Destination</small><strong>{life?.destination || "Home"}</strong></div>
              <div className="profile-line"><small>Daily routine</small><strong>{resident.daily_routine || "No routine recorded"}</strong></div>
              <div className="profile-line"><small>Travel priority</small><strong>{resident.decision_priority || "Not recorded"}</strong></div>
              <div className="profile-line"><small>Route preference</small><strong>{pretty(resident.risk_tolerance || "MEDIUM")} exposure sensitivity</strong>
                <p>{(legs || session?.legs)?.filter(l=>l.resident_id===resident.id && l.start<=minute).at(-1)?.decision_basis || "Route choices use the available passable network."}</p></div>
              {resident.report_threshold && <div className="profile-line"><small>Configured reporting threshold</small><strong>{resident.report_threshold}</strong></div>}
              <div className="profile-line"><small>Latest recorded encounter</small><strong>{currentObservation?.title || "No encounter reported yet"}</strong>
                {currentObservation && <p>At {currentObservation.location}, the route calculation recorded {currentObservation.impact.toLowerCase()}.</p>}</div>
              {currentObservation && <div className="profile-line"><small>Recorded response</small>
                <strong>{currentObservation.impact}</strong><p>{currentObservation.cause} Destination: {currentObservation.destination}.</p>
                {currentObservation.decision_basis && <p>{currentObservation.decision_basis}</p>}</div>}
              {currentObservation && <button className="planner-primary" onClick={()=>{select(currentObservation.issue_id);setObservationId(currentObservation.id);}}>Inspect encounter →</button>}
              <p className="planner-note">Schedules and priorities are configured. Route choices use the simulated road network and exposure weights.</p>
            </> : <>
              <h2>Meet the residents</h2><p>Select someone to follow their routine and reports.</p>
              <label>Find a resident<input value={residentQuery} onChange={e=>setResidentQuery(e.target.value)} placeholder="Name or occupation"/></label>
              <div className="planner-list">{residentActivities.filter(({resident:r})=>(r.name+" "+r.role).toLowerCase().includes(residentQuery.toLowerCase())).map(({resident:r,life:activity})=>
                <button key={r.id} onClick={()=>select(r.id)}><strong>{r.name}</strong><small>{r.role} · {activityText(activity)}</small></button>)}</div>
            </>}
            <button onClick={()=>{setDirectory(false);setSelected("");}}>Back to workflow</button>
          </>}
          {!directory && step===0 && <section className="follow-panel live-panel">
            <div className="planner-overline">City overview</div><h2>Life in Behala</h2>
            <div className="follow-status"><i className={playing?"live":""}/>{booting?"Preparing city":playing?"City running":"City paused"} · {clockLabel(minute)}</div>
            <p>Residents travel to work, school and services. Select a person on the map to see their routine.</p>
            {session && <>
              <div className="live-counts"><div><strong>{residentActivities.filter(r=>r.life?.moving).length}</strong><small>Travelling</small></div>
                <div><strong>{residentActivities.filter(r=>!r.life?.moving).length}</strong><small>At a destination</small></div></div>
              <button className="planner-primary" onClick={presentJourney}>Present an encounter →</button>
              <div className="profile-line"><small>Recent resident reports</small>
                {liveReports.length===0 ? <p>No route problems have been encountered yet. The city continues running.</p> :
                  <div className="live-report-list">{liveReports.slice(0,3).map(o=><button key={o.id} onClick={()=>{select(o.issue_id);setObservationId(o.id);}}>
                    <small>{clockLabel(o.minute)} · {o.name}</small><strong>{o.title}</strong><span>{o.location}</span></button>)}</div>}
              </div>
              <div className="profile-line"><small>How a report happens</small>
                <p>A journey reaches a blocked road or unavailable service. The simulation compares the route with the modeled access conditions and records the interruption.</p>
                <p>Open a report to inspect the evidence and verify it before investigation.</p></div>
              <button onClick={()=>{setDirectory(true);setSelected("");}}>Browse residents →</button>
            </>}
            <details><summary>City settings</summary>
              <label>Weather scenario<select value={weather} onChange={e=>setWeather(e.target.value as Weather)}>{Object.entries(weatherLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
              <button disabled={busy || !city || !online} onClick={()=>void deploy()}>Start a new day with this weather</button>
            </details>
          </section>}
          {!directory && !followId && step<=1 && resident && <div className="planner-profile"><div className="planner-overline">Resident perspective</div><h2>{resident.name}</h2>
            <p>{resident.role} · Age {resident.age}</p><dl><dt>Now</dt><dd>{life?.activity || "At home"}</dd>
              <dt>Destination</dt><dd>{life?.destination || "Home"}</dd><dt>Daily routine</dt><dd>{resident.daily_routine}</dd>
              <dt>Home</dt><dd>{resident.house_no || resident.household}</dd><dt>Mobility</dt><dd>{pretty(resident.mobility)}</dd></dl>
            {currentObservation && <button onClick={()=>{setSelected(currentObservation.issue_id);setStep(1);setLayer("issues");}}>Inspect reported issue →</button>}</div>}
          {!directory && !followId && step===1 && <><div className="planner-overline">Issue collection</div><h2>{issue?issue.title:"Reports from the city"}</h2>
            {issue ? <><p>{describeFact(issue)}</p><div className="planner-chip">{issue.status==="verified"?"Verified in simulation":"Reported · awaiting verification"}</div>
              <div className="planner-actions incident-nav">
                <button disabled={visibleIssues.findIndex(i=>i.id===issue.id)<=0} onClick={()=>select(visibleIssues[visibleIssues.findIndex(i=>i.id===issue.id)-1].id)}>← Previous</button>
                <span>Incident {visibleIssues.findIndex(i=>i.id===issue.id)+1} of {visibleIssues.length}</span>
                <button disabled={visibleIssues.findIndex(i=>i.id===issue.id)>=visibleIssues.length-1} onClick={()=>select(visibleIssues[visibleIssues.findIndex(i=>i.id===issue.id)+1].id)}>Next →</button>
              </div>
              {observation && <div className="profile-line"><small>How the report was detected</small><p>{detectionText(observation)}</p>
                <p>{observation.name} · {clockLabel(observation.minute)} · {observation.location}</p></div>}
              <dl><dt>Location</dt><dd>{issue.location}</dd><dt>Affected residents</dt><dd>{issue.resident_ids.map(id=>names[id]).join(", ")}</dd>
              <dt>Why it matters</dt><dd>{issue.kind==="width"?"Emergency access may be delayed.":"Residents may need a detour or an alternative service."}</dd></dl>
              {session && <RootSurvey sessionId={session.id} issue={issue} minute={minute}/>}
              {issue.status!=="verified"?<button className="planner-primary" disabled={busy} onClick={()=>void verify()}>Verify against city data</button>:
                <><label>Decision method<select value={mode} onChange={e=>setMode(e.target.value as "live"|"demo")}><option value="live">Local AI model</option><option value="demo">Fixed rules demo</option></select></label>
                  {mode==="live"&&!runtime?.installed && <p className="planner-note">Local model unavailable. Select fixed rules or start Ollama.</p>}
                  <button className="planner-primary" disabled={busy || mode==="live"&&!runtime?.installed} onClick={()=>void investigate()}>{mode==="live"?"Investigate with Parent AI →":"Run rules investigation →"}</button></>}
              <button onClick={()=>{clearReplay();setSelected("");}}>Back to reports</button></> :
              <><p>Select a report to see the shared constraint and the people affected.</p>
                {activeObservation && <button className="latest-report-card" onClick={()=>select(activeObservation.issue_id)}>
                  <small>Latest report · {clockLabel(activeObservation.minute)}</small><strong>{activeObservation.title}</strong>
                  <span>{activeObservation.name} · {activeObservation.location} →</span></button>}
                {session?.shared_moment && <button className="planner-primary" onClick={()=>void jumpShared()}>Show a shared problem →</button>}
                <label>Filter<select value={filter} onChange={e=>setFilter(e.target.value)}>{["All","Critical","High","reported","verified","flood","width","availability"].map(v=><option key={v}>{v}</option>)}</select></label>
                <div className="planner-list">{visibleIssues.map(i=><button key={i.id} onClick={()=>{setSelected(i.id);setLayer("issues");}}>
                  <strong>{i.title}</strong><small>{i.location} · {i.resident_ids.length} residents</small></button>)}</div></>}</>}
          {!directory && step===2 && <><div className="planner-overline">Evidence-based review</div><h2>Specialist findings</h2>
            {investigation?.status==="running" ? <p className="planner-note">Investigation running · {decisions.length} decisions recorded. New findings appear as specialists finish.</p> : null}
            {finding ? <><div className="planner-finding">
              <small>Finding {decisionIndex+1} of {decisions.length} · {roleNames[finding.role] || "Specialist"}</small>
              <strong>{finding.summary}</strong><span>{finding.provider==="ollama"?"Local model":finding.provider==="scope check"?"Applicability check":finding.provider==="deterministic demo"?"Fixed rules":finding.provider}</span>
              <p className="planner-note">Decision · {actionLabels[finding.action] || pretty(finding.action)}</p>
              {finding.uncertainty && <p className="planner-note">Uncertainty · {finding.uncertainty}</p>}
              <button aria-expanded={showEvidence} onClick={()=>{setFindingPlaying(false);setShowEvidence(v=>!v);}}>
                {showEvidence?"Hide":"Show"} evidence · {finding.evidence_ids.length} sources
              </button>
              {showEvidence && <FindingEvidence finding={finding} observations={session?.observations || []}
                issue={storyIssue} evidence={result?.evidence} onFocus={id=>{
                  setFindingPlaying(false);clearReplay();setObservationId(id);setPlaying(false);
                }}/>}</div>
              <div className="planner-actions"><button disabled={decisionIndex===0} onClick={()=>{setFindingPlaying(false);clearReplay();setDecisionIndex(i=>i-1);}}>Previous</button>
                <button disabled={decisionIndex>=decisions.length-1} onClick={()=>{setFindingPlaying(false);clearReplay();setDecisionIndex(i=>i+1);}}>Next finding →</button></div>
              <button onClick={()=>setFindingPlaying(v=>!v)}>{findingPlaying?"Pause guided findings":"Play findings in order"}</button></> :
              <p className="planner-note">Waiting for the first specialist response.</p>}
            {investigation?.error && <p className="planner-error">{investigation.error}</p>}
            {investigation?.status==="deferred" && <p className="approval-note">The parent deferred this issue. Return to the report and run a revised investigation.</p>}
            {reviewReady && <button className="planner-primary" onClick={()=>navigate(3)}>Compare plans →</button>}
            <button onClick={()=>navigate(1)}>Return to issues</button>
          </>}
          {!directory && step===3 && result && proposal && <><div className="planner-overline">Intervention options</div><h2>Compare plans</h2>
            <label>Plan<select value={proposal.id} onChange={e=>{setPlan(e.target.value);setView("current");setHumanOverride(false);}}>{Object.values(result.proposals).map(p=><option key={p.id} value={p.id}>{p.name}{p.id===result.selected?" · AI selection":""}</option>)}</select></label>
            <p>{proposal.description}</p><div className="planner-actions"><button className={view==="current"?"chosen":""} onClick={()=>setView("current")}>Current</button>
              <button className={view==="proposed"?"chosen":""} onClick={()=>setView("proposed")}>Proposed</button></div>
            <div className="planner-evidence plan-changes"><strong>What changes</strong>{proposal.changes.map(c=><div className="plan-change" key={c.asset_id}><strong>{c.name}</strong>
              {Object.entries(c.changes).map(([k,v])=><span key={k}>{changeLabel(k)} · {changeValue(k,v.before)} → {changeValue(k,v.after)}</span>)}</div>)}
              {!proposal.changes.length && <p>No modeled asset changes for this option.</p>}</div>
            <div className="planner-stats"><div><strong>{money(proposal.cost.total_inr)}</strong><small>Estimated capital</small></div></div>
            <div className="comparison-metrics">
              {[{name:"Extra travel",before:result.baseline.total_delay_min,after:proposal.metrics.total_delay_min,unit:"min"},
                {name:"Residents cut off",before:result.baseline.cut_off_residents,after:proposal.metrics.cut_off_residents,unit:"people"}].map(m=>
                <div key={m.name}><strong>{m.name}</strong><small>Current {m.before} {m.unit}</small>
                  <div className="metric-track"><i style={{width:`${m.before/Math.max(m.before,m.after,1)*100}%`}}/></div>
                  <small>Proposed {m.after} {m.unit}</small><div className="metric-track proposed"><i style={{width:`${m.after/Math.max(m.before,m.after,1)*100}%`}}/></div>
                </div>)}
            </div>
            <details><summary>Cost breakdown and limits</summary>{proposal.cost.items.map(c=><div className="plan-change" key={c.item}>
              <strong>{c.item} · {money(c.total_inr)}</strong><span>{c.quantity} × {money(c.unit_rate_inr)}</span><span>{c.reason}</span></div>)}
              <p>{proposal.cost.basis}</p><p>{proposal.tradeoffs.residual_risk_note}</p></details>
            {session && <AssurancePanel sessionId={session.id} slot={displaySlot} design={proposal.id}/>}
              {investigation?.status==="review" && <><label>Planner note<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional review note"/></label>
              <div className="planner-actions plan-review-actions">
                {needsOverride && <div className="approval-note">
                  <strong>Planner override required</strong>
                  <p>{proposal.id!==result.selected?"You selected a different plan from the AI selection. ":""}
                    {result.audit.action!=="accept"?result.audit.summary:result.recommendation.action!=="recommend"?result.recommendation.summary:"Review the comparison before overriding."}</p>
                  <label className="override-check"><input type="checkbox" checked={humanOverride} onChange={e=>setHumanOverride(e.target.checked)}/>
                    I accept responsibility for this simulated override.</label>
                  <small>Enter a reason in the planner note above to approve.</small>
                </div>}
                <button className="planner-primary" disabled={busy||needsOverride&&(!humanOverride||!note.trim())} onClick={()=>void review("approve")}>Approve selected plan</button>
                <button disabled={busy} onClick={()=>void review("revise")}>Request changes</button><button disabled={busy} onClick={()=>void review("reject")}>Reject</button></div></>}
            {investigation?.status==="revision_requested" && <><p>Changes requested. Add guidance and run a new investigation to obtain a new recommendation.</p><label>Revision guidance<input value={revision} onChange={e=>setRevision(e.target.value)}/></label><button onClick={()=>void investigate()}>Run revised investigation</button></>}
            {investigation?.status==="review" && (result.audit.action!=="accept"||result.recommendation.action!=="recommend") && <button onClick={()=>void review("revise")}>Request a revised plan</button>}
            {investigation?.status==="rejected" && <p className="planner-note">Proposal rejected. The city remains unchanged.</p>}</>}
          {!directory && step===4 && approvedHistory.length>0 && <label>Recorded decisions
            <select value={outcome?investigation?.id || "":"preview"} onChange={e=>{
              if(e.target.value==="preview")return;
              const h=approvedHistory.find(row=>row.investigation_id===e.target.value);
              if(h?.outcome){setActiveInvestigation(h.investigation_id);setSelected(h.issue_id);
                setPlan(h.outcome.design_id);setView("proposed");}
            }}>
              {!outcome && <option value="preview">Current plan preview</option>}
              {approvedHistory.map(h=><option key={h.investigation_id} value={h.investigation_id}>
                {session?.issues.find(i=>i.id===h.issue_id)?.title || "Earlier incident"} · Approved
              </option>)}
            </select></label>}
          {!directory && step===4 && (outcome || proposal && result) && <><div className="planner-overline">{outcome?"Approved simulation":"Plan preview"}</div><h2>Measured outcomes</h2>
            <p>{outcome?"The approved changes were recalculated for the simulated city.":"Preview the calculated results before approval. Return to Compare plans to record your decision."}</p>
            <div className="planner-stats"><div><strong>{(outcome?.before || result!.baseline).total_delay_min} → {(outcome?.after || proposal!.metrics).total_delay_min}</strong><small>Extra travel, minutes</small></div>
              <div><strong>{(outcome?.before || result!.baseline).cut_off_residents} → {(outcome?.after || proposal!.metrics).cut_off_residents}</strong><small>Residents cut off</small></div></div>
            <div className="planner-actions"><button onClick={()=>setView("current")} className={view==="current"?"chosen":""}>Before</button>
              <button onClick={()=>setView("proposed")} className={view==="proposed"?"chosen":""}>After</button></div>
            <p className="planner-note">{(outcome?.tradeoffs || proposal!.tradeoffs).residual_risk_note} Results are estimates for the modeled period.</p>
            {!outcome && <button className="planner-primary" onClick={()=>navigate(3)}>Return to plan review</button>}</>}
        </aside>
      </div>
      {session && step===1 && !storyIssue && !directory && !followId && <details className="planner-tools"><summary>Observer checks</summary><section className="planner-bottom"><div><div className="planner-overline">Discovery checks</div><h2>Evaluate the observer</h2>
        <p>Compare the scheduled observer’s reports with the modeled constraints, including issues no resident reached.</p></div>
        <button className="planner-primary" onClick={()=>void evaluateObserver()}>Evaluate observer</button>
        <details><summary>Test your own findings</summary>
        <div className="planner-checks">{session.catalog.filter(c=>!query||c.label.toLowerCase().includes(query.toLowerCase())).slice(0,8).map(c=>
          <label key={c.id}><input type="checkbox" checked={findings.includes(c.id)} onChange={e=>setFindings(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/>{c.label}</label>)}</div>
        <label>Find a candidate<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search road or issue"/></label>
        <button onClick={()=>void evaluate()}>Score selected findings</button></details>
        {score && <p>Correct {score.true_positives} · False alarms {score.false_positives} · Missed {score.missed} · Score {score.score}<br/><small>{score.formula}</small></p>}</section></details>}
      {session && step===4 && <details className="planner-tools"><summary>Decision history</summary><section className="planner-bottom"><h2>Decision history</h2>{session.history.map((h,i)=>
        <p key={i}>{pretty(h.decision)} · {session.issues.find(x=>x.id===h.issue_id)?.title || "Earlier issue"} {h.note && `· ${h.note}`}</p>)}</section></details>}
      {session && tool && <ReviewTools key={tool} tool={tool} session={session} minute={minute} modelAvailable={!!runtime?.installed} onClose={()=>setTool(null)}
        onIssue={(id,observation)=>{select(id);if(observation)setObservationId(observation);}}/>}
      {session && teamOpen && <TeamStudio session={session} runtime={runtime} minute={minute} activeId={investigation?.id || ""}
        onClose={()=>setTeamOpen(false)} onReview={openTeamReview}
        onReports={()=>{setTeamOpen(false);navigate(1);}}
        onFollow={id=>{setTeamOpen(false);followResident(id);}}/>}
    </main>
  </div>;
}
