import { useRef, useState } from 'react';
import { useApp } from '../app/state';
import { store } from '../app/services';
import { NAME_MAX, VaultError } from '../db/vault';
import { detectCapabilities } from '../lib/capabilities';
import { t } from '../messages/ja';
import { AppTitle } from '../ui/AppTitle';
import { Hero } from '../ui/Hero';
import { heroSceneAt } from '../ui/hero-images';
import { Icon } from '../ui/Icon';
import { Banner, Button, Card, Field, Toggle } from '../ui/kit';
import { setupText as M } from '../messages/screens/setup';

export function Setup() {
  const { afterUnlock, reregister, cancelReregister, reregisterAdmin } = useApp();
  /** 登録し直すとき（P16-02）：記録がすべて消えることを確かめてもらう */
  const [eraseOk, setEraseOk] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const caps = detectCapabilities();
  const blocked = caps.some((c) => c.required && !c.ok);
  /** 写真入りの見出しの「はじめる」で移る先（使う方の登録。使えないブラウザでは、その案内） */
  const startRef = useRef<HTMLDivElement>(null);
  /** 見出しの絵（昼・夜）。開いたときの時刻で決め、画面を開いているあいだは変えない */
  const [scene] = useState(() => heroSceneAt(new Date()));

  function toStart() {
    const el = startRef.current;
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    el.focus({ preventScroll: true });
  }

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      // PIN は登録しない（任意。ロックが必要になったら、ロックの画面から登録する：P32-01）
      const user = reregister ? await reregisterAdmin(name) : await store.vault.setup(name);
      await store.audit.append(user.id, 'user-add', user.id, reregister ? 'admin (re-register)' : 'admin (setup)');
      await afterUnlock(user);
    } catch (e) {
      setError(e instanceof VaultError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      {/* 初めての画面のいちばん上に、写真入りの大きな見出し（P37-01）。登録し直すときは出さず、ふだんのタイトルにする */}
      {!reregister && <Hero onStart={toStart} scene={scene} />}
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        {reregister && <AppTitle size="xl" logo />}
        <p>{t.setup.lead}</p>
        {reregister && (
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{M.t02 /* 登録し直す */}</h2>
            <Banner tone="alert">{M.t03 /* PINがわからないと…すべて消え、元に戻せません。 */}</Banner>
            <p className="text-sm">{M.t04 /* バックアップから戻せます */}</p>
            <Button onClick={cancelReregister}>← {M.t06 /* ロック画面に戻る */}</Button>
          </Card>
        )}
        {/* 初めての画面（P32-01）：ホームページの「寄り添いノート」の詳細・免責を元にした */}
        <Card className="space-y-3">
          <p>{M.intro.overview}</p>
          <h2 className="text-lg font-bold">{M.intro.flowTitle}</h2>
          <ol className="space-y-2">
            {M.intro.flow.map((f, i) => (
              <li key={f.title} className="flex gap-3">
                <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-full bg-brand font-bold text-on-brand">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-bold">{f.title}</span>
                  <span className="text-sm">{f.text}</span>
                </span>
              </li>
            ))}
          </ol>
          <h2 className="text-lg font-bold">{M.intro.notesTitle}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {M.intro.notes.map((n) => (
              <div key={n.label} className="contents">
                <dt className="font-bold">{n.label}</dt>
                <dd>{n.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="space-y-2">
          <h2 className="text-lg font-bold">{M.intro.disclaimerTitle}</h2>
          <p className="text-sm">{M.intro.disclaimer}</p>
        </Card>
        <Card>
          <h2 className="mb-2 text-lg font-bold">{t.setup.envTitle}</h2>
          <ul className="space-y-1 text-sm">
            {caps.map((c) => (
              <li key={c.id} className="flex gap-2">
                <Icon name={c.ok ? 'check' : c.required ? 'stop' : 'warn'} className={`size-5 ${c.ok ? 'text-brand' : 'text-alert'}`} />
                <span>
                  {c.label}
                  {!c.ok && <span className="block text-xs text-mut">{c.impact}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <div ref={startRef} tabIndex={-1} className="scroll-mt-4 outline-none">
          {blocked ? (
            <Banner tone="alert">{M.t01 /* このブラウザでは使えません。Chrome・Edg… */}</Banner>
          ) : (
            <Card>
              <h2 className="mb-3 text-lg font-bold">{M.userTitle}</h2>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <Field label={t.setup.adminName} hint={M.nameHint} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={NAME_MAX} />
                <p className="text-sm">{M.lockNote}</p>
                {reregister && <Toggle label={M.t05 /* この端末の記録がすべて消えることを理解しました */} checked={eraseOk} onChange={setEraseOk} />}
                {error && <Banner tone="alert">{error}</Banner>}
                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || (reregister && !eraseOk)}>
                  {busy ? t.common.loading : reregister ? M.t07 /* 記録を消して登録する */ : t.setup.start}
                </Button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}
