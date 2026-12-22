import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

const LandingPage = lazy(() => import('./landing/LandingPage'));
const Dashboard = lazy(() => import('./dashboard/Dashboard'));

export default function App() {
  return (
    <Suspense fallback={<div className="grid h-screen place-items-center font-brand tracking-[0.4em]">CIVORA</div>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
