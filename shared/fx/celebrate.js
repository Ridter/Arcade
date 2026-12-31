import confetti from "canvas-confetti";

const KID_COLORS = ["#2563eb", "#22c55e", "#facc15", "#fb7185", "#f97316", "#a855f7"];

export function celebrateWin(origin = { x: 0.5, y: 0.55 }) {
  const base = { colors: KID_COLORS, disableForReducedMotion: true, zIndex: 80 };
  confetti({ ...base, particleCount: 90, spread: 72, startVelocity: 38, origin });
  confetti({ ...base, particleCount: 48, angle: 60, spread: 58, origin: { x: 0, y: 0.72 } });
  confetti({ ...base, particleCount: 48, angle: 120, spread: 58, origin: { x: 1, y: 0.72 } });
}

export function burstAt(x, y, count = 18) {
  confetti({
    particleCount: count,
    spread: 52,
    startVelocity: 22,
    scalar: 0.72,
    origin: { x, y },
    colors: KID_COLORS,
    disableForReducedMotion: true,
    zIndex: 80
  });
}

export function sparkleFromElement(el) {
  if (!el) {
    burstAt(0.5, 0.5);
    return;
  }
  const box = el.getBoundingClientRect();
  burstAt((box.left + box.width / 2) / window.innerWidth, (box.top + box.height / 2) / window.innerHeight, 22);
}
