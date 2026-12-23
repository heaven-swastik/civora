import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
const LandingPage = lazy(() => import("./landing/LandingPage"));
const Workspace = lazy(() => import("./workspace/PlannerPage"));
const LegacyWorkspace = lazy(() => import("./workspace/Workspace"));
export default function App() {
  return <Suspense fallback={<div className="grid h-screen place-items-center">CIVORA</div>}>
    <Routes>
      <Route path="/" element={<LandingPage/>}/>
      <Route path="/dashboard" element={<Workspace/>}/>
      <Route path="/judge" element={<Navigate to="/dashboard?mode=judge" replace/>}/>
      <Route path="/archive" element={<LegacyWorkspace/>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </Suspense>;
}
