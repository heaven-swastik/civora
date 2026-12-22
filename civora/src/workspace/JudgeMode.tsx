import { Link } from "react-router-dom";
import "./judge.css";

export default function JudgeMode() {
  return <main className="judge-mode">
    <header className="judge-header">
      <Link to="/dashboard" className="judge-back">← Workspace</Link>
      <div><span className="judge-brand">✦ CIVORA</span><h1>Judge demo</h1></div>
      <span className="judge-time">5 steps · ~2 min</span>
    </header>
    <p className="judge-note">Follow a service-access problem from a resident’s journey to a tested recommendation. The scenario is synthetic and calculations run locally.</p>
    <iframe title="Interactive Civora access demonstration" src="/access-lab.html?embed=1"/>
  </main>;
}
