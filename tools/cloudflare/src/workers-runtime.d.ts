// Worker で使う Workers 独自の型だけを書く（Node の型と一緒に型検査するため、Workers の型の全体は読み込まない）

interface Fetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** 長さが決まったストリーム。応答に Content-Length が付く */
declare class FixedLengthStream extends TransformStream<Uint8Array, Uint8Array> {
  constructor(expectedLength: number | bigint);
}
