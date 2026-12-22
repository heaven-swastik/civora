import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

/** Set VITE_DASHBOARD_URL to send people to an existing dashboard instead of the built-in route. */
export default function CtaButton({ compact = false }: { compact?: boolean }) {
  const navigate = useNavigate();
  const external = import.meta.env.VITE_DASHBOARD_URL as string | undefined;
  return (
    <motion.button type="button" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
      onClick={() => (external ? window.location.assign(external) : navigate('/dashboard'))}
      className={`group pointer-events-auto inline-flex items-center gap-3 rounded-full bg-ink font-brand font-bold uppercase tracking-[0.14em] text-night shadow-[0_10px_40px_rgba(255,217,160,.25)] ${compact ? 'px-4 py-2 text-[10px]' : 'py-2 pl-6 pr-2 text-xs'}`}>
      Enter workspace
      {!compact && <span className="grid h-9 w-9 place-items-center rounded-full bg-night text-ink transition-transform group-hover:rotate-[-45deg]">→</span>}
    </motion.button>
  );
}

