import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
const LandingPage = lazy(() => import("./landing/LandingPage"));
const Workspace = lazy(() => import("./workspace/Workspace"));
const JudgeMode = lazy(() => import("./workspace/JudgeMode"));
export default function App() {
  return <Suspense fallback={<div className="grid h-screen place-items-center">CIVORA</div>}>
    <Routes>
      <Route path="/" element={<LandingPage/>}/>
      <Route path="/dashboard" element={<Workspace/>}/>
      <Route path="/judge" element={<JudgeMode/>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </Suspense>;
}
