import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { reducedMotion } from '../shared/story';

/** CIVORA sits behind the 3D canvas and splits apart as the clouds open. */
export default function GiantTitle({ trigger }: { trigger: React.RefObject<HTMLElement> }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (!reducedMotion()) gsap.from('.letter', { yPercent: 60, opacity: 0, duration: 1.6, stagger: 0.09, ease: 'expo.out', delay: 0.2 });
      const hero = trigger.current!.querySelector('section')!;
      const split = gsap.timeline({ scrollTrigger: { trigger: hero, start: '30% top', end: 'bottom top', scrub: 0.6 } });
      split.to('.half-left', { xPercent: -160, ease: 'none' }, 0).to('.half-right', { xPercent: 160, ease: 'none' }, 0).to(root.current, { opacity: 0, ease: 'power3.in' }, 0);
    }, root);
    return () => ctx.revert();
  }, [trigger]);

  const letters = (word: string) => [...word].map((ch, i) => <span key={i} className="letter inline-block">{ch}</span>);
  return (
    <div ref={root} aria-hidden className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
      <h1 className="absolute left-1/2 top-[13vh] flex -translate-x-1/2 whitespace-nowrap font-brand text-[21vw] font-extrabold leading-none tracking-[-0.04em] text-[#fbeee8] [text-shadow:0_0_80px_rgba(255,200,190,.35)]">
        <span className="half-left inline-block">{letters('CIV')}</span>
        <span className="half-right inline-block">{letters('ORA')}</span>
      </h1>
    </div>
  );
}
