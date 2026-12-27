import { APP_NAME, APP_SUBTITLE, BRAND_NAME } from '../messages/ja';

/** ヘッダーの画像（Wit Welfare のロゴ）。public/brand に置いた透過PNG（P11-09。P37-03 で新しいロゴに替えた：683×120、64色、約10KB） */
export function BrandLogo({ className = 'h-7' }: { className?: string }) {
  return <img data-brand-logo src={`${import.meta.env.BASE_URL}brand/wit-welfare.png`} alt={BRAND_NAME} width={683} height={120} className={`w-auto ${className}`} />;
}

/**
 * アプリ名とサブタイトル（P11-05）。大きさは画面ごとに変える。
 * sm は聞き取りの画面の上部だけで使う（P44-01：声かけの場所を広く取る）。
 * 画面の見出し（h1）がほかにある画面では heading=false にして、見出しを2つにしない（P16-01）
 */
export function AppTitle({ size = 'md', logo = false, heading = true }: { size?: 'sm' | 'md' | 'lg' | 'xl'; logo?: boolean; heading?: boolean }) {
  const title = size === 'xl' ? 'text-3xl' : size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-xl';
  const Name = heading ? 'h1' : 'p';
  return (
    <div className="space-y-2">
      {logo && <BrandLogo className={size === 'md' ? 'h-7' : 'h-10'} />}
      <div>
        <Name className={`${title} font-bold leading-tight text-brand`}>{APP_NAME}</Name>
        <p className={`${size === 'sm' ? 'text-[0.67rem] leading-tight' : size === 'md' ? 'text-xs' : 'text-sm'} whitespace-nowrap font-bold text-mut`}>{APP_SUBTITLE}</p>
      </div>
    </div>
  );
}
