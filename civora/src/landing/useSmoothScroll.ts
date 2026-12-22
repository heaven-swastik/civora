import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useEffect, useRef } from 'react';
import { clamp } from '../shared/math';
import { reducedMotion, story } from '../shared/story';

gsap.registerPlugin(ScrollTrigger);

/** Lenis drives the scroll, GSAP's ticker drives Lenis, and the section under the top edge sets the story position. */
export function useSmoothScroll(container: React.RefObject<HTMLElement>) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const lenis = new Lenis({ lerp: reducedMotion() ? 1 : 0.085 });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    window.scrollTo(0, 0);
    story.s = story.target = 0;

    const tick = (time: number) => {
      lenis.raf(time * 1000);
      const sections = container.current?.querySelectorAll<HTMLElement>('section');
      if (!sections) return;
      const y = window.scrollY + 1;
      for (let i = sections.length - 1; i >= 0; i--) {
        const el = sections[i];
        if (y >= el.offsetTop) {
          const height = el.offsetHeight - (i === sections.length - 1 ? window.innerHeight : 0);
          story.target = Math.min(9.999, i + clamp((y - el.offsetTop) / height, 0, 0.999));
          break;
        }
      }
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); lenis.destroy(); lenisRef.current = null; };
  }, [container]);

  return (index: number) => {
    const el = container.current?.querySelectorAll<HTMLElement>('section')[index];
    if (el) lenisRef.current?.scrollTo(el.offsetTop + el.offsetHeight * (index ? 0.45 : 0), { duration: 1.6 });
  };
}
