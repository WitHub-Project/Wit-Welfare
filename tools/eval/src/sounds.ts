/** 評価で使う音の加工（P13-01）。雑音は決まった順の数列で作るので、毎回同じ結果になる */
export function lcg(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return (x / 4294967296) * 2 - 1;
  };
}
export const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / Math.max(1, a.length));
export const gain = (a: Float32Array, db: number) => a.map((v) => v * 10 ** (db / 20));
/** 低い音に寄った雑音（エアコン・換気扇のような室内の音に近い） */
export function roomNoise(n: number, seed: number): Float32Array {
  const r = lcg(seed);
  const out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    y = 0.95 * y + 0.05 * r();
    out[i] = y * 4 + r() * 0.15;
  }
  return out;
}
export function addNoise(a: Float32Array, noise: Float32Array, snrDb: number, speechRms: number): Float32Array {
  const k = speechRms / 10 ** (snrDb / 20) / Math.max(1e-9, rms(noise));
  return a.map((v, i) => v + noise[i]! * k);
}
/** 前後に無音を足す（区間の切り出しを通すため） */
export function surround(a: Float32Array, beforeSec: number, afterSec: number): Float32Array {
  const out = new Float32Array(a.length + Math.round((beforeSec + afterSec) * 16000));
  out.set(a, Math.round(beforeSec * 16000));
  return out;
}
