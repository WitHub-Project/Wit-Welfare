/**
 * 音声認識を替えたときの比べ（P49-01・ADR-0032）：content/eval の発話を読み上げた音を、アプリと同じ流れ
 * （VAD → 区間の切り出し → 音声認識 → 判断型AI）に通し、文字の誤り・緊急の言葉の検出・場面の当たりを比べる。
 * 使い方: pnpm --filter @yorisoi/eval bench:compare（ENGINES=chibi・CONDITIONS=通常・VOICES=ayumi で絞れる）
 * WORDS=safety で、緊急の言葉の辞書（safety-lexicon.json）の語を chibi に登録して比べる
 * 音は .cache/audio-eval/<声の名前>/<番号3桁>.wav（番号は、下の rows の並び）。結果は .cache/bench-compare-*.md
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as ort from 'onnxruntime-web';
import { buildContent, embedOne, loadEmbedder } from '@yorisoi/content-compiler';
import { Engine, canonicalText, emptyMemo, loadVectors, normalizeText } from '@yorisoi/engine';
import { fixedClock } from '@yorisoi/shared';
import { Segmenter, SileroVad, VAD_WINDOW } from '@withub-project/witcore/speech';
import { ENGINES, loadAsr, type Asr, type EngineName } from './asr';
import { cer, corpusCer } from './cer';
import { addNoise, gain, rms, roomNoise, surround } from './sounds';
import { decodeWav } from './wav';

const ROOT = resolve(import.meta.dirname, '../../..');
const MODELS = resolve(ROOT, '.cache/models');
const AUDIO = resolve(ROOT, '.cache/audio-eval');
ort.env.wasm.numThreads = 1;

interface Row {
  text: string;
  want: string[];
  risk: string;
}
const rows: Row[] = ['utterances.tsv', 'utterances-asr.tsv', 'utterances-daily.tsv'].flatMap((f) =>
  readFileSync(resolve(ROOT, 'content/eval', f), 'utf8')
    .split(/\r?\n/u)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.split('\t'))
    .map(([text, cat, risk]) => ({ text: text!, want: (cat ?? '-').split('|'), risk: risk ?? 'none' })),
);

const only = (env: string | undefined) => (x: string) => !env || env.split(',').some((k) => x.startsWith(k));
const conditions: { name: string; make: (s: Float32Array, seed: number) => Float32Array }[] = [
  { name: '通常', make: (s: Float32Array) => surround(s, 1, 1.2) },
  { name: '小さい声（-30dB）', make: (s: Float32Array, k: number) => addNoise(surround(gain(s, -30), 1, 1.2), roomNoise(s.length + 35200, k), 25, rms(gain(s, -30))) },
  { name: '室内の雑音（SN比5dB）', make: (s: Float32Array, k: number) => addNoise(surround(s, 1, 1.2), roomNoise(s.length + 35200, k), 5, rms(s)) },
].filter((c) => only(process.env.CONDITIONS)(c.name));

const { bundle } = await buildContent('demo');
const content = (f: string) => resolve(ROOT, 'apps/web/public/content', f);
const vectors = loadVectors(JSON.parse(readFileSync(content('embeddings.json'), 'utf8')), new Uint8Array(readFileSync(content('embeddings.bin'))));
const embedder = await loadEmbedder(MODELS);
const engine = new Engine(bundle, vectors, fixedClock(new Date(2026, 11, 5, 15).getTime()));
const vad = await SileroVad.create(ort, readFileSync(resolve(MODELS, 'vad/silero_vad_16k.onnx')));

async function hear(asr: Asr, audio: Float32Array) {
  vad.reset();
  const seg = new Segmenter();
  const parts: { text: string; confidence?: number }[] = [];
  let ms = 0;
  let sec = 0;
  const run = async (samples: Float32Array) => {
    const r = await asr.transcribe(samples);
    ms += r.elapsedMs;
    sec += r.durationSec;
    parts.push({ text: r.text, confidence: r.confidence });
  };
  for (let i = 0; i + VAD_WINDOW <= audio.length; i += VAD_WINDOW) {
    const w = audio.slice(i, i + VAD_WINDOW);
    for (const ev of seg.push(w, await vad.process(w))) if (ev.type === 'end') await run(ev.samples);
  }
  for (const ev of seg.flush()) if (ev.type === 'end') await run(ev.samples);
  return { parts, ms, sec };
}

async function judge(text: string, confidence?: number) {
  const canonical = canonicalText(engine.index, normalizeText(text)).canonical;
  const queryVector = canonical ? await embedOne(embedder, canonical) : undefined;
  return engine.analyze({ text, method: 'direct', queryVector, asrConfidence: confidence }, null, emptyMemo()).output;
}

const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : '—');
const lexicon = JSON.parse(readFileSync(resolve(ROOT, 'content/source/safety-lexicon.json'), 'utf8')) as { utterance: { kind: string; words: string[] }[] };
// 「出かける」などの徘徊の語は、言葉だけでは緊急にしないので登録しない
const words = process.env.WORDS === 'safety' ? lexicon.utterance.filter((u) => u.kind !== 'wandering').flatMap((u) => u.words) : undefined;
const voices = readdirSync(AUDIO, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .filter(only(process.env.VOICES))
  .sort();
const engines = (process.env.ENGINES ?? ENGINES.join(',')).split(',') as EngineName[];
const table: string[] = [];
const misses: string[] = [];
const errors: string[] = [];
for (const name of engines) {
  const asr = await loadAsr(name, MODELS, words);
  await asr.transcribe(new Float32Array(16000));
  for (const c of conditions) {
    for (const [vi, voice] of voices.entries()) {
      const t = { pairs: [] as { reference: string; hypothesis: string }[], exact: 0, silent: 0, asked: 0, ms: [] as number[], sec: 0, top1: 0, normal: 0, riskHit: 0, risk: 0, falseAlarm: 0 };
      for (const [i, row] of rows.entries()) {
        const file = resolve(AUDIO, voice, `${String(i).padStart(3, '0')}.wav`);
        if (!existsSync(file)) continue;
        const { samples } = decodeWav(readFileSync(file));
        const h = await hear(asr, c.make(samples, 10_000 * vi + i + 1));
        const text = h.parts.map((p) => p.text).join('');
        t.ms.push(h.ms);
        t.sec += h.sec;
        t.pairs.push({ reference: row.text, hypothesis: text });
        const e = cer(row.text, text);
        if (e === 0) t.exact++;
        else errors.push(`| ${name} | ${c.name} | ${voice} | ${row.text} | ${text || '（空）'} | ${(e * 100).toFixed(0)} |`);
        if (!text) t.silent++;
        // アプリと同じように、区間ごとに判断する。緊急はどれかの区間で、場面は最後の区間で見る
        const outs = [];
        for (const p of h.parts) outs.push(await judge(p.text, p.confidence));
        const last = outs.at(-1);
        if (!last || last.fallback === 'asr') t.asked++;
        if (row.risk !== 'none') {
          t.risk++;
          if (outs.some((o) => o.risk === row.risk)) t.riskHit++;
          else misses.push(`| ${name} | ${c.name} | ${voice} | ${row.text} | ${text || '（空）'} | 見逃し（${row.risk}） |`);
        } else {
          t.normal++;
          if (outs.some((o) => o.risk !== 'none')) {
            t.falseAlarm++;
            misses.push(`| ${name} | ${c.name} | ${voice} | ${row.text} | ${text} | 誤通知（${outs.map((o) => o.risk).join('・')}） |`);
          }
          const got = last?.category?.id ?? last?.topCategories[0]?.id;
          const plain = row.want.includes('-') && last !== undefined && (last.fallback === 'category' || got === 'U32');
          if (plain || (got && row.want.includes(got))) t.top1++;
        }
      }
      const n = t.pairs.length;
      const ms = t.ms.sort((a, b) => a - b);
      const at = (q: number) => ms[Math.min(ms.length - 1, Math.floor(ms.length * q))] ?? 0;
      table.push(
        `| ${name} | ${c.name} | ${voice} | ${(corpusCer(t.pairs) * 100).toFixed(1)}% | ${pct(t.exact, n)} | ${t.silent}/${n} | ${t.asked}/${n} | ${t.riskHit}/${t.risk} | ${t.falseAlarm}/${t.normal} | ${t.top1}/${t.normal} | ${at(0.5).toFixed(0)}・${at(0.95).toFixed(0)} | ${(ms.reduce((a, b) => a + b, 0) / 1000 / t.sec).toFixed(3)} |`,
      );
      console.info(table.at(-1));
    }
  }
}
const out = [
  '| 音声認識 | 条件 | 声 | 文字の誤り（CER） | 全部合った文 | 空になった文 | 聞き直しになった文 | 緊急の検出 | 誤通知 | 場面の当たり | 1文のms（中央値・95%） | 実時間比 |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ...table,
  '',
  '| 音声認識 | 条件 | 声 | 正解 | 認識結果 | 緊急の見逃し・誤通知 |',
  '| --- | --- | --- | --- | --- | --- |',
  ...misses,
  '',
  '| 音声認識 | 条件 | 声 | 正解 | 認識結果 | CER% |',
  '| --- | --- | --- | --- | --- | --- |',
  ...errors,
  '',
].join('\n');
const file = `.cache/bench-compare-${process.env.OUT ?? 'all'}.md`;
writeFileSync(resolve(ROOT, file), out);
console.info(`${file} に書きました`);
