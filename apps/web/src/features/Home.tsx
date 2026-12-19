import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApp } from '../app/state';
import { store } from '../app/services';
import { DAY } from '../db/store';
import { useLoad } from '../lib/hooks';
import { can } from '../lib/permissions';
import { t } from '../messages/ja';
import { Hero } from '../ui/Hero';
import { heroSceneAt } from '../ui/hero-images';
import { Banner, Button, Card, NavTile } from '../ui/kit';
import { FirstSteps } from './Help';
import { InstallCard } from './InstallCard';
import { ModelCard } from './Models';
import { SiteInfoLinks } from './SiteInfo';
import { homeText as M } from '../messages/screens/home';
import { naviText } from '../messages/screens/navi';
import { fmt } from '../messages/ja';

export function Home() {
  const nav = useNavigate();
  const { user, patientId, settings, updateSettings } = useApp();
  const { data: patient } = useLoad(() => (patientId ? store.patients.get(patientId) : Promise.resolve(undefined)), [patientId]);
  const [now] = useState(() => Date.now());
  const backupDue = can(user, 'backup') && (!settings.lastBackupAt || now - settings.lastBackupAt > 7 * DAY);
  const usable = patient && patient.status === 'active' && can(user, 'support', patient.id);
  /** いちばん上の写真入りの見出し（P37-02）。絵は開いたときの時刻で決める。「はじめる」でホームの中身へ移る */
  const [scene] = useState(() => heroSceneAt(new Date()));
  const startRef = useRef<HTMLDivElement>(null);
  // ホームを開いたら、いちばん上（見出し）から見せる。前の画面で下へ進んだままにしない
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  function toStart() {
    const el = startRef.current;
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 中身の上端を、上に固定したヘッダーのすぐ下に合わせる（見出しの絵が少しも見えない位置。P37-04）。
    // scrollIntoView は html の scroll-padding-top（ヘッダー＋4rem）の分だけ手前で止まり、見出しの下の端が残るので使わない
    const bar = document.querySelector<HTMLElement>('[data-top-bar]');
    const top = el.getBoundingClientRect().top + window.scrollY - (bar?.offsetHeight ?? 0);
    window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
    el.focus({ preventScroll: true });
  }

  return (
    <main className="pb-28">
      <Hero home onStart={toStart} scene={scene} />
      <div ref={startRef} tabIndex={-1} className="mx-auto max-w-3xl space-y-4 p-4 outline-none">
        {!settings.onboardingDone && <FirstSteps onMore={() => nav('/help')} onClose={() => void updateSettings({ onboardingDone: true })} />}
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-ink/75 dark:text-white/75">{M.t01 /* 選択中の方 */}</p>
            <p className="text-2xl font-bold">{patient ? fmt(M.t02 /* {0}さん */, patient.callName) : t.home.noPatient}</p>
            {patient && patient.status !== 'active' && <p className="text-sm text-alert">{M.t03 /* 「有効」ではないため、聞き取りはできません */}</p>}
          </div>
          <Button onClick={() => nav('/patients')}>{t.home.choosePatient}</Button>
        </Card>

        {/* 患者を選んでいないときも押せる。聞き取りの画面が、クイック入力と同じく「患者を選んでください」と「患者を選ぶ」を出す（P30-01） */}
        <Button variant="primary" size="xl" className="w-full" disabled={Boolean(patient) && !usable} onClick={() => nav('/support')}>
          🎙️ {t.home.start}
        </Button>

        <div className="grid grid-cols-2 gap-3">
          <NavTile to="/quick" title={t.home.quick} sub={t.home.quickSub} icon="👆" />
          <NavTile to="/consult" title={t.home.consult} sub={M.t04 /* 声やキーワードで相談 */} icon="💬" />
          <NavTile to="/cases" title={t.home.cases} sub={M.t05 /* 場面ごとの対応 */} icon="📖" />
          <NavTile to="/history" title={M.t06 /* 履歴 */} sub={M.t07 /* 対話の記録 */} icon="🗂️" />
          {can(user, 'dashboard') && <NavTile to="/dashboard" title={M.t08 /* 振り返り */} sub={M.t09 /* 訴えの傾向・効いた声かけ */} icon="📊" />}
          <NavTile to="/print" title={M.t10 /* 印刷 */} sub={M.t11 /* 申し送り用の1枚 */} icon="🖨️" />
        </div>
        {/* 知って得する！お役立ちナビ（P14-06）。記事は後日載せる */}
        <NavTile to="/navi" title={naviText.title} sub={naviText.homeSub} icon="💡" />
        <p className="text-center text-sm">
          <Link to="/help" className="underline">
            {M.t12 /* 使い方とよくある質問 */}</Link>
        </p>
        {/* このサイトについて・プライバシーポリシー・サイト利用規約・お問い合わせ（P18-03。番号なし：P19-01） */}
        <SiteInfoLinks />

        {backupDue && (
          <Banner tone="warn">
            {t.home.backupDue}{' '}
            <button type="button" className="font-bold underline" onClick={() => nav('/backup')}>
              {M.t13 /* 書き出す */}</button>
          </Banner>
        )}
        <ModelCard compact />
        <InstallCard />
      </div>
    </main>
  );
}
