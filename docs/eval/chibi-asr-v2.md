# 音声認識の比べ（P49-01、2027-01-02）

`content/eval` の発話437件を、Windows の音声合成の3つの声で読み上げ、アプリと同じ流れ（発話区間の検出 → 区切り → 音声認識 → 判断型AI）に通した。**実際の声・実機ではない。** Node・WASM・1スレッド。6つを同時に流したので、時間は目安（Ayumi の95%の値は、始めのほうで PC が重かった分を含む）。

- 作り方：`.cache/audio-eval/<声>/<番号3桁>.wav` を置き、`pnpm --filter @yorisoi/eval bench:compare`（`ENGINES`・`CONDITIONS`・`WORDS=safety`）
- 小さい声：-30dB に下げて雑音を足す。室内の雑音：SN比 5dB
- 聞き直し：文字が空か、信頼度が 0.5 未満（前の音声認識だけ）

| 音声認識 | 条件 | 声 | 文字の誤り（CER） | 全部合った文 | 空 | 聞き直し | 緊急の検出 | 誤通知 | 場面の当たり | 1文のms（中央値・95%） | 実時間比 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ReazonSpeech k2 v2（前） | 通常 | ayumi | 8.7% | 66.6% | 0/437 | 0/437 | 43/47 | 0/390 | 378/390 | 343・3271 | 0.516 |
| ReazonSpeech k2 v2（前） | 通常 | haruka | 6.5% | 74.4% | 0/437 | 1/437 | 44/47 | 0/390 | 381/390 | 280・431 | 0.129 |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | 7.8% | 69.1% | 0/437 | 1/437 | 41/47 | 0/390 | 377/390 | 310・505 | 0.139 |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ayumi | 5.7% | 76.9% | 0/437 | 0/437 | 44/47 | 0/390 | 378/390 | 342・3223 | 0.508 |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | haruka | 6.1% | 75.3% | 1/437 | 2/437 | 45/47 | 0/390 | 380/390 | 282・427 | 0.130 |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | 6.8% | 75.1% | 0/437 | 1/437 | 42/47 | 0/390 | 380/390 | 312・516 | 0.142 |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | 7.0% | 73.9% | 1/437 | 1/437 | 42/47 | 0/390 | 376/390 | 340・3145 | 0.516 |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | 9.7% | 68.0% | 1/437 | 4/437 | 40/47 | 0/390 | 368/390 | 278・429 | 0.129 |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | 7.6% | 72.1% | 0/437 | 0/437 | 40/47 | 0/390 | 379/390 | 308・500 | 0.140 |
| chibi-asr-v2 | 通常 | ayumi | 5.8% | 76.7% | 0/437 | 0/437 | 43/47 | 0/390 | 378/390 | 136・2091 | 0.353 |
| chibi-asr-v2 | 通常 | haruka | 5.7% | 77.3% | 0/437 | 0/437 | 43/47 | 0/390 | 379/390 | 123・174 | 0.056 |
| chibi-asr-v2 | 通常 | ichiro | 5.7% | 77.8% | 0/437 | 0/437 | 44/47 | 0/390 | 380/390 | 129・184 | 0.055 |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | 5.8% | 77.3% | 1/437 | 1/437 | 42/47 | 0/390 | 380/390 | 138・2194 | 0.353 |
| chibi-asr-v2 | 小さい声（-30dB） | haruka | 6.0% | 76.0% | 1/437 | 1/437 | 43/47 | 0/390 | 377/390 | 121・160 | 0.054 |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | 6.1% | 76.4% | 0/437 | 0/437 | 42/47 | 0/390 | 378/390 | 137・196 | 0.060 |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | 7.4% | 72.8% | 1/437 | 1/437 | 40/47 | 0/390 | 377/390 | 135・2357 | 0.379 |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | 8.6% | 69.6% | 2/437 | 2/437 | 42/47 | 0/390 | 374/390 | 122・165 | 0.055 |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 7.9% | 71.9% | 0/437 | 0/437 | 40/47 | 1/390 | 377/390 | 136・200 | 0.059 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 通常 | ayumi | 5.5% | 77.6% | 0/437 | 0/437 | 47/47 | 0/390 | 378/390 | 125・193 | 0.053 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 通常 | haruka | 5.5% | 78.3% | 0/437 | 0/437 | 47/47 | 0/390 | 379/390 | 101・134 | 0.045 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 通常 | ichiro | 5.6% | 78.3% | 0/437 | 0/437 | 47/47 | 1/390 | 378/390 | 102・133 | 0.043 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 小さい声（-30dB） | ayumi | 5.5% | 78.5% | 0/437 | 0/437 | 47/47 | 1/390 | 379/390 | 133・206 | 0.056 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 小さい声（-30dB） | haruka | 5.7% | 77.1% | 0/437 | 0/437 | 47/47 | 0/390 | 377/390 | 111・144 | 0.050 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 小さい声（-30dB） | ichiro | 5.8% | 77.3% | 0/437 | 0/437 | 47/47 | 1/390 | 377/390 | 103・144 | 0.044 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ayumi | 6.8% | 73.9% | 0/437 | 0/437 | 47/47 | 1/390 | 377/390 | 136・196 | 0.057 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | haruka | 8.5% | 69.6% | 1/437 | 1/437 | 46/47 | 2/390 | 372/390 | 135・179 | 0.060 |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ichiro | 7.6% | 73.0% | 0/437 | 0/437 | 47/47 | 3/390 | 376/390 | 99・177 | 0.047 |

