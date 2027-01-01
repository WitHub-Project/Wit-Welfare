/**
 * AI の Worker（P5-02・P5-03・P5-06・P5-07）：発話区間検出・音声認識・文の埋め込み・判断型AIを1つの Worker で動かす
 * （onnxruntime-web の WASM を1つにまとめ、メモリを抑える）。音声は保存しない
 */
import * as Comlink from 'comlink';
import * as ort from 'onnxruntime-web/wasm';
import type { ContentBundle, EmbeddingIndex } from '@yorisoi/content-schema';
import {
  Engine,
  canonicalText,
  checkSafety,
  normalizeText,
  loadVectors,
  type AnalyzeInput,
  type ConsultInput,
  type ConversationMemo,
  type PatientContext,
  type SoundEvent,
} from '@yorisoi/engine';
import { createEmbedder, type Embedder } from '@withub-project/witcore/embed';
import { loadChibiAsrV2, type ChibiAsrV2 } from '@withub-project/witcore/chibi/asr-v2';
import { Segmenter, SileroVad, VAD_WINDOW } from '@withub-project/witcore/speech';
import { systemClock } from '@yorisoi/shared';
import type { CaptureMode, DownloadProgress, ModelFile, ModelGroup, SpeechEvent } from '../ai/types';
import { ModelStore } from './models';
import { SoundDetector, rmsOf } from './sound';

const BASE = new URL(import.meta.env.BASE_URL, self.location.origin).href;
// WASM は onnxruntime-web の同梱版が import.meta.url から読む（Vite が assets に出力し、事前キャッシュする）
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const models = new ModelStore(BASE);
let engine: Engine | null = null;
let embedder: Embedder | null = null;
let vad: SileroVad | null = null;
let asr: ChibiAsrV2 | null = null;
/** 音声認識に登録する語：緊急の言葉。「つねられた」などの聞き違いで、危険の知らせを逃さないように（ADR-0032） */
let words: string[] = [];
let segmenter = new Segmenter();
const sound = new SoundDetector();
let mode: CaptureMode = 'patient';
let segmentMode: CaptureMode = 'patient';
let emit: ((e: SpeechEvent) => void) | null = null;
let audioPort: MessagePort | null = null;
let queue: Promise<void> = Promise.resolve();
let pendingSounds: SoundEvent[] = [];
let levelAcc = 0;
let levelN = 0;

async function embed(text: string): Promise<Float32Array | undefined> {
  if (!embedder || !text.trim()) return undefined;
  return (await embedder.embed([text]))[0];
}

function send(e: SpeechEvent) {
  emit?.(e);
}

async function onFrame(frame: Float32Array) {
  if (!vad) return;
  const prob = await vad.process(frame);
  levelAcc += rmsOf(frame);
  levelN++;
  if (levelN >= 16) {
    send({ type: 'level', rms: levelAcc / levelN, speaking: segmenter.speaking });
    levelAcc = 0;
    levelN = 0;
  }
  const s = sound.push(frame, prob);
  if (s.length) {
    pendingSounds.push(...s);
    send({ type: 'sound', sounds: s });
  }
  for (const ev of segmenter.push(frame, prob)) {
    if (ev.type === 'start') {
      segmentMode = mode;
      send({ type: 'speech-start', mode });
    } else if (ev.type === 'end') {
      await finishSegment(ev.samples, ev.durationMs, segmentMode);
    }
  }
}

async function finishSegment(samples: Float32Array, durationMs: number, m: CaptureMode) {
  const sounds = [...new Set([...pendingSounds, ...sound.pushSegment(samples)])];
  pendingSounds = [];
  if (m === 'caregiver') {
    // 介護者の発話は判断に使わないため、文字にしない
    send({ type: 'caregiver-speech', durationMs });
    return;
  }
  if (!asr) return;
  const r = await asr.transcribe(samples, { words });
  send({ type: 'transcript', mode: m, text: r.text, durationMs, elapsedMs: r.elapsedMs, sounds });
}

