import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApp } from '../app/state';
import { store } from '../app/services';
import { DAY } from '../db/store';
import { useLoad } from '../lib/hooks';
import { can } from '../lib/permissions';
import { t } from '../messages/ja';
import { Face } from '../ui/Face';
import { Hero } from '../ui/Hero';
import { heroSceneAt } from '../ui/hero-images';
import { Icon } from '../ui/Icon';
import { Banner, Button, NavTile } from '../ui/kit';
import { FirstSteps } from './Help';
import { InstallCard } from './InstallCard';
import { ModelCard } from './Models';
import { SiteInfoLinks } from './SiteInfo';
import { homeText as M } from '../messages/screens/home';
import { fmt } from '../messages/ja';

/** 開いたときの時刻に合わせたあいさつ（P46-02） */
export function greetingAt(d: Date): string {
  const h = d.getHours();
  return h >= 5 && h < 11 ? M.morning : h >= 11 && h < 18 ? M.daytime : M.evening;
}

/**
 * ホーム（P46-02）：見出しの絵のすぐ下に、あいさつ・寄り添う方・「お話を聴く」を置き、下へ送らずに始められるようにする
 */
export function Home() {
  const nav = useNavigate();
  const { user, patientId, settings, updateSettings } = useApp();
  const { data: patient } = useLoad(() => (patientId ? store.patients.get(patientId) : Promise.resolve(undefined)), [patientId]);
  const [now] = useState(() => Date.now());
  const backupDue = can(user, 'backup') && (!settings.lastBackupAt || now - settings.lastBackupAt > 7 * DAY);
  const usable = patient && patient.status === 'active' && can(user, 'support', patient.id);
  /** いちばん上の写真入りの見出し（P37-02）。絵とあいさつは開いたときの時刻で決める */
  const [scene] = useState(() => heroSceneAt(new Date()));
  const [greeting] = useState(() => greetingAt(new Date()));
  // ホームを開いたら、いちばん上（見出し）から見せる。前の画面で下へ進んだままにしない
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <main className="pb-28">
      <Hero home scene={scene} />
      <div className="relative mx-auto -mt-6 max-w-3xl space-y-2.5 rounded-t-[1.75rem] bg-paper px-4 pt-3.5">
        <p className="font-bold">{fmt(greeting, user?.displayName ?? '')}</p>
        <div className="flex items-center gap-3">
          <Face scene={scene} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-mut">{M.t01 /* 今日寄り添う方 */}</p>
            <p className="truncate text-xl font-bold leading-tight">{patient ? fmt(M.t02 /* {0}さん */, patient.callName) : M.t14 /* まだ選んでいません */}</p>
            {patient && patient.status !== 'active' && <p className="text-sm text-alert">{M.t03 /* 「有効」ではないため、お話を聴けません */}</p>}
          </div>
          <Button variant="calm" aria-label={M.t20 /* 寄り添う方を */ + (patient ? M.t15 : M.t16)} onClick={() => nav('/patients')}>
            {patient ? M.t15 /* 変える */ : M.t16 /* 選ぶ */}
          </Button>
        </div>

        {/* 寄り添う方を選んでいないときも押せる。会話の画面が「寄り添う方を選んでください」と「寄り添う方を選ぶ」を出す（P30-01） */}
        <button
          type="button"
          disabled={Boolean(patient) && !usable}
          onClick={() => nav('/support')}
          className="flex min-h-20 w-full items-center justify-center gap-3 rounded-[1.6rem] bg-brand px-4 text-left font-bold text-on-brand shadow-[0_6px_0_color-mix(in_srgb,var(--color-brand)_28%,var(--color-paper))] transition-transform active:translate-y-0.5 disabled:opacity-50"
        >
          <Icon name="mic" className="size-9" />
          <span>
            <span className="block text-2xl leading-tight">{t.home.start}</span>
            <span className="block text-xs">{M.t17 /* 端末をそばに置いて、押すだけ */}</span>
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2 pt-1.5">
          <NavTile to="/quick" title={t.home.quick} sub={t.home.quickSub} icon="hand" />
          <NavTile to="/consult" title={t.home.consult} sub={M.t04 /* 困った場面の相談 */} icon="talk" />
          <NavTile to="/cases" title={t.home.cases} sub={M.t05 /* 場面ごとの対応 */} icon="book" />
          <NavTile to="/navi" title={M.t18 /* お役立ちナビ */} sub={M.t19 /* 知って得する記事 */} icon="bulb" />
          <NavTile to="/history" title={M.t06 /* 記録 */} sub={M.t07 /* これまでの対話 */} icon="note" />
          <NavTile to="/print" title={M.t10 /* 印刷 */} sub={M.t11 /* 申し送り用の1枚 */} icon="print" />
          {can(user, 'dashboard') && <NavTile to="/dashboard" title={M.t08 /* 振り返り */} sub={M.t09 /* 訴えの傾向・効いた声かけ */} icon="chart" />}
        </div>
        {!settings.onboardingDone && <FirstSteps onMore={() => nav('/help')} onClose={() => void updateSettings({ onboardingDone: true })} />}
        <p className="pt-1 text-center text-sm">
          <Link to="/help" className="underline underline-offset-4">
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
