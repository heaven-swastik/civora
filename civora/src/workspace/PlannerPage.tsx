import { useEffect, useState } from "react";
import type { MasterplanData } from "../city/types";
import { api, type Runtime } from "./api";
import { PlannerStudio } from "./PlannerStudio";
import preview from "../city/preview.json";
export default function PlannerPage() {
  const [city,setCity]=useState<MasterplanData>(preview.city as unknown as MasterplanData);
  const [runtime,setRuntime]=useState<Runtime|null>(null);
  const [online,setOnline]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;
    let loaded=false;
    let connecting=false;
    async function connect() {
      if(connecting)return;
      connecting=true;
      try {
        const data=await api<MasterplanData>("/masterplan");
        if(!live)return;
        if(!loaded){setCity(data);loaded=true;}
        setOnline(true);
        api<Runtime>("/agent-lab/status").then(r=>{if(live)setRuntime(r);}).catch(()=>{if(live)setRuntime(null);});
      } catch {if(live){loaded=false;setOnline(false);setRuntime(null);}} finally {connecting=false;}
    }
    void connect();
    const timer=window.setInterval(()=>void connect(),15000);
    return ()=>{live=false;window.clearInterval(timer);};
  },[retry]);
  return <PlannerStudio city={city} runtime={runtime} online={online} onRetry={()=>setRetry(v=>v+1)}/>;
}
