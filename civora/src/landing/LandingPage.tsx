import { Component, useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { clamp } from '../shared/math';
import { bindPointer } from '../shared/pointer';
import { story, useStory } from '../shared/story';
import { useAmbientSound } from '../shared/useAmbientSound';
import StoryScene from '../three/StoryScene';
import CtaButton from './CtaButton';
import Scenes from './Scenes';
import Wordmark from './Wordmark';
import { useSmoothScroll } from './useSmoothScroll';

const SECTION_HEIGHTS = [230, 230, 230, 420, 230, 420, 230, 230, 420, 230];

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p className="p-10 pt-32">This device can’t draw the 3D city, but the story below still reads.</p> : this.props.children;
  }
}

export default function LandingPage() {
  const main = useRef<HTMLElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const wipe = useRef<HTMLDivElement>(null);
  const goTo = useSmoothScroll(main);
  const scene = useStory((s) => Math.floor(s));
  const sound = useAmbientSound();

  useEffect(bindPointer, []);
  const scrollAgent = (i: number) => {
    const el = main.current?.querySelectorAll<HTMLElement>('section')[3];
    if (el) window.scrollTo({ top: el.offsetTop + el.offsetHeight * (0.06 + 0.11 * i + 0.075), behavior: 'smooth' });
  };
  const progress = useStory((s) => Math.round(s * 100) / 1000);

  // cloud wipe that covers the biggest camera jumps
  useEffect(() => {
    const tick = () => {
      if (wipe.current) wipe.current.style.opacity = String(0.92 * Math.max(...[2.9, 3.97, 9].map((x) => 1 - clamp(Math.abs(story.s - x) / 0.13))));
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  return (
    <>
      <div ref={sky} className="fixed inset-0 z-0" />
      <Wordmark />
      <div className="fixed left-0 top-0 z-40 h-0.5 w-full origin-left bg-gradient-to-r from-alert via-dawn to-calm" style={{ transform: `scaleX(${progress})` }} />
      <div className="pointer-events-none fixed inset-0 z-[2]">
        <SceneBoundary><StoryScene skyEl={sky} onSelect={(i) => { if (story.s >= 2.9 && story.s < 4) scrollAgent(i); }} /></SceneBoundary>
      </div>
      <div ref={wipe} className="pointer-events-none fixed inset-0 z-[3] bg-[radial-gradient(120%_90%_at_50%_55%,#f3dfe4,#b7c3e6_60%,#8592bd)] opacity-0" />

      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-[4vw] py-5">
        <span className="font-brand text-sm font-extrabold tracking-[0.42em]">✦ CIVORA</span>
        <div className="flex items-center gap-3">
          <Link to="/judge" className="pointer-events-auto rounded-full border border-white/35 px-4 py-2 font-mono text-[10px] tracking-[0.12em]">JUDGE DEMO</Link>
          <button type="button" onClick={sound.toggle} aria-pressed={sound.on} className="rounded-full border border-white/35 px-4 py-2 font-mono text-[10px] tracking-[0.16em]">SOUND {sound.on ? 'ON' : 'OFF'}</button>
          <CtaButton compact />
        </div>
      </header>
      <p className="select-none fixed left-[4vw] top-14 z-30 font-mono text-[9px] tracking-[0.18em] text-mist">BEHALA WARD 130 · SCRIPTED REPLAY, NOT LIVE</p>

      <nav aria-label="Scenes" className="fixed right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2">
        {SECTION_HEIGHTS.map((_, i) => (
          <button key={i} type="button" aria-label={`Scene ${i + 1}`} onClick={() => goTo(i)}
            className={`w-2 rounded-full transition-all duration-500 ${i === scene ? 'h-7 bg-white' : 'h-2 bg-white/30'}`} />
        ))}
      </nav>

      <Scenes onAgent={scrollAgent} onEnter={() => goTo(1)} />
      <main ref={main}>
        {SECTION_HEIGHTS.map((h, i) => <section key={i} style={{ height: `${h}vh` }} />)}
      </main>
    </>
  );
}
