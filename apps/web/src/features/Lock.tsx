import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useApp } from '../app/state';
import { store } from '../app/services';
import type { UserRec } from '../db/types';
import { hasPin, VaultError } from '../db/vault';
import { t } from '../messages/ja';
import { AppTitle } from '../ui/AppTitle';
import { Icon } from '../ui/Icon';
import { Banner, Button, Card, Field, PageHeader } from '../ui/kit';
import { PinPad } from '../ui/PinPad';
import { lockText as M } from '../messages/screens/lock';
import { fmt } from '../messages/ja';

const ROLE: Record<UserRec['role'], string> = { admin: M.t01 /* 管理者 */, staff: M.t02 /* スタッフ */, family: M.t03 /* 家族 */ };

export function Lock() {
  const { afterUnlock, startReregister } = useApp();
  const [users, setUsers] = useState<UserRec[]>([]);
  const [selected, setSelected] = useState<UserRec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void store.vault.listUsers().then((u) => {
      setUsers(u);
      if (u.length === 1) setSelected(u[0]!);
    });
  }, []);

  async function unlock(pin: string) {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const u = await store.vault.unlock(selected.id, pin);
      await afterUnlock(u);
    } catch (e) {
      if (e instanceof VaultError && e.retryAt) {
        setError(fmt(M.t04 /* {0}（{1} 以降） */, e.message, new Date(e.retryAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })));
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /** PIN を登録していない利用者を開く（P32-01） */
  async function openPinless() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await afterUnlock(await store.vault.openWithoutPin(selected.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const anyPin = users.some((u) => hasPin(u));

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <AppTitle size="lg" logo />
      <p className="text-lg"><Icon name="lock" className="mr-1 size-5" />{t.lock.title}</p>
      {selected ? (
        // 選んだら利用者の一覧を畳む（P16-02）
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-mut">{M.t07 /* 選んだ利用者 */}</p>
            <p className="text-lg font-bold">
              {selected.displayName}
              <span className="text-xs font-normal">（{ROLE[selected.role]}）</span>
            </p>
          </div>
          {users.length > 1 && (
            <Button size="sm" onClick={() => (setSelected(null), setError(null))}>
              ▼ {M.t08 /* 利用者を変える */}
            </Button>
          )}
        </Card>
      ) : (
        <Card>
          <h2 className="mb-2 font-bold">{t.lock.choose}</h2>
          <div className="flex flex-wrap gap-2">
            {users.map((u) => (
              <Button key={u.id} onClick={() => setSelected(u)}>
                {u.displayName}
                <span className="text-xs font-normal">（{ROLE[u.role]}）</span>
              </Button>
            ))}
          </div>
        </Card>
      )}
      {selected && !hasPin(selected) && (
        <Card className="space-y-3">
          <p className="text-sm">{M.noPinUser}</p>
          <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => void openPinless()}>
            {M.open}
          </Button>
        </Card>
      )}
      {selected && hasPin(selected) && (
        <Card>
          <PinPad label={fmt(M.t05 /* {0}さんの{1} */, selected.displayName, t.lock.enterPin)} onSubmit={(p) => void unlock(p)} busy={busy} />
        </Card>
      )}
      {error && <Banner tone="alert">{error}</Banner>}
      {anyPin && (
        <>
          <p className="text-sm text-mut">{t.lock.forgot}</p>
          {/* 管理者がPINを忘れたら、記録を消して登録し直す（P16-02）。押しただけでは消さず、登録の画面で確かめる */}
          <button type="button" className="whitespace-pre-line text-left text-sm font-bold text-brand underline" onClick={startReregister}>
            {M.t06 /* 管理者がPINを忘れた時は、再度ご登録してください。 */}
          </button>
        </>
      )}
    </main>
  );
}

/**
 * PIN を登録していない利用者の「ロック」の画面（P32-01）。
 * ロックは任意なので、ロックが必要になったらここで PIN を登録し、登録するとすぐにロックする
 */
export function LockRegister() {
  const { user, lock } = useApp();
  const nav = useNavigate();
  const R = M.register;
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const already = hasPin(user);
  // 設定などの下の方から来ても、説明が見えるよう上から出す
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  async function submit() {
    setError(null);
    if (pin !== pin2) return setError(t.setup.pinMismatch);
    setBusy(true);
    try {
      await store.vault.registerPin(pin);
      if (user) await store.audit.append(user.id, 'pin-change', user.id, 'register');
      // 次に開いたとき（登録し直したときも）、この画面ではなくホームから始める
      nav('/', { replace: true });
      lock();
    } catch (e) {
      setError(e instanceof VaultError ? e.message : String(e));
      setBusy(false);
    }
  }

  // PIN を登録済みの利用者は、メニューの「ロック」ですぐにロックする
  if (already) return <Navigate to="/" replace />;

  return (
    <main className="pb-24">
      <PageHeader title={R.title} />
      <div className="mx-auto max-w-md space-y-4 p-4">
        <p className="text-lg"><Icon name="unlock" className="mr-1 size-5" />{R.lead}</p>
        <Card>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <p className="text-sm">{R.how}</p>
            <Field label={t.setup.pin} type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/gu, ''))} autoComplete="new-password" required />
            <Field label={t.setup.pinAgain} type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/gu, ''))} autoComplete="new-password" required />
            <Banner tone="warn">{t.setup.pinNote}</Banner>
            {error && <Banner tone="alert">{error}</Banner>}
            <Button type="submit" variant="primary" size="lg" className="w-full !px-3 !text-lg" disabled={busy || pin.length < 6}>
              <Icon name="lock" className="size-5" />{R.submit}
            </Button>
          </form>
        </Card>
        <Button className="w-full" onClick={() => nav(-1)}>
          {R.back}
        </Button>
      </div>
    </main>
  );
}
