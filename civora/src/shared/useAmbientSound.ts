import { useEffect, useRef, useState } from 'react';

/** Generated drone, so no audio files or licences are needed. Off until the user turns it on. */
export function useAmbientSound() {
  const ctx = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(false);

  const toggle = () => {
    if (!ctx.current) {
      const ac = new AudioContext();
      const filter = ac.createBiquadFilter();
      filter.frequency.value = 420;
      const gain = ac.createGain();
      gain.gain.value = 0.03;
      filter.connect(gain).connect(ac.destination);
      for (const hz of [55, 82.4, 110.3, 164.8]) {
        const osc = ac.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = hz;
        osc.connect(filter);
        osc.start();
      }
      ctx.current = ac;
      setOn(true);
      return;
    }
    if (on) void ctx.current.suspend(); else void ctx.current.resume();
    setOn(!on);
  };

  useEffect(() => () => { void ctx.current?.close(); ctx.current = null; }, []);
  return { on, toggle };
}
