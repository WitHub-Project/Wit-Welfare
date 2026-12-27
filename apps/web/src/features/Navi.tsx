import { Fragment, useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Icon, type IconName } from '../ui/Icon';
import { Button, Card, Empty, NavTile, Page, TextArea } from '../ui/kit';
import { naviText as M, type AffiliateLink, type NaviItem, type NaviSection } from '../messages/screens/navi';
import { buildConsultMemo } from '../lib/consult-memo';
import { dateJa } from '../messages/date';

const items: readonly NaviItem[] = M.items;

/** 記事ごとの線の絵（P46-01）。静的なページ（seo/static-pages.ts）では、記事のデータの絵文字をそのまま使う */
const NAVI_ICONS: Record<string, IconName> = {
  basics: 'book',
  validation: 'hands',
  daily: 'bowl',
  sleep: 'moon',
  home: 'home',
  insurance: 'note',
  facility: 'building',
  consult: 'call',
  selfcare: 'leaf',
};

function tileSub(x: NaviItem): string {
  if (x.affiliate) return `${x.sub}${M.facility.tileSuffix}`;
  return x.body.length ? x.sub : `${x.sub}（${M.wip}）`;
}

/** 知って得する！お役立ちナビ（P14-06）：項目の一覧 */
export function Navi() {
  return (
    <Page title={M.title}>
      <p>{M.lead}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((x) => (
          <NavTile key={x.id} to={`/navi/${x.id}`} title={x.title} sub={tileSub(x)} icon={NAVI_ICONS[x.id]} />
        ))}
      </div>
    </Page>
  );
}

/**
 * 介護施設ナビ（P18-02）：老健施設の検索エンジンのアフィリエイトを貼る枠。
 * 外部のスクリプトは CSP で止め、画像も提携先のオリジンは許していないので、文字のリンクだけにする。患者の情報はリンクに付けない
 */
