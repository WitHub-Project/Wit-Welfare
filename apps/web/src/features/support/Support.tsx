import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../../db/storage';
import { useNavigate } from 'react-router';
import { INTENSITY_LABEL, type Outcome } from '@yorisoi/shared';
import { ai } from '../../ai/client';
import { alertStopped, Listener } from '../../ai/listening';
import type { CaptureMode, SpeechEvent } from '../../ai/types';
import { newId, store } from '../../app/services';
import { useApp } from '../../app/state';
import type { AdviceLogRec } from '../../db/types';
import { can } from '../../lib/permissions';
import { t } from '../../messages/ja';
import { Icon, type IconName } from '../../ui/Icon';
import { Banner, Button, Card, Chip } from '../../ui/kit';
import { EndSheet } from './EndSheet';
import { EmergencyAlert } from './Emergency';
import { AdvicePanel, categoryName, SelectionCard } from './parts';
import { PastTurns } from './PastTurns';
import { Face } from '../../ui/Face';
import { heroSceneAt } from '../../ui/hero-images';
import { useSession } from './session';
import { supportText as M } from '../../messages/screens/support';
import { fmt } from '../../messages/ja';

/** 畳んだ項目の見出し：「▼ 選び直す」と同じく線で囲む（P16-05） */
/** 「場面を直す」「表情・様子」の開け閉めのボタン。横に同じ大きさで並べる（P17-01） */
const TOGGLE_BOX =
  'flex min-h-10 w-full items-center justify-center gap-1 rounded-full bg-soft px-2 py-1 text-sm font-bold';

type SpeechState ='off' | 'loading' | 'on' | 'paused' | 'missing' | 'denied' | 'error';

/**
 * 下の段のボタンの見出し（P44-01）：絵と名前を1行目に、（ ）の中の補足を2行目に置き、ボタンの高さを 64px に抑える。
 * 文字と地の色の差は、昼・夜とも 4.5:1 以上（P46-03）
 */
function BarLabel({ icon, label }: { icon: IconName; label: string }) {
  const at = label.indexOf('（');
  // （ ）も見せる：読み上げの名前（aria-label）と見える文字をそろえるため
  const main = at < 0 ? label : label.slice(0, at);
  const sub = at < 0 ? '' : label.slice(at);
  return (
    <>
      <span className="flex items-center gap-0.5 whitespace-nowrap">
        {/* 幅の狭い画面（拡大表示の iPhone など）では、名前が切れないよう絵を省く */}
        <Icon name={icon} className="size-5 max-[374px]:hidden" />
        {main}
      </span>
      {sub && <span className="whitespace-nowrap text-xs">{sub}</span>}
    </>
  );
}
const BAR_BUTTON =
  'flex min-h-[64px] min-w-0 flex-1 select-none flex-col items-center justify-center rounded-[1.25rem] px-1 text-[0.875rem] font-bold leading-tight sm:min-h-[72px] sm:text-xl';

