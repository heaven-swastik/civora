import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { clamp, smooth } from '../shared/math';
import { pointer } from '../shared/pointer';
import { story } from '../shared/story';

/** Drawn letterforms, so the wordmark looks the same on every device without a font. */
const LETTERS: [number, string][] = [
  [0, 'M88 21A41.5 41.5 0 1 0 88 79'],
  [118, 'M10 0V100'],
  [160, 'M5 -6L48 93L91 -6'],
  [278, 'M50 8.5A41.5 41.5 0 1 1 50 91.5A41.5 41.5 0 1 1 50 8.5Z'],
  [400, 'M9 100V9H50A24 24 0 0 1 50 57H9M45 57L78 104'],
  [506, 'M5 106L48 7L91 106M23 70H73'],
];

/** CIVORA sits behind the canvas, draws itself in, leans with the pointer and scatters on scroll. */
export default function Wordmark() {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const groups = svg.current!.querySelectorAll<SVGGElement>('.gl');
    const tick = (time: number) => {
      const split = smooth(0.3, 1, story.s);
      svg.current!.style.opacity = String(1 - clamp((story.s - 0.7) / 0.3));
      groups.forEach((g, i) => {
        const k = i - 2.5, bob = Math.sin(time * 1.1 + i * 0.8) * 1.4;
        g.style.transform = `translate(${k * split * 130 + pointer.sx * (3 + Math.abs(k))}px, ${bob + pointer.sy * 4 - split * (40 + Math.abs(k) * 25)}px) rotate(${k * split * 22}deg) scale(${1 + split * 0.5})`;
      });
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
      <svg ref={svg} viewBox="-2 -2 606 104" role="img" aria-label="CIVORA"
        className="absolute left-[4vw] top-[17vh] w-[92vw] overflow-visible drop-shadow-[0_0_40px_rgba(255,190,170,.35)] md:left-[7vw] md:top-[15vh] md:w-[86vw]">
        <defs>
          <linearGradient id="ink" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#ffc9b4" />
          </linearGradient>
          <clipPath id="clip"><rect x="-10" y="0" width="140" height="100" /></clipPath>
        </defs>
        {LETTERS.map(([x, d], i) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <g className="gl" clipPath="url(#clip)" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
              <path d={d} pathLength={1} fill="none" stroke="url(#ink)" strokeWidth={15} strokeDasharray={1} strokeDashoffset={1}
                style={{ animation: `draw 1.7s cubic-bezier(.65,0,.2,1) ${0.25 + i * 0.11}s forwards` }} />
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}
