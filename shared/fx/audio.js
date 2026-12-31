import { Howl, Howler } from "howler";
import { mixSamples, renderTone, wavDataUri } from "./wav.js";

const cache = new Map();

function howlFromSamples(key, samples, volume = 1) {
  if (cache.has(key)) return cache.get(key);
  const sound = new Howl({
    src: [wavDataUri(samples)],
    format: ["wav"],
    volume,
    preload: true
  });
  cache.set(key, sound);
  return sound;
}

function play(key, samples, { volume = 1, rate = 1 } = {}) {
  try {
    Howler.autoUnlock = true;
    const sound = howlFromSamples(key, samples);
    const id = sound.play();
    sound.volume(volume, id);
    sound.rate(rate, id);
    return id;
  } catch (_) {
    return 0;
  }
}

const chessSelect = mixSamples([
  { samples: renderTone({ freq: 620, duration: 0.045, type: "triangle", volume: 0.18, noise: 0.12 }) }
]);
const chessMove = mixSamples([
  { samples: renderTone({ freq: 180, duration: 0.09, type: "sine", volume: 0.34, noise: 0.22 }) },
  { delay: 0.012, samples: renderTone({ freq: 420, duration: 0.05, type: "triangle", volume: 0.16 }) }
]);
const chessCapture = mixSamples([
  { samples: renderTone({ freq: 140, duration: 0.12, type: "sine", volume: 0.4, noise: 0.35 }) },
  { delay: 0.03, samples: renderTone({ freq: 260, duration: 0.08, type: "triangle", volume: 0.22, noise: 0.18 }) }
]);
const chessCheck = mixSamples([
  { samples: renderTone({ freq: 520, duration: 0.09, type: "square", volume: 0.16 }) },
  { delay: 0.1, samples: renderTone({ freq: 780, duration: 0.12, type: "square", volume: 0.16 }) }
]);
const chessUndo = mixSamples([
  { samples: renderTone({ freq: 360, duration: 0.08, type: "triangle", volume: 0.2, slideTo: 240 }) }
]);
const chessHint = mixSamples([
  { samples: renderTone({ freq: 660, duration: 0.08, type: "sine", volume: 0.22 }) },
  { delay: 0.07, samples: renderTone({ freq: 880, duration: 0.1, type: "sine", volume: 0.2 }) }
]);
const chessWrong = mixSamples([
  { samples: renderTone({ freq: 180, duration: 0.12, type: "sawtooth", volume: 0.16, slideTo: 110 }) }
]);
const chessWin = mixSamples([
  { samples: renderTone({ freq: 523, duration: 0.14, type: "triangle", volume: 0.24 }) },
  { delay: 0.1, samples: renderTone({ freq: 659, duration: 0.14, type: "triangle", volume: 0.24 }) },
  { delay: 0.2, samples: renderTone({ freq: 784, duration: 0.16, type: "triangle", volume: 0.26 }) },
  { delay: 0.32, samples: renderTone({ freq: 1046, duration: 0.28, type: "triangle", volume: 0.28 }) }
]);
const chessLose = mixSamples([
  { samples: renderTone({ freq: 392, duration: 0.16, type: "triangle", volume: 0.18 }) },
  { delay: 0.14, samples: renderTone({ freq: 330, duration: 0.18, type: "triangle", volume: 0.16 }) },
  { delay: 0.3, samples: renderTone({ freq: 262, duration: 0.26, type: "triangle", volume: 0.16 }) }
]);

export const chessSfx = {
  select(enabled = true) { if (enabled) play("chess-select", chessSelect, { volume: 0.7 }); },
  move(enabled = true) { if (enabled) play("chess-move", chessMove, { volume: 0.9 }); },
  capture(enabled = true) { if (enabled) play("chess-capture", chessCapture, { volume: 1 }); },
  check(enabled = true) { if (enabled) play("chess-check", chessCheck, { volume: 0.85 }); },
  undo(enabled = true) { if (enabled) play("chess-undo", chessUndo, { volume: 0.75 }); },
  hint(enabled = true) { if (enabled) play("chess-hint", chessHint, { volume: 0.8 }); },
  wrong(enabled = true) { if (enabled) play("chess-wrong", chessWrong, { volume: 0.7 }); },
  win(enabled = true) { if (enabled) play("chess-win", chessWin, { volume: 0.95 }); },
  lose(enabled = true) { if (enabled) play("chess-lose", chessLose, { volume: 0.8 }); }
};