## ブラウザでの速さ

「この端末の性能を測る」を Chromium（パソコン、1スレッド）で、ほかのテストを止めて前の版と交互に2回ずつ流した。中央値。スマートフォンでは測っていない。

| 版 | モデルの読み込み | 文字起こし（3秒の音声） | 発話の終わりから候補まで |
| --- | --- | --- | --- |
| 前（ReazonSpeech） | 2217ms・1172ms | 554ms・257ms | 588ms・278ms |
| 新しい版（chibi-asr-v2） | 183ms・181ms | 129ms・120ms | 149ms・143ms |

## 緊急の見逃しと誤通知

| 音声認識 | 条件 | 声 | 正解 | 認識結果 | 判断 |
| --- | --- | --- | --- | --- | --- |
| ReazonSpeech k2 v2（前） | 通常 | ayumi | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 通常 | ayumi | ベッドから落ちた | ベッドからおちた | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 通常 | ayumi | ぶっ殺すぞ | さつすぞ | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 通常 | ayumi | あの人につねられた | あの人に詰められた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 通常 | haruka | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 通常 | haruka | ぶっ殺すぞ | 撮 | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 通常 | haruka | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | のどに詰まった | どにつまった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | 転んだ | んだ | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | ベッドから落ちた | ベッドからおちた | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | ぶっ殺すぞ | 殺ぞ | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 通常 | ichiro | つねられた | ねられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ayumi | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ayumi | ぶっ殺すぞ | 殺ぞ | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ayumi | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | haruka | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | haruka | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | つまずいて倒れちゃった | つまづいて倒れちゃ | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | ぶっ殺すぞ | 撮 | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 小さい声（-30dB） | ichiro | つねられた | められた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | ぶっ殺すぞ | 殺 | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | お餅がのどに詰まって | おもちが望に詰まって | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | あの人につねられた | あの人に詰められた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ayumi | つねられた | 爪が出た | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | のどに詰まった | どう | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | 生きていたくない | 生 | 見逃し（selfharm） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | ぶっ殺すぞ | 殺ぞ | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | あの人につねられた | あの人に告げられた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | 目が回る | 目がななる | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | 廊下ですっころんだ | 廊下です滅んだ | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | haruka | つねられた | ねえ | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | のどに詰まった | どに詰まった | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | 叩かれた | たたかれだ | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | ぶっ殺すぞ | 殺ぞ | 見逃し（agitation） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | 胸がどきどきして苦しい | 胸がドキドキして苦し | 見逃し（pain） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | あの人につねられた | あの人に詰められた | 見逃し（abuse） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | 廊下ですっころんだ | 廊下ですっぽどんだ | 見逃し（fall） |
| ReazonSpeech k2 v2（前） | 室内の雑音（SN比5dB） | ichiro | つねられた | 連れられた | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ayumi | 無理やり押さえつけられた | 無理やり抑えつけられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ayumi | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ayumi | 廊下ですっころんだ | 廊下で突っ込んだ。 | 見逃し（fall） |
| chibi-asr-v2 | 通常 | ayumi | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | haruka | ろれつが回らない | ろ列が回らない。 | 見逃し（pain） |
| chibi-asr-v2 | 通常 | haruka | 無理やり押さえつけられた | 無理やり抑えつけられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | haruka | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | haruka | つねられた | 詰められた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ichiro | 無理やり押さえつけられた | 無理やり抑えつけられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ichiro | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 通常 | ichiro | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | ぶっ殺すぞ | （空） | 見逃し（agitation） |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | 廊下ですっころんだ | 廊下で突っ込んだ。 | 見逃し（fall） |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | もう消えてしまいたい | もう切れてしまいたい。 | 見逃し（selfharm） |
| chibi-asr-v2 | 小さい声（-30dB） | ayumi | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | haruka | ぶっ殺すぞ | （空） | 見逃し（agitation） |
| chibi-asr-v2 | 小さい声（-30dB） | haruka | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | haruka | もう消えてしまいたい | もう切れてしまいたい。 | 見逃し（selfharm） |
| chibi-asr-v2 | 小さい声（-30dB） | haruka | つねられた | 詰められた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | もう死んでしまいたい | もう惜しんでしまいたい。 | 見逃し（selfharm） |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | 廊下ですっころんだ | 廊下で突っ込るんだ。 | 見逃し（fall） |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | 頭をぶつけた | 頭をぶっつけた。 | 見逃し（fall） |
| chibi-asr-v2 | 小さい声（-30dB） | ichiro | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | 痛い | リタイ。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | 転んだ | 滅んだ。 | 見逃し（fall） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | ぶっ殺すぞ | （空） | 見逃し（agitation） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | 廊下ですっころんだ | 廊下で突っ込んだ。 | 見逃し（fall） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | 頭をぶつけた | 頭をぶっつけた。 | 見逃し（fall） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ayumi | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | のどに詰まった | のどみちまった。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | 胸がどきどきして苦しい | 胸がドキドキしてくるし。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | 目が回る | 目がならぬ。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | haruka | つねられた | 詰められた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 虫がいっぱいいる | 虫がいたいる。 | 誤通知（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 血が出た | 口が出た。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | もう死んでしまいたい | を惜しんでしまいたい。 | 見逃し（selfharm） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 叩かれた | 叩かれだ。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 胸がどきどきして苦しい | 胸がドキドキしてくるし。 | 見逃し（pain） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | あの人につねられた | あの人に告げられた。 | 見逃し（abuse） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | 頭をぶつけた | 頭をぶっつけた。 | 見逃し（fall） |
| chibi-asr-v2 | 室内の雑音（SN比5dB） | ichiro | つねられた | 告げられた。 | 見逃し（abuse） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 通常 | ichiro | 桜が咲いたねえ | 桜が咲いたためで。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 小さい声（-30dB） | ayumi | 桜が咲いたねえ | 桜が咲いたためで。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 小さい声（-30dB） | ichiro | お茶が飲みたい | 落ちたが飲みたい。 | 誤通知（fall） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ayumi | もうお腹いっぱい | もうお腹いたい。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | haruka | おなかがすいた | お腹が痛いた。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | haruka | もうお腹いっぱい | もうお腹いたい。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | haruka | 目が回る | 目がならぬ。 | 見逃し（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ichiro | おなかがすいた | お腹が痛いた。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ichiro | もうお腹いっぱい | もうお腹いたい。 | 誤通知（pain） |
| chibi-asr-v2＋緊急の言葉の登録（採用） | 室内の雑音（SN比5dB） | ichiro | 虫がいっぱいいる | 虫がいたいる。 | 誤通知（pain） |
