/** Shared pointer state for parallax, drag-to-turn and tap reactions. */
export const pointer = { x: 0, y: 0, sx: 0, sy: 0, drag: 0, velocity: 0, down: false };
export const taps: Record<number, number> = {};

export function bindPointer() {
  let lastX = 0;
  const move = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    if (!pointer.down) return;
    const d = ((e.clientX - lastX) / window.innerWidth) * 3.2;
    lastX = e.clientX;
    pointer.drag -= d;
    pointer.velocity = -d;
  };
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, a, article')) return;
    pointer.down = true;
    pointer.velocity = 0;
    lastX = e.clientX;
  };
  const up = () => { pointer.down = false; };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerdown', down);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
  };
}

export function updatePointer(dt: number) {
  const ease = 1 - Math.exp(-dt * 5);
  pointer.sx += (pointer.x - pointer.sx) * ease;
  pointer.sy += (pointer.y - pointer.sy) * ease;
  if (pointer.down) return;
  pointer.drag += pointer.velocity;
  pointer.velocity *= Math.exp(-dt * 4);
  pointer.drag *= Math.exp(-dt * 0.9);
}
