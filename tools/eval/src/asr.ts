/**
 * 評価で比べる音声認識（ADR-0032）。
 * - chibi：アプリが使っている chibi-asr-v2（pnpm models:fetch で取る）
 * - reazon：前に使っていた ReazonSpeech k2 v2。配るモデルの一覧からは外したので、比べるときだけ
 *   witcore の speechModels の url から .cache/models/asr に置く
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as ort from 'onnxruntime-web';
import { loadChibiAsrV2 } from '@withub-project/witcore/chibi/asr-v2';
import { TransducerAsr } from '@withub-project/witcore/speech';

export const ENGINES = ['chibi', 'reazon'] as const;
export type EngineName = (typeof ENGINES)[number];

export interface Asr {
  transcribe(samples: Float32Array): Promise<{ text: string; elapsedMs: number; durationSec: number; confidence?: number }>;
}

/** words：chibi に登録する語（出てほしい表記） */
export async function loadAsr(name: EngineName, modelsDir: string, words?: string[]): Promise<Asr> {
  const read = (p: string) => readFileSync(resolve(modelsDir, p));
  if (name === 'chibi') {
    const asr = await loadChibiAsrV2({ loadModel: (f) => Promise.resolve(read(f.path)) });
    return { transcribe: (samples) => asr.transcribe(samples, { words }) };
  }
  return TransducerAsr.create(ort, {
    encoder: read('asr/encoder.int8.onnx'),
    decoder: read('asr/decoder.int8.onnx'),
    joiner: read('asr/joiner.int8.onnx'),
    tokens: read('asr/tokens.txt').toString('utf8'),
  });
}
