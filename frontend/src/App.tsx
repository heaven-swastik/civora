import { useState } from "react";
import LegacyApp from "./LegacyApp";
import { AgentLab } from "./agentLab/AgentLab";

export default function App() {
  const [legacy, setLegacy] = useState(false);
  return legacy
    ? <><button className="return-studio" onClick={() => setLegacy(false)}>Return to agent studio</button><LegacyApp /></>
    : <AgentLab onLegacy={() => setLegacy(true)} />;
}
