# ライセンス台帳（P0-07・P9-09）

依存パッケージ（npm）の一覧は自動で作る：[licenses-deps.md](licenses-deps.md)（`node scripts/check-licenses.mjs --write docs/licenses-deps.md`）。
CI は、強いコピーレフト（GPL・AGPL・SSPL など）の依存が本番依存に入ると失敗する。

## 同梱するAIモデル・辞書

| 対象 | 取得元 | ライセンス | 確認状況 |
| --- | --- | --- | --- |
| ruri-v3-30m（ONNX変換版） | `sirasagi62/ruri-v3-30m-ONNX`（元：`cl-nagoya/ruri-v3-30m`、ModernBERT-Ja は MIT） | Apache-2.0 | モデルカードで確認済み。法務の最終確認は【人】 |
| chibi-asr-v2（int8） | `simulacra-inc/chibi-asr-v2` | Apache-2.0 | モデルカードで確認済み。学習データは ReazonSpeech v2（著作権法30条の4による利用、再配布なし）と YODAS 3.1（CC BY 4.0）と書かれている。利用条件は法務確認【人】 |
| chibi-runtime | `simulacra-inc/chibi-runtime` | Apache-2.0 | 確認済み（NOTICE ファイルはない） |
| ReazonSpeech k2 v2（前の版の画面のためだけに置く：ADR-0032） | `reazon-research/reazonspeech-k2-v2` | Apache-2.0 | モデルカードで確認済み。学習データ（ReazonSpeechコーパス）の利用条件は法務確認【人】 |
| Silero VAD v5 | `snakers4/silero-vad` | MIT | 確認済み |
| onnxruntime-web | Microsoft | MIT | 確認済み |
| Transformers.js | Hugging Face | Apache-2.0 | 確認済み |

利用者には、設定の「ライセンス」（`apps/web/public/licenses.txt`）で見せる。モデルや、それを動かす部品を替えたら、このファイルも直す。

## 同梱する文字の形

| 対象 | 取得元 | ライセンス | 確認状況 |
| --- | --- | --- | --- |
| Zen Maru Gothic（500・700。使う字だけに分けた woff2、`apps/web/public/fonts/`） | Google Fonts（`googlefonts/zen-marugothic`） | SIL OFL 1.1（`apps/web/public/fonts/OFL.txt`） | 確認済み |

## 同梱しないもの

| 対象 | 理由 |
| --- | --- |
| Moonshine tiny ja | ライセンスが「other」（Moonshine AI Community License）。商用条件の確認が済むまで同梱しない |
| Whisper | 30秒窓のため遅延の目標に合わない（ADR-0003）。ライセンス上の問題はない（MIT） |

## コンテンツ

| 対象 | 出どころ | 扱い |
| --- | --- | --- |
| 定型文・ケース別アドバイス・辞書 | 一覧xlsx（認知症ケアの文献をもとにした原案） | 文献の著作権と引用の範囲の確認は【人】。監修前の原案として「デモ版」と明示して公開する |