const typeHit = mixSamples([
  { samples: renderTone({ freq: 740, duration: 0.045, type: "triangle", volume: 0.22, noise: 0.28 }) },
  { delay: 0.008, samples: renderTone({ freq: 1180, duration: 0.03, type: "sine", volume: 0.12 }) }
]);
const typeCoin = mixSamples([
  { samples: renderTone({ freq: 988, duration: 0.07, type: "sine", volume: 0.24 }) },
  { delay: 0.06, samples: renderTone({ freq: 1319, duration: 0.12, type: "sine", volume: 0.22 }) }
]);
const typeTurbo = mixSamples([
  { samples: renderTone({ freq: 280, duration: 0.26, type: "sawtooth", volume: 0.16, slideTo: 920 }) },
  { delay: 0.05, samples: renderTone({ freq: 560, duration: 0.2, type: "triangle", volume: 0.16, slideTo: 1280 }) }
]);
const typeSlip = mixSamples([
  { samples: renderTone({ freq: 420, duration: 0.16, type: "sawtooth", volume: 0.18, slideTo: 130, noise: 0.2 }) },
  { delay: 0.14, samples: renderTone({ freq: 150, duration: 0.12, type: "triangle", volume: 0.2, slideTo: 90 }) }
]);
const typeWin = mixSamples([
  { samples: renderTone({ freq: 523, duration: 0.16, type: "triangle", volume: 0.24 }) },
  { delay: 0.09, samples: renderTone({ freq: 659, duration: 0.16, type: "triangle", volume: 0.24 }) },
  { delay: 0.18, samples: renderTone({ freq: 784, duration: 0.16, type: "triangle", volume: 0.26 }) },
  { delay: 0.27, samples: renderTone({ freq: 1046, duration: 0.18, type: "triangle", volume: 0.26 }) },
  { delay: 0.38, samples: renderTone({ freq: 1318, duration: 0.28, type: "triangle", volume: 0.28 }) }
]);
const typeLose = mixSamples([
  { samples: renderTone({ freq: 392, duration: 0.18, type: "sawtooth", volume: 0.14 }) },
  { delay: 0.14, samples: renderTone({ freq: 349, duration: 0.18, type: "sawtooth", volume: 0.13 }) },
  { delay: 0.28, samples: renderTone({ freq: 311, duration: 0.2, type: "sawtooth", volume: 0.12 }) },
  { delay: 0.44, samples: renderTone({ freq: 261, duration: 0.28, type: "triangle", volume: 0.14 }) }
]);
const typeBell = mixSamples([
  { samples: renderTone({ freq: 1560, duration: 0.1, type: "sine", volume: 0.22 }) },
  { delay: 0.12, samples: renderTone({ freq: 1560, duration: 0.14, type: "sine", volume: 0.2 }) }
]);
const typeSiren = mixSamples([
  { samples: renderTone({ freq: 660, duration: 0.18, type: "sawtooth", volume: 0.14, slideTo: 960 }) },
  { delay: 0.18, samples: renderTone({ freq: 960, duration: 0.2, type: "sawtooth", volume: 0.14, slideTo: 660 }) }
]);
const typeHeli = mixSamples([
  { samples: renderTone({ freq: 440, duration: 0.1, type: "triangle", volume: 0.18 }) },
  { delay: 0.07, samples: renderTone({ freq: 554, duration: 0.1, type: "triangle", volume: 0.18 }) },
  { delay: 0.14, samples: renderTone({ freq: 659, duration: 0.1, type: "triangle", volume: 0.18 }) },
  { delay: 0.21, samples: renderTone({ freq: 880, duration: 0.12, type: "triangle", volume: 0.2 }) },
  { delay: 0.3, samples: renderTone({ freq: 1108, duration: 0.16, type: "triangle", volume: 0.2 }) }
]);
const typeBox = mixSamples([
  { samples: renderTone({ freq: 523, duration: 0.08, type: "square", volume: 0.12 }) },
  { delay: 0.055, samples: renderTone({ freq: 659, duration: 0.08, type: "square", volume: 0.12 }) },
  { delay: 0.11, samples: renderTone({ freq: 784, duration: 0.08, type: "square", volume: 0.12 }) },
  { delay: 0.165, samples: renderTone({ freq: 1046, duration: 0.1, type: "square", volume: 0.12 }) }
]);
const typeFreeze = mixSamples([
  { samples: renderTone({ freq: 1400, duration: 0.22, type: "sine", volume: 0.18, slideTo: 420 }) }
]);
const typeBuy = mixSamples([
  { samples: renderTone({ freq: 659, duration: 0.1, type: "triangle", volume: 0.2 }) },
  { delay: 0.08, samples: renderTone({ freq: 880, duration: 0.1, type: "triangle", volume: 0.2 }) },
  { delay: 0.16, samples: renderTone({ freq: 1175, duration: 0.14, type: "triangle", volume: 0.22 }) }
]);

const HIT_NOTES = [523, 587, 659, 784, 880, 1046];

export const typingSfx = {
  hit(combo, enabled = true) {
    if (!enabled) return;
    const rate = HIT_NOTES[Math.min(combo, HIT_NOTES.length - 1)] / 740;
    play("type-hit", typeHit, { volume: 0.85, rate });
  },
  coin(enabled = true) { if (enabled) play("type-coin", typeCoin); },
  turbo(enabled = true) { if (enabled) play("type-turbo", typeTurbo); },
  boxOpen(enabled = true) { if (enabled) play("type-box", typeBox); },
  freeze(enabled = true) { if (enabled) play("type-freeze", typeFreeze); },
  bikeBell(enabled = true) { if (enabled) play("type-bell", typeBell); },
  siren(enabled = true) { if (enabled) play("type-siren", typeSiren); },
  heli(enabled = true) { if (enabled) play("type-heli", typeHeli); },
  slip(enabled = true) { if (enabled) play("type-slip", typeSlip); },
  buy(enabled = true) { if (enabled) play("type-buy", typeBuy); },
  win(enabled = true) { if (enabled) play("type-win", typeWin); },
  lose(enabled = true) { if (enabled) play("type-lose", typeLose); }
};

export function unlockAudio() {
  try {
    Howler.autoUnlock = true;
    if (Howler.ctx && Howler.ctx.state === "suspended") Howler.ctx.resume();
  } catch (_) {}
}