function FacilityNavi() {
  const F = M.facility;
  const links = F.links.filter((l) => l.url.startsWith('https://'));
  return (
    <section aria-label={F.region} className="space-y-3 rounded-xl border-2 border-line p-4">
      <p>
        <span className="mr-2 rounded bg-ink/80 px-2 py-0.5 text-xs font-bold text-paper">{F.pr}</span>
        {F.lead}
      </p>
      {links.length ? (
        <ul className="space-y-2">
          {links.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="sponsored noopener noreferrer" className="font-bold text-brand underline">
                {l.label}
                <span className="text-sm font-normal">{F.newTab}</span>
              </a>
              {l.note && <p className="text-sm">{l.note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{F.empty}</Empty>
      )}
      <ul className="list-disc space-y-1 pl-5 text-sm text-mut">
        {F.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

/** 外から読み込んでよい画像か（CSP の img-src に足したオリジンだけ。P29-01・ADR-0019） */
const AD_IMAGE_ORIGINS = ['https://thumbnail.image.rakuten.co.jp/', 'https://www14.a8.net/'];
const adImage = (u?: string) => (u && AD_IMAGE_ORIGINS.some((o) => u.startsWith(o)) ? u : undefined);

/**
 * 記事の最後の広告（P29-01）。素材のとおり、商品画像・リンク・価格と、計測用の 1px の画像を出す。
 * スクリプトの広告タグは使わない。画像の要求は Cookie なし（COEP credentialless）・参照元なし（Referrer-Policy）
 */
function ArticleAds({ ads }: { ads: readonly AffiliateLink[] }) {
  const A = M.articleAds;
  const links = ads.filter((l) => l.url.startsWith('https://'));
  if (!links.length) return null;
  return (
    <section aria-label={A.region} className="space-y-3 rounded-xl border-2 border-line p-4">
      <p>
        <span className="rounded bg-ink/80 px-2 py-0.5 text-xs font-bold text-paper">{M.facility.pr}</span>
      </p>
      <ul className="space-y-3">
        {links.map((l) => (
          <li key={l.url} className="flex items-start gap-3">
            {adImage(l.image) && (
              // 同じリンクを画像にも付ける（素材のとおり）。読み上げとキーボードでは文字のリンクだけにする
              <a href={l.url} target="_blank" rel="sponsored noopener noreferrer" tabIndex={-1} aria-hidden className="flex-none">
                <img src={adImage(l.image)} alt="" width={64} height={64} className="size-16 rounded object-contain" />
              </a>
            )}
            <div className="min-w-0">
              <a href={l.url} target="_blank" rel="sponsored noopener noreferrer" className="font-bold text-brand underline [overflow-wrap:anywhere]">
                {l.label}
                <span className="text-sm font-normal">{M.facility.newTab}</span>
              </a>
              {l.note && <p className="mt-1 text-sm">{l.note}</p>}
            </div>
            {adImage(l.pixel) && <img src={adImage(l.pixel)} alt="" width={1} height={1} className="size-px" />}
          </li>
        ))}
      </ul>
      <ul className="list-disc space-y-1 pl-5 text-sm text-mut">
        {A.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

/** 記事の節（P21-01）。カードの見出しが h2 なので、節の見出しは h3 にする */
function SectionView({ s }: { s: NaviSection }) {
  const box = s.tip ? 'rounded-xl border-2 border-brand/40 bg-brand-soft/50 p-4' : '';
  return (
    <section className={`space-y-2 ${box}`}>
      {s.heading && <h3 className="text-lg font-bold">{s.heading}</h3>}
      {s.paras?.map((t, i) => <p key={i}>{t}</p>)}
      {s.points && (
        <ul className="list-disc space-y-3 pl-5">
          {s.points.map((p, i) => (
            <li key={i}>
              {p.title && <span className="block font-bold">{p.title}</span>}
              {p.text && <span className="block">{p.text}</span>}
              {p.sub && (
                <ul className="mt-1 list-[circle] space-y-1 pl-5">
                  {p.sub.map((t, j) => (
                    <li key={j}>{t}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {s.after?.map((t, i) => <p key={i}>{t}</p>)}
      {s.links && (
        <ul className="space-y-1">
          {s.links.map((l) => (
            <li key={l.href}>
              {l.href.startsWith('https://') ? (
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-block py-2 font-bold text-brand underline">
                  {l.label}
                  <span className="text-sm font-normal">{M.newTab}</span>
                </a>
              ) : (
                <Link to={`/navi/${l.href}`} className="inline-block py-2 font-bold text-brand underline">
                  {l.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 参考にした資料と、内容を確かめた日（P47-03） */
function Sources({ item }: { item: NaviItem }) {
  if (!item.sources?.length) return null;
  return (
    <section className="space-y-2 border-t border-line pt-4 text-sm">
      <h3 className="font-bold">{M.sourcesHeading}</h3>
      <ul className="list-disc space-y-1 pl-5">
        {item.sources.map((x) => (
          <li key={x.url}>
            <a href={x.url} target="_blank" rel="noopener noreferrer" className="underline [overflow-wrap:anywhere]">
              {x.label}
            </a>
          </li>
        ))}
      </ul>
      {item.checkedOn && (
        <p className="text-mut">
          {M.checkedLabel}
          {dateJa(item.checkedOn)}
        </p>
      )}
    </section>
  );
}

/**
 * 相談できる窓口（P21-01）：国の検索ページへのリンク。最初の段落のすぐ下に出す（P47-01）
 */
function ConsultSearch() {
  const C = M.consult;
  return (
    <section className="space-y-2 rounded-xl border-2 border-brand/40 p-4">
      <h3 className="text-lg font-bold">{C.searchHeading}</h3>
      <p>{C.searchBody}</p>
      <p>
        <a href={C.searchUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-brand underline">
          {C.searchLabel}
          <span className="text-sm font-normal">{C.newTab}</span>
        </a>
      </p>
      <p className="text-sm text-mut [overflow-wrap:anywhere]">{C.searchUrl}</p>
    </section>
  );
}

/**
 * 相談できる窓口（P21-01）：電話の前の相談メモ。
 * メモは React の状態にだけ持ち、保存も送信もしない（IndexedDB・URL・アクセス解析に入れない）
 */
function ConsultMemo() {
  const C = M.consult;
  const whoName = useId();
  const [who, setWho] = useState<number | undefined>(undefined);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [free, setFree] = useState('');
  const [status, setStatus] = useState('');
  const memo = buildConsultMemo(C.memo, {
    who: who === undefined ? undefined : C.who[who],
    topics: C.topics.filter((_, i) => picked.includes(i)),
    free,
  });
  const toggle = (i: number) => setPicked((xs) => (xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i]));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(memo);
      setStatus(C.copied);
    } catch {
      setStatus(C.copyFailed);
    }
  };
  const clear = () => {
    setWho(undefined);
    setPicked([]);
    setFree('');
    setStatus('');
  };
  const choice = 'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-line px-3 py-2';
  return (
      <section className="space-y-3 rounded-xl border-2 border-dashed border-brand/40 p-4">
        <h3 className="text-lg font-bold">{C.memoHeading}</h3>
        <p className="text-sm text-mut">{C.memoNote}</p>
        <fieldset>
          <legend className="mb-1 text-sm font-bold">{C.whoLabel}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {C.who.map((w, i) => (
              <label key={w} className={choice}>
                <input type="radio" name={whoName} className="size-6 flex-none accent-brand" checked={who === i} onChange={() => setWho(i)} />
                <span>{w}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-bold">{C.topicsLabel}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {C.topics.map((t, i) => (
              <label key={t} className={choice}>
                <input type="checkbox" className="size-6 flex-none accent-brand" checked={picked.includes(i)} onChange={() => toggle(i)} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <TextArea label={C.freeLabel} value={free} onChange={setFree} placeholder={C.freePlaceholder} />
        <div>
          <h4 className="mb-1 text-sm font-bold">{C.sayLabel}</h4>
          <p aria-live="polite" data-testid="consult-memo" className="whitespace-pre-wrap rounded-xl bg-brand-soft/60 p-3">
            {memo}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => void copy()}>
            {C.copy}
          </Button>
          <Button onClick={clear}>{C.clear}</Button>
          <span role="status" className="text-sm">
            {status}
          </span>
        </div>
      </section>
  );
}

/** 項目の記事。まだ記事がない項目は「工事中」と出す */
export function NaviArticle() {
  const { id } = useParams();
  const item = items.find((x) => x.id === id);
  if (!item) {
    return (
      <Page title={M.title}>
        <Empty>{M.notFound}</Empty>
      </Page>
    );
  }
  return (
    <Page title={item.title}>
      <Card className="space-y-5">
        <h2 className="text-xl font-bold">
          <Icon name={NAVI_ICONS[item.id] ?? 'bulb'} className="mr-1.5 size-6 text-brand" />
          {item.title}
        </h2>
        {item.affiliate ? (
          <FacilityNavi />
        ) : item.body.length ? (
          item.body.map((s, i) => (
            <Fragment key={i}>
              <SectionView s={s} />
              {item.consult && i === 0 && <ConsultSearch />}
            </Fragment>
          ))
        ) : (
          <div className="rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-6 text-center dark:bg-amber-950/40">
            <p className="text-2xl font-bold">{M.wip}</p>
            <p className="mt-2">{M.wipBody}</p>
          </div>
        )}
        {item.ads && <ArticleAds ads={item.ads} />}
        {item.consult && <ConsultMemo />}
        <Sources item={item} />
      </Card>
      <p className="text-center">
        <Link to="/navi" className="underline">
          {M.backToList}
        </Link>
      </p>
    </Page>
  );
}
