import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.12, duration: 0.35 } }, exit: { opacity: 0, transition: { duration: 0.25 } } };
export const item = { hidden: { opacity: 0, y: 26, rotateX: -14 }, show: { opacity: 1, y: 0, rotateX: 0, transition: { type: 'spring' as const, stiffness: 130, damping: 20 } } };

export function Panel({ show, side = 'right', children }: { show: boolean; side?: 'left' | 'right'; children: ReactNode }) {
  const place = side === 'right' ? 'md:left-auto md:right-[5vw]' : 'md:left-[5vw] md:right-auto';
  return (
    <AnimatePresence>
      {show && (
        <motion.div variants={container} initial="hidden" animate="show" exit="exit" style={{ perspective: 900 }}
          className={`fixed inset-x-4 bottom-4 z-20 max-h-[52vh] overflow-hidden md:bottom-auto md:top-[12vh] md:max-h-none md:w-[min(440px,40vw)] ${place}`}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const TONES = { alert: 'text-alert', calm: 'text-calm', dawn: 'text-dawn', mist: 'text-mist' };
export function Card({ tag, tone, title, children }: { tag: string; tone: keyof typeof TONES; title: string; children?: ReactNode }) {
  return (
    <motion.article variants={item} whileHover={{ y: -3, rotateX: 4, rotateY: -5 }} className="glass pointer-events-auto mt-2 px-4 py-2.5 hover:border-dawn/50">
      <span className={`inline-block rounded-md border border-current px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] ${TONES[tone]}`}>{tag}</span>
      <h3 className="mt-1 text-[14px] font-bold">{title}</h3>
      <p className="text-xs leading-relaxed text-mist">{children}</p>
    </motion.article>
  );
}
export function Heading({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <motion.header variants={item}>
      <p className="kicker mb-3">{kicker}</p>
      <h2 className="headline">{children}</h2>
    </motion.header>
  );
}