/** 押している間だけ、またはタップで切り替える（設定 F-12） */
function HoldButton({
  hold: holdProp,
  active,
  idle,
  onStart,
  onEnd,
  icon,
  label,
  className = '',
}: {
  hold: boolean;
  active: boolean;
  /** 聞き取りがまだ始まっていない。押すと聞き取りを始める（P11-02） */
  idle?: () => void;
  onStart: () => void;
  onEnd: () => void;
  icon: IconName;
  label: string;
  className?: string;
}) {
  const down = useRef(false);
  const hold = holdProp && !idle;
  const end = () => {
    if (!down.current) return;
    down.current = false;
    onEnd();
  };
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      className={`${BAR_BUTTON} touch-none ${active ? 'ring-4 ring-brand' : ''} ${className}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!hold) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = true;
        onStart();
      }}
      onPointerUp={hold ? end : undefined}
      onPointerCancel={hold ? end : undefined}
      onClick={() => {
        if (idle) return idle();
        if (hold) return;
        if (active) onEnd();
        else onStart();
      }}
      onKeyDown={(e) => {
        if (hold && (e.key === ' ' || e.key === 'Enter') && !down.current) {
          e.preventDefault();
          down.current = true;
          onStart();
        }
      }}
      onKeyUp={(e) => {
        if (hold && (e.key === ' ' || e.key === 'Enter')) end();
      }}
    >
      <BarLabel icon={icon} label={label} />
    </button>
  );
}

function cellular(): boolean {
  const c = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  return Boolean(c && (c.type === 'cellular' || c.saveData));
}

/** 音声認識のモデルがないとき・読み込めなかったときに、その場で取得して聞き取りを始める（P11-01） */
function SpeechSetup({ onReady }: { onReady: () => void }) {
  const { models, downloadModels, refreshModels } = useApp();
  const m = models.speech;
  const wasDownloading = useRef(false);
  useEffect(() => {
    if (m.state === 'unknown') void refreshModels();
    if (m.state === 'downloading') wasDownloading.current = true;
    if (m.state === 'ready' && wasDownloading.current) {
      wasDownloading.current = false;
      onReady();
    }
  }, [m.state, refreshModels, onReady]);
  const size = m.size ? formatBytes(m.size) : '154MB';
  if (m.state === 'downloading') {
    const pct = m.progress ? Math.floor((m.progress.loaded / m.progress.total) * 100) : 0;
    return (
      <Banner>
        <p role="status">{fmt(M.t28 /* 音声認識のモデルを取得しています（{0}%）… */, pct)}</p>
        <progress max={100} value={pct} className="mt-2 w-full" aria-label={M.t27} />
      </Banner>
    );
  }
  return (
    <Banner tone="warn">
      {m.state === 'error' && m.error ? <p className="mb-2">{fmt(M.t29 /* 音声認識を準備できませんでした：{0} */, m.error)}</p> : <p className="mb-2">{fmt(M.t26 /* 声で聞き取るには… */, size)}</p>}
      <Button
        variant="primary"
        onClick={() => {
          if (m.state === 'ready') return onReady();
          if (cellular() && !window.confirm(fmt(M.t31 /* モバイル通信のようです… */, size))) return;
          void downloadModels('speech');
        }}
      >
        {m.state === 'ready' ? M.t30 /* もう一度試す */ : M.t27 /* 音声認識のモデルを取得する */}
      </Button>
    </Banner>
  );
}

export function Support({ quick: quickInitial = false }: { quick?: boolean }) {
  const nav = useNavigate();
  const { user, patientId, content, settings, loadModels, refreshModels, setBusy } = useApp();
  const s = useSession();
  const [scene] = useState(() => heroSceneAt(new Date()));
  const [ready, setReady] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [speech, setSpeech] = useState<SpeechState>('off');
  const [mode, setModeUi] = useState<CaptureMode>('patient');
  const [level, setLevel] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [quietStreak, setQuietStreak] = useState(0);
  const [text, setText] = useState('');
  const [nonverbal, setNonverbal] = useState<string[]>([]);
  const [voice, setVoice] = useState<'calm' | 'strong' | undefined>();
  const [notice, setNotice] = useState<string | null>(null);
  const [quick, setQuick] = useState(quickInitial);
  /** クイック入力の選択肢を開いているか。選んだら畳む（P11-06） */
  const [quickOpen, setQuickOpen] = useState(true);
  const [quickPicked, setQuickPicked] = useState<string | null>(null);
  /** 「表情・様子」「場面を直す」を開いているか。場面は選んだら、表情・様子は項目と声の強さを選んだら畳む（P16-05・P17-02） */
  const [nonverbalOpen, setNonverbalOpen] = useState(false);
  const [categoryFixOpen, setCategoryFixOpen] = useState(false);
  /** 「直す」を開いているか。中に「場面を直す」「表情・様子」「介護者の発言だった」を入れる（P46-03） */
  const [fixOpen, setFixOpen] = useState(false);
  const [rating, setRating] = useState(false);
  const [micHelpDismissed, setMicHelpDismissed] = useState(false);
  const listener = useRef<Listener | null>(null);
  const mounted = useRef(false);
  /** モデルの読み込み中に一時停止（クイック入力など）を押したら、読み込み後に聞き取りを始めない（P14-01） */
  const pauseWanted = useRef(false);
  /** 聞き取りを始めている途中（マイク・モデルの準備中） */
  const starting = useRef(false);
  /** 押しているボタン（話す・アシスト）。離したときに、アシストなら聞き取りを一時停止する（P15-04） */
  const heldMode = useRef<CaptureMode | null>(null);
  const live = useRef({ nonverbal, voice });
  live.current = { nonverbal, voice };
  const adviceLog = useRef<AdviceLogRec | null>(null);

  // 開始：患者を確かめ、セッションを作り、聞き取りを始める
  useEffect(() => {
    let alive = true;
    mounted.current = true;
    void (async () => {
      if (!patientId || !user || !content) return setBlocked(t.home.noPatient);
      const p = await store.patients.get(patientId);
      if (!alive) return;
      if (!p || p.status !== 'active' || !can(user, 'support', p.id)) return setBlocked(M.t01 /* この方は聞き取りの対象ではありません（「有効」の… */);
      await s.start(p, user, content.bundle);
      if (!alive) return;
      setBusy(true);
      setReady(true);
      if (!quickInitial) await startListening();
    })();
    return () => {
      alive = false;
      mounted.current = false;
      void listener.current?.stop();
      listener.current = null;
      setBusy(false);
      if (useSession.getState().session) void useSession.getState().end(null);
    };
    // 最初の1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startListening() {
    if (listener.current?.active || starting.current) return;
    starting.current = true;
    try {
      await startListeningInner();
    } finally {
      starting.current = false;
      // 始められなかったら、押していたボタンの状態を戻す
      if (!listener.current) {
        heldMode.current = null;
        setModeUi('patient');
      }
    }
  }

  async function startListeningInner() {
    pauseWanted.current = false;
    // 状態は最新のものを見る（取得し終えた直後に呼ばれることがある）
    if (useApp.getState().models.speech.state === 'unknown') await refreshModels();
    if (useApp.getState().models.speech.state !== 'ready') {
      setSpeech('missing');
      return;
    }
    setSpeech('loading');
    if (!(await loadModels('speech'))) {
      // 読み込めなかった理由は SpeechSetup が出す（models.speech.error）
      setSpeech('missing');
      return;
    }
    const l = new Listener();
    try {
      await l.start({
        deviceId: settings.micDeviceId,
        processing: settings.micProcessing,
        endSilenceMs: settings.endSilenceMs,
        onEvent: (e) => void onEvent(e),
        onStopped: (reason) => {
          alertStopped();
          setSpeech('off');
          setNotice(reason === 'hidden' ? t.support.stopped : M.t02 /* マイクが止まりました。もう一度「聞き取り開始」を… */);
        },
      });
      if (!mounted.current) {
        await l.stop();
        return;
      }
      if (pauseWanted.current) {
        await l.stop();
        setSpeech('paused');
        return;
      }
      listener.current = l;
      // 準備中に「アシスト」を押したままなら、その状態で聞き始める（P15-04）
      if (heldMode.current) await l.setMode(heldMode.current);
      setSpeech('on');
    } catch (e) {
      await l.stop().catch(() => undefined);
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      setSpeech(denied ? 'denied' : 'error');
      setNotice(denied ? M.t03 /* マイクの使用が許可されていません。ブラウザの設定… */ : fmt(M.t04 /* マイクを使えませんでした：{0} */, String(e)));
    }
  }

  /** 一時停止（P12-01）：マイクを止める。「開始」で同じ応対の聞き取りを続ける（モデルは読み込んだまま） */
  async function pauseListening() {
    pauseWanted.current = true;
    const l = listener.current;
    listener.current = null;
    holdKey.current = null;
    heldMode.current = null;
    setModeUi('patient');
    setSpeaking(false);
    setLevel(0);
    setSpeech('paused');
    await l?.stop();
  }

  async function onEvent(e: SpeechEvent) {
    const st = useSession.getState();
    switch (e.type) {
      case 'level': {
        setLevel(e.rms);
        setSpeaking(e.speaking);
        const quiet = settings.quietLevel ?? 0.006;
        if (e.speaking) setQuietStreak((n) => (e.rms < quiet ? n + 1 : 0));
        break;
      }
      case 'transcript': {
        const { nonverbal: nv, voice: vo } = live.current;
        if (e.mode === 'assist') {
          const r = await ai().rephrase(e.text);
          await st.submit({ text: r.text, method: 'assist', asrConfidence: e.confidence, emotionHints: r.emotionIds, nonverbal: nv, voice: vo, soundEvents: e.sounds });
        } else {
          await st.submit({ text: e.text, method: 'direct', asrConfidence: e.confidence, nonverbal: nv, voice: vo, soundEvents: e.sounds });
        }
        break;
      }
      case 'sound': {
        // 叫び声・ドアの音は、言葉がなくても安全チェックにかける
        if (e.sounds.some((x) => x === 'scream' || x === 'door')) {
          const r = await ai().safety('', { soundEvents: e.sounds, nonverbal: live.current.nonverbal });
          if (r.risk !== 'none') st.soundAlert(r.risk, []);
        }
        break;
      }
      case 'error':
        setNotice(e.message);
        break;
      default:
        break;
    }
  }

  /** クイック入力に切り替えたら聞き取りを一時停止し、声に戻したら聞き取りを続ける（P14-01） */
  function setQuickMode(on: boolean) {
    setQuick(on);
    setQuickOpen(true);
    if (on) {
      if (speech === 'on' || speech === 'loading') void pauseListening();
    } else if (speech !== 'on' && speech !== 'loading') {
      void startListening();
    }
  }

  async function holdStart(m: CaptureMode) {
    heldMode.current = m;
    setModeUi(m);
    await listener.current?.setMode(m);
  }
  /**
   * ボタンを離したとき：今の区間を締めて、患者の声に戻す。
   * アシスト（復唱）のあとは、ご本人の声を続けて拾わないように聞き取りを一時停止する（P15-04）。
   * 復唱した言葉は flush で文字起こしを終えてから止めるので、失われない
   */
  async function holdEnd() {
    const m = heldMode.current;
    heldMode.current = null;
    await listener.current?.flush();
    setModeUi('patient');
    await listener.current?.setMode('patient');
    if (m === 'assist' && (listener.current?.active || starting.current)) await pauseListening();
  }
  /** アシスト：一時停止中でも、押したらアシストの状態で聞き取りを始める（P15-04。患者の声として扱わない） */
  function assistStart() {
    if (listener.current?.active) return void holdStart('assist');
    if (starting.current) {
      // 準備中に一度離していても、押し直したら止めずにアシストで始める
      pauseWanted.current = false;
      return void holdStart('assist');
    }
    heldMode.current = 'assist';
    setModeUi('assist');
    void startListening();
  }

  async function logAdvice(patch: Partial<Pick<AdviceLogRec, 'opened' | 'checked' | 'helpful'>>) {
    const a = s.turn?.output.advice;
    if (!a || !s.session) return;
    const cur = adviceLog.current?.caseId === a.advice.id && adviceLog.current.sessionId === s.session.id ? adviceLog.current : null;
    const rec: AdviceLogRec = {
      id: cur?.id ?? newId(),
      sessionId: s.session.id,
      patientId: s.session.patientId,
      caseId: a.advice.id,
      at: cur?.at ?? Date.now(),
      opened: cur?.opened ?? false,
      checked: cur?.checked ?? [],
      consultShown: a.consult.length > 0,
      ...patch,
    };
    adviceLog.current = rec;
    await store.adviceLogs.put(rec);
  }

  async function finish(outcome: Outcome | null) {
    await listener.current?.stop();
    listener.current = null;
    await s.end(outcome);
    setBusy(false);
    nav('/');
  }

  // キーボード（P6-18）：Space の長押しで「話す」、A の長押しで「アシスト」、1〜3で「この声かけを使う」、Shift+1〜3で「次の候補」
  const holdKey = useRef<string | null>(null);
  useEffect(() => {
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).closest('input, textarea, select, dialog, button') !== null;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if ((e.code === 'Space' || e.code === 'KeyA') && listener.current?.active) {
        e.preventDefault();
        if (!e.repeat && !holdKey.current) {
          holdKey.current = e.code;
          void holdStart(e.code === 'Space' ? 'caregiver' : 'assist');
        }
        return;
      }
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= 3) {
        e.preventDefault();
        if (e.shiftKey) useSession.getState().swap(n);
        else void useSession.getState().use(n);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (holdKey.current && e.code === holdKey.current) {
        holdKey.current = null;
        void holdEnd();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
    // holdStart・holdEnd（と、その中の pauseListening）は ref と state の setter だけを使うので、最初の関数のままでよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (blocked) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Banner tone="warn">{blocked}</Banner>
        <Button onClick={() => nav('/patients')}>{t.home.choosePatient}</Button>
      </main>
    );
  }
  if (!ready || !content || !s.patient) return <main className="p-6">{t.common.loading}</main>;

  const c = content.bundle;
  const turn = s.turn;
  const out = turn?.output;
  const lowConfidence = out && !turn.categoryCorrected && out.fallback !== 'asr' && (!out.category || out.category.confidence < c.scoring.minCategoryConfidence) && out.topCategories.length > 0;
  const micWeak = !micHelpDismissed && speech === 'on' && (s.lowAsrStreak >= 2 || quietStreak >= 40);
  const idle = speech === 'on' || speech === 'loading' ? undefined : () => void startListening();
  const statusText =
    speech === 'paused' ? M.t40 : speech !== 'on' ? '' : mode === 'caregiver' ? t.support.talking : mode === 'assist' ? t.support.assisting : t.support.listening;

  /** 表情・様子を選び直す。項目を1つ以上と声の強さを選んだら畳む（P17-02） */
  function pickNonverbal(next: string[], nextVoice: 'calm' | 'strong' | undefined) {
    setNonverbal(next);
    setVoice(nextVoice);
    if (next.length > 0 && nextVoice) setNonverbalOpen(false);
    if (turn) void s.redo({ nonverbal: next, voice: nextVoice });
  }
  const nonverbalToggle = (
    <button
      type="button"
      className={TOGGLE_BOX}
      aria-expanded={nonverbalOpen}
      aria-controls="nonverbal-panel"
      onClick={() => {
        setNonverbalOpen(!nonverbalOpen);
        setCategoryFixOpen(false);
      }}
    >
      {M.t19 /* 表情・様子 */}
      {nonverbal.length > 0 && fmt(M.t20 /* （{0}件） */, nonverbal.length)}
      <Icon name="down" className={`size-4 transition-transform ${nonverbalOpen ? 'rotate-180' : ''}`} />
    </button>
  );
  const nonverbalPanel = nonverbalOpen && (
    <div id="nonverbal-panel">
      {(['face', 'behavior'] as const).map((g) => (
        <div key={g} className="mt-2 flex flex-wrap gap-1.5">
          {c.nonverbal
            .filter((n) => n.group === g)
            .map((n) => (
              <Chip
                key={n.id}
                compact
                selected={nonverbal.includes(n.id)}
                onClick={() => pickNonverbal(nonverbal.includes(n.id) ? nonverbal.filter((x) => x !== n.id) : [...nonverbal, n.id], voice)}
              >
                {n.label}
              </Chip>
            ))}
        </div>
      ))}
      <div className="mt-2 flex items-center gap-1.5">
        <span className="text-sm font-bold">{t.support.voiceStrength}</span>
        {(['calm', 'strong'] as const).map((v) => (
          <Chip key={v} compact selected={voice === v} onClick={() => pickNonverbal(nonverbal, voice === v ? undefined : v)}>
            {v === 'calm' ? t.support.calm : t.support.strong}
          </Chip>
        ))}
      </div>
    </div>
  );
  const nonverbalPicked = !nonverbalOpen && (nonverbal.length > 0 || voice) && (
    <p className="mt-1 text-xs text-mut">
      {[
        ...nonverbal.map((id) => c.nonverbal.find((n) => n.id === id)?.label ?? id),
        ...(voice ? [t.support.voiceStrength + fmt(M.t34 /* ：{0} */, voice === 'calm' ? t.support.calm : t.support.strong)] : []),
      ].join('・')}
    </p>
  );

  return (
    <div className="min-h-dvh pb-32">
      <header className="no-print sticky top-[var(--top-bar-h,0px)] z-10 bg-paper/95 px-3 py-1 backdrop-blur">
        {/* 名前・状態と、クイック・終了を1行に並べる（P44-01） */}
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <Face scene={scene} className="size-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold leading-tight">{s.patient.callName}{M.t05 /* さん */}</p>
            {speech === 'paused' && (
              <p className="text-xs leading-tight" role="status" aria-live="polite">
                {statusText}
              </p>
            )}
            {speech === 'on' && (
              <p className="flex items-center gap-1.5 whitespace-nowrap text-[0.65rem] leading-tight text-mut" role="status" aria-live="polite">
                {/* 灯りは、声が届くと大きくなる */}
                <span className="relative ml-0.5 inline-block size-2.5 shrink-0 rounded-full bg-glow" aria-hidden>
                  <span
                    className="absolute -inset-1 rounded-full bg-glow opacity-40 transition-transform motion-safe:animate-[yorisoi-breathe_3.2s_ease-in-out_infinite]"
                    style={{ transform: `scale(${speaking ? 1.15 + Math.min(0.55, Math.sqrt(level) * 1.6) : 1})` }}
                  />
                </span>
                <span className="truncate">{statusText}</span>
              </p>
            )}
          </div>
          {/* 開始⇆一時停止は下の段に移した（P14-01） */}
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" variant="calm" className="!gap-0.5 !px-2 whitespace-nowrap" onClick={() => setQuickMode(!quick)} aria-label={quick ? M.t07 /* 声で入力する */ : t.support.toQuick}>
              {/* 幅の狭い画面では、左の「そばで聴いています」が切れないよう絵を省く */}
              <Icon name={quick ? 'mic' : 'hand'} className="size-5 max-[389px]:hidden" />
              {quick ? M.t08 /* 声で聴く */ : M.t09 /* えらぶ */}
            </Button>
            <Button size="sm" variant="calm" className="!px-2.5 whitespace-nowrap" onClick={() => setRating(true)}>
              {t.support.end}
            </Button>
          </div>
        </div>
      </header>

      {s.alert && <EmergencyAlert alert={s.alert} onResolve={(r) => void s.resolveAlert(r)} />}

      <main className="mx-auto max-w-3xl space-y-2 p-2">
        {speech === 'loading' && <Banner>{t.support.loadingSpeech}</Banner>}
        {speech === 'missing' && <SpeechSetup onReady={() => void startListening()} />}
        {notice && (
          <Banner tone="warn">
            {notice}{' '}
            <button type="button" className="underline" onClick={() => setNotice(null)}>
              {t.common.close}
            </button>
          </Banner>
        )}
        {micWeak && (
          <Banner tone="warn">
            <p className="font-bold">{t.support.micWeak}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setMicHelpDismissed(true)}>
                {t.support.micCloser}
              </Button>
              <Button size="sm" onClick={() => setMicHelpDismissed(true)}>
                {t.support.toAssist}{M.t11 /* （復唱ボタン） */}</Button>
              <Button size="sm" onClick={() => (setQuickMode(true), setMicHelpDismissed(true))}>
                {t.support.toQuick}
              </Button>
            </div>
          </Banner>
        )}

        {/* 聞き取る前は、表情・様子だけを出す（クイック入力・聞き取った言葉より上。P16-05）。聞き取ったら「場面を直す」の横へ（P17-01） */}
        {!out && (
          <Card className="!p-2">
            <div className="grid grid-cols-2 gap-2">{nonverbalToggle}</div>
            {nonverbalPanel}
            {nonverbalPicked}
          </Card>
        )}

        {quick && !quickOpen && (
          <Card className="!px-3 !py-1">
            <button type="button" className="flex min-h-10 w-full items-center justify-between gap-3 text-left" aria-expanded={false} onClick={() => setQuickOpen(true)}>
              <span className="font-bold">
                {t.home.quick}
                {quickPicked ? fmt(M.t34 /* ：{0} */, quickPicked) : ''}
              </span>
              <span className="whitespace-nowrap rounded-full bg-soft px-3 py-1 text-sm font-bold">{M.t35 /* 選び直す */}<Icon name="down" className="ml-1 size-4" /></span>
            </button>
          </Card>
        )}
        {quick && quickOpen && (
          <Card className="!px-3 !py-2">
            <h2 className="mb-1.5 text-sm font-bold">{t.home.quick}{M.t12 /* ：近いものを選んでください */}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {settings.quickButtons.map((b) => (
                <Button
                  key={b.categoryId + b.label}
                  className="!rounded-2xl !px-2 leading-tight text-balance"
                  disabled={s.busy}
                  onClick={() => {
                    setQuickPicked(b.label);
                    setQuickOpen(false);
                    void s.submit({ text: '', method: 'quick', categoryOverride: b.categoryId, nonverbal, voice }, b.label);
                  }}
                >
                  {b.label}
                </Button>
              ))}
            </div>
          </Card>
        )}

        {out && (
          <Card className="!py-1.5 !pl-4 !pr-1">
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <p className={turn.input.method === 'direct' && out.utterance ? 'sr-only' : 'text-xs text-mut'}>
                  {turn.input.method === 'quick' ? M.t13 /* えらんだ言葉から */ : turn.input.method === 'assist' ? M.t14 /* 復唱から */ : M.t15 /* 聞き取った言葉 */}
                </p>
                {out.utterance && <p data-utterance className="-ml-1.5 text-lg font-bold leading-snug sm:text-xl">「{out.utterance}」</p>}
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[0.67rem] font-bold">
                  {/* 場面がはっきりしないときは、当て推量の場面・気持ちを決まったことのように見せない（P45-02） */}
                  {!lowConfidence && (
                    <>
                      <span className="rounded-full bg-soft px-2 py-0.5">{categoryName(c, out.category?.id)}</span>
                      <span className="rounded-full bg-soft px-2 py-0.5">
                        {M.t16 /* 気持ち： */}{c.emotions.find((e) => e.id === out.emotion.id)?.displayName}（{INTENSITY_LABEL[out.emotion.intensity]}）
                      </span>
                    </>
                  )}
                  {out.repeatCount >= 2 && <span className="rounded-full bg-soft px-2.5 py-0.5">{out.repeatCount}{M.t17 /* 回目 */}</span>}
                </div>
              </div>
              {/* 直すための3つのボタンは「直す」にまとめ、声かけの場所を広く取る（P46-03） */}
              <Button size="sm" variant="ghost" className="shrink-0 !gap-0.5 !px-2 !text-mut" aria-expanded={fixOpen} aria-controls="fix-panel" onClick={() => (setFixOpen(!fixOpen), setCategoryFixOpen(false), setNonverbalOpen(false))}>
                {M.t47 /* 直す */}
                <Icon name="down" className={`size-4 transition-transform ${fixOpen ? 'rotate-180' : ''}`} />
              </Button>
            </div>
            {lowConfidence && (
              <div className="mr-2.5 mt-1.5 rounded-2xl bg-amber-100 px-2 py-1.5 text-amber-950 dark:bg-amber-900/40 dark:text-amber-100">
                <p className="mb-1 text-xs font-bold text-balance">{t.support.lowConfidence}</p>
                <div className="flex flex-wrap gap-1.5">
                  {out.topCategories.map((g) => (
                    <Chip key={g.id} compact onClick={() => void s.redo({ categoryOverride: g.id })}>
                      {categoryName(c, g.id)}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            {/* 「場面を直す」の横に「表情・様子」を同じ大きさで並べる（P17-01）。開いた中身は2つの下に広げる */}
            {fixOpen && (
            <div id="fix-panel" className="mr-2.5 mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                className={TOGGLE_BOX}
                aria-expanded={categoryFixOpen}
                aria-controls="category-fix-panel"
                onClick={() => {
                  setCategoryFixOpen(!categoryFixOpen);
                  setNonverbalOpen(false);
                }}
              >
                {t.support.categoryFix}
                <Icon name="down" className={`size-4 transition-transform ${categoryFixOpen ? 'rotate-180' : ''}`} />
              </button>
              {nonverbalToggle}
              <button type="button" className={`${TOGGLE_BOX} col-span-2`} onClick={() => (setFixOpen(false), void s.caregiverFix())}>
                {t.support.caregiverFix}
              </button>
            </div>
            )}
            {categoryFixOpen && (
              <div id="category-fix-panel" className="mr-2 mt-2 flex flex-wrap gap-1.5">
                {c.categories
                  .filter((x) => !x.emergency)
                  .map((x) => (
                    <Chip
                      key={x.id}
                      compact
                      selected={!lowConfidence && out.category?.id === x.id}
                      onClick={() => {
                        // 選んだら畳む（P16-05）
                        setCategoryFixOpen(false);
                        setFixOpen(false);
                        void s.redo({ categoryOverride: x.id });
                      }}
                    >
                      {x.displayName}
                    </Chip>
                  ))}
              </div>
            )}
            {nonverbalPanel}
            {nonverbalPicked}
          </Card>
        )}

        {out?.hint && (
          <p className="rounded-xl bg-brand-soft px-3 py-1.5 text-sm leading-snug">
            <Icon name="bulb" className="mr-1 size-4 text-brand" />
            {t.support.hint}：{out.hint.content}
          </p>
        )}

        {turn && (
          <section aria-label={M.t18 /* 声かけの候補 */} className="space-y-2" aria-busy={s.busy}>
            {turn.selections.map((sel) => (
              <SelectionCard
                key={sel.rank}
                sel={sel}
                content={c}
                used={turn.used === sel.templateId}
                onUse={() => void s.use(sel.rank)}
                onRotate={(n) => s.rotate(sel.rank, n)}
                disabled={s.busy}
              />
            ))}
          </section>
        )}

        {/* 対応のポイントは、前の対応より上に出す（P17-04） */}
        {out?.advice && turn && <AdvicePanel key={turn.selectionId + out.advice.advice.id} sel={out.advice} content={c} onLog={(p) => void logAdvice(p)} />}

        {/* 前の対応（5件まで）を横にスライドして振り返る（P16-03） */}
        <PastTurns past={s.past} content={c} />

        {!turn && !quick && speech === 'on' && <p className="py-4 text-center text-lg text-mut">{t.support.listening}…</p>}

        <Card className="!p-2">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              void s.submit({ text: text.trim(), method: 'direct', nonverbal, voice });
              setText('');
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">{t.support.textInput}</span>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={M.t22 /* ご本人の言葉を文字で入力 */}
                className="min-h-10 w-full rounded-full border-2 border-line bg-paper px-4"
              />
            </label>
            <Button type="submit" size="sm" variant="primary" className="!px-5" disabled={s.busy || !text.trim()}>
              {t.support.send}
            </Button>
          </form>
        </Card>
      </main>

      {/* 話す・アシストは、聞き取りの状態によらず出す。聞き取り前に押すと聞き取りを始める（P11-02）。アシストは押したらその状態で始め、終えたら一時停止する（P15-04） */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-10 bg-paper p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" aria-label={M.t23 /* 話す人の切り替え */}>
        {speech !== 'on' && <p className="mb-1 text-center text-xs text-mut">{M.t33 /* 押すと聞き取りを始めます */}</p>}
        <div className="mx-auto flex max-w-3xl gap-2">
          <HoldButton hold={settings.talkMode === 'hold'} active={mode === 'caregiver'} idle={idle} onStart={() => void holdStart('caregiver')} onEnd={() => void holdEnd()} icon="talk" label={t.support.talk} className="!flex-[1.2] bg-talk text-on-talk" />
          <HoldButton hold={settings.assistMode === 'hold'} active={mode === 'assist'} onStart={assistStart} onEnd={() => void holdEnd()} icon="repeat" label={t.support.assist} className="bg-assist text-on-assist" />
          {/* 「相談」の場所を、聞き取りの開始⇆一時停止にした（P14-01） */}
          <button
            type="button"
            className={`${BAR_BUTTON} !flex-[1.1] disabled:opacity-60 ${speech === 'on' ? 'bg-soft text-ink' : 'bg-brand text-on-brand'}`}
            disabled={speech === 'loading'}
            onClick={() => void (speech === 'on' ? pauseListening() : startListening())}
            aria-label={speech === 'on' ? M.t41 : t.home.start}
          >
            <BarLabel icon={speech === 'on' ? 'cup' : 'mic'} label={speech === 'on' ? M.t41 /* ひと休み（一時停止） */ : t.home.start} />
          </button>
        </div>
      </nav>


      <EndSheet open={rating} name={s.patient.callName} onClose={() => setRating(false)} onFinish={(o) => void finish(o)} />
    </div>
  );
}
