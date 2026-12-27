/**
 * 画面の部品（P6-01・P6-22）：手袋でも押せる大きさ、色だけに頼らない区別、暗い配色への対応
 */
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { t } from '../messages/ja';
import { Icon, type IconName } from './Icon';

/** calm は、押しても心配のない補助のボタン（終える・変えるなど）。赤い danger は、消すときだけ使う（P46-01） */
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'soft' | 'calm';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:brightness-95 dark:hover:brightness-105 disabled:bg-brand/40',
  secondary:
    'bg-card text-ink border-2 border-line hover:border-brand disabled:opacity-50',
  danger: 'bg-alert text-white hover:bg-alert/90 disabled:opacity-50',
  ghost: 'bg-transparent text-brand hover:bg-brand-soft/60 disabled:opacity-50',
  soft: 'bg-brand-soft text-brand hover:bg-brand-soft/80 disabled:opacity-50',
  calm: 'bg-soft text-ink hover:brightness-95 dark:hover:brightness-110 disabled:opacity-50',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const s = size === 'xl' ? 'min-h-24 px-6 text-2xl' : size === 'lg' ? 'min-h-16 px-5 text-xl' : size === 'sm' ? 'min-h-10 px-3 text-sm' : 'min-h-12 px-4 text-base';
  return (
    <button
      type="button"
      className={`inline-flex select-none items-center justify-center gap-2 ${size === 'xl' || size === 'lg' ? 'rounded-3xl' : 'rounded-full'} font-bold transition-colors ${s} ${VARIANT[variant]} ${className}`}
      {...rest}
    />
  );
}

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-2xl bg-card p-4 shadow-[0_1px_0_var(--color-line)] ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function Banner({ tone = 'info', children, className = '' }: { tone?: 'info' | 'warn' | 'alert' | 'ok'; children: ReactNode; className?: string }) {
  const c = {
    info: 'bg-brand-soft text-brand',
    warn: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100',
    alert: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-100',
    ok: 'bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-100',
  }[tone];
  return (
    <div role={tone === 'alert' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm ${c} ${className}`}>
      {children}
    </div>
  );
}

export function Field({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input
        id={id}
        className="min-h-12 w-full rounded-xl border-2 border-line bg-card px-3 text-base"
        {...rest}
      />
      {hint && <span className="mt-1 block text-xs text-mut">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, value, onChange, rows = 3, placeholder }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border-2 border-line bg-card p-3 text-base"
      />
    </label>
  );
}

export function Select<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-12 w-full rounded-xl border-2 border-line bg-card px-3 text-base"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-6 accent-brand" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** compact は聞き取りの画面用（P44-01）：余白だけを詰め、押す場所は 45px を保つ */
export function Chip({ selected, onClick, children, compact }: { selected?: boolean; onClick?: () => void; children: ReactNode; compact?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`${compact ? 'min-h-10 px-3' : 'min-h-11 px-4'} rounded-full border-2 text-sm font-bold ${
        selected ? 'border-brand bg-brand text-on-brand' : 'border-line bg-card text-ink'
      }`}
    >
      {selected && <Icon name="check" className="mr-1 size-4" />}
      {children}
    </button>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className={`m-auto w-[calc(100%-1.5rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-2xl bg-paper p-0 text-ink backdrop:bg-black/50`}
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={t.common.close}>
          <Icon name="close" className="size-5" />
        </Button>
      </div>
      <div className="max-h-[75dvh] overflow-y-auto p-4">{open && children}</div>
    </dialog>
  );
}

export function PageHeader({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="no-print sticky top-[var(--top-bar-h,0px)] z-10 flex min-h-14 items-center gap-2 border-b border-line bg-paper/95 px-3 backdrop-blur">
      {back && (
        <Button variant="ghost" size="sm" onClick={() => nav(-1)} aria-label={t.common.back}>
          <Icon name="left" className="size-5" /> {t.common.back}
        </Button>
      )}
      <h1 className="flex-1 truncate text-lg font-bold">{title}</h1>
      {right}
    </header>
  );
}

export function Page({ title, back, right, children, wide }: { title: string; back?: boolean; right?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <>
      <PageHeader title={title} back={back} right={right} />
      <main className={`mx-auto ${wide ? 'max-w-6xl' : 'max-w-3xl'} space-y-4 p-4 pb-28`}>{children}</main>
    </>
  );
}

export function NavTile({ to, title, sub, icon }: { to: string; title: string; sub?: string; icon?: IconName }) {
  return (
    <Link to={to} className="flex min-h-[4.1rem] items-center gap-2 rounded-2xl bg-card px-2.5 py-1.5 shadow-[0_1px_0_var(--color-line)] hover:ring-2 hover:ring-brand">
      {icon && <Icon name={icon} className="size-[1.6rem] text-brand" />}
      <span className="min-w-0">
        <span data-tile-title className="block text-[0.95rem] font-bold leading-snug">{title}</span>
        {sub && <span className="block text-[0.7rem] leading-snug text-mut">{sub}</span>}
      </span>
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border-2 border-dashed border-line p-6 text-center text-mut">{children}</p>;
}