const api = {
  /** 判断型AIの準備（モデルがなくても、語の一致で動く） */
  async init(content: ContentBundle, embeddings: { index: EmbeddingIndex; bytes: Uint8Array } | null, modelFiles: ModelFile[]): Promise<void> {
    models.setVerified(modelFiles);
    void models.prune().catch(() => undefined); // 使わなくなったモデルを消す。失敗しても次に開いたときに試す
    const vectors = embeddings ? loadVectors(embeddings.index, embeddings.bytes) : null;
    engine = new Engine(content, vectors, systemClock);
    // 「出かける」などの徘徊の語は、言葉だけでは緊急にしないので登録しない
    words = content.safety.utterance.filter((g) => g.kind !== 'wandering').flatMap((g) => g.words);
  },

  async modelsCached(group: ModelGroup): Promise<boolean> {
    try {
      return await models.isCached(group);
    } catch {
      return false;
    }
  },

  async modelSize(group: ModelGroup): Promise<number> {
    return (await models.group(group)).reduce((n, f) => n + f.size, 0);
  },

  async downloadModels(group: ModelGroup, onProgress: (p: DownloadProgress) => void): Promise<void> {
    await models.download(group, onProgress);
  },

  async loadEmbedder(): Promise<boolean> {
    if (embedder) return true;
    if (!(await models.isCached('embed'))) return false;
    const files = await models.group('embed');
    const e = createEmbedder({
      ort,
      loadModel: async ({ id }) => {
        const f = files.find((x) => x.id === id);
        if (!f) throw new Error(`モデル ${id} が一覧にありません`);
        return models.bytes(f);
      },
    });
    await e.init({ tier: 'standard' }); // 準備運転を含む
    embedder = e;
    return true;
  },

  async loadSpeech(): Promise<boolean> {
    if (vad && asr) return true;
    if (!(await models.isCached('speech'))) return false;
    const [v, a] = await models.group('speech');
    vad ??= await SileroVad.create(ort, await models.bytes(v!));
    // 準備運転。動かない端末では、話したあとではなく、ここで分かるようにする
    await vad.process(new Float32Array(VAD_WINDOW));
    vad.reset();
    const r = await loadChibiAsrV2({ loadModel: () => models.bytes(a!) }); // 中身は witcore がハッシュで確かめる
    await r.transcribe(new Float32Array(16000), { words });
    asr = r;
    return true;
  },

  /** 性能の計測（P9-05）：渡した音声（16kHz）を区間検出と文字起こしに通し、時間を測る。結果は端末の外へ出さない */
  async benchSpeech(samples: Float32Array): Promise<{ text: string; vadMs: number; asrMs: number }> {
    if (!vad || !asr) throw new Error('音声認識の準備ができていません');
    vad.reset();
    let t0 = performance.now();
    for (let i = 0; i + VAD_WINDOW <= samples.length; i += VAD_WINDOW) await vad.process(samples.subarray(i, i + VAD_WINDOW));
    const vadMs = performance.now() - t0;
    vad.reset();
    t0 = performance.now();
    const r = await asr.transcribe(samples, { words });
    return { text: r.text, vadMs, asrMs: performance.now() - t0 };
  },

  status() {
    return { engine: Boolean(engine), embedder: Boolean(embedder), speech: Boolean(vad && asr) };
  },

  /** 安全チェックだけを先に行う（選択より先に知らせる） */
  safety(text: string, opts: { soundEvents?: SoundEvent[]; nonverbal?: string[] }) {
    if (!engine) throw new Error('判断型AIの準備ができていません');
    return checkSafety(engine.index, text, opts);
  },

  async analyze(input: AnalyzeInput, ctx: PatientContext | null, memo: ConversationMemo) {
    if (!engine) throw new Error('判断型AIの準備ができていません');
    const t0 = performance.now();
    // 埋め込みは、言いかえ辞書でそろえた文で計算する（事前計算と同じ条件）
    const canonical = input.text ? canonicalText(engine.index, normalizeText(input.text)).canonical : '';
    const queryVector = canonical ? await embed(canonical) : undefined;
    const r = engine.analyze({ ...input, queryVector }, ctx, memo);
    return { ...r, elapsedMs: performance.now() - t0 };
  },

  async consult(input: ConsultInput) {
    if (!engine) throw new Error('判断型AIの準備ができていません');
    return engine.consult({ ...input, queryVector: await embed(input.text) });
  },

  rephrase(text: string) {
    if (!engine) throw new Error('判断型AIの準備ができていません');
    return engine.rephrase(text);
  },

  // ---- 音声 ----
  onEvents(cb: (e: SpeechEvent) => void) {
    emit = cb;
  },

  attachAudio(port: MessagePort, opts: { endSilenceMs: number }) {
    audioPort?.close();
    audioPort = port;
    segmenter = new Segmenter({ endSilenceMs: opts.endSilenceMs });
    sound.reset();
    vad?.reset();
    pendingSounds = [];
    port.onmessage = (e: MessageEvent<Float32Array>) => {
      const frame = e.data;
      if (!(frame instanceof Float32Array) || frame.length !== VAD_WINDOW) return;
      queue = queue.then(() => onFrame(frame)).catch((err: unknown) => send({ type: 'error', message: String(err) }));
    };
  },

  /** ボタンの押下・解除。区間の途中で状態が変わったら、そこで区切る */
  setMode(next: CaptureMode) {
    queue = queue.then(async () => {
      if (next !== mode && segmenter.speaking) {
        for (const ev of segmenter.flush()) if (ev.type === 'end') await finishSegment(ev.samples, ev.durationMs, segmentMode);
      }
      mode = next;
    });
    return queue;
  },

  /** ボタンを離したとき：今の区間をすぐに締める */
  flush() {
    queue = queue.then(async () => {
      for (const ev of segmenter.flush()) if (ev.type === 'end') await finishSegment(ev.samples, ev.durationMs, segmentMode);
    });
    return queue;
  },

  detachAudio() {
    audioPort?.close();
    audioPort = null;
    segmenter.reset();
  },
};

export type AiApi = typeof api;
// 1つの Worker で1回だけ公開する。iPhone の Safari は入口を2回動かすことがあり、準備していない2つ目が先に答えてしまう（ADR-0032）
const scope = globalThis as { yorisoiAiExposed?: boolean };
if (!scope.yorisoiAiExposed) {
  scope.yorisoiAiExposed = true;
  Comlink.expose(api);
}
