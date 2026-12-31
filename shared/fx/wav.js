export function wavDataUri(samples, sampleRate = 22050) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export function renderTone({
  freq = 440,
  duration = 0.12,
  type = "sine",
  volume = 0.28,
  slideTo = null,
  noise = 0,
  sampleRate = 22050
} = {}) {
  const length = Math.max(1, Math.floor(duration * sampleRate));
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const p = i / length;
    const f = slideTo ? freq * Math.pow(slideTo / freq, p) : freq;
    const env = Math.pow(1 - p, 1.6);
    let wave = 0;
    if (type === "square") wave = Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1;
    else if (type === "triangle") wave = 2 * Math.abs(2 * ((f * t) % 1) - 1) - 1;
    else if (type === "sawtooth") wave = 2 * ((f * t) % 1) - 1;
    else wave = Math.sin(2 * Math.PI * f * t);
    const n = noise ? (Math.random() * 2 - 1) * noise : 0;
    samples[i] = (wave * (1 - noise) + n) * volume * env;
  }
  return samples;
}

export function mixSamples(parts, sampleRate = 22050) {
  const length = Math.max(...parts.map((part) => Math.floor((part.delay || 0) * sampleRate) + part.samples.length));
  const out = new Float32Array(length);
  for (const part of parts) {
    const start = Math.floor((part.delay || 0) * sampleRate);
    for (let i = 0; i < part.samples.length; i++) out[start + i] += part.samples[i];
  }
  return out;
}
