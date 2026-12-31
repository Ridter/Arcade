import { Engine } from "../../shared/chess/engine.js";

self.onmessage = (event) => {
  const { id, snapshot, depth, noise } = event.data || {};
  try {
    const e = new Engine();
    e.loadSnapshot(snapshot);
    const move = e.search(depth, noise);
    self.postMessage({
      id,
      move: move ? { from: move.from, to: move.to, flag: move.flag, promo: move.promo } : null
    });
  } catch (err) {
    self.postMessage({ id, error: err?.message || "search failed" });
  }
};
