import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  CONTACT_FIELDS,
  buildContactMail,
  charLength,
  validateContact,
  validateContactField,
  type ContactError,
  type ContactField,
  type ContactInput,
  type ContactMail,
} from '../lib/contact';
import { CONTACT_CATEGORIES, MESSAGE_MAX, contactText as C } from '../messages/screens/contact';
import { fill } from '../messages/ja';
import { Button, Card } from '../ui/kit';

const EMPTY: ContactInput = { email: '', category: '', message: '', name: '' };

const inputClass =
  'w-full rounded-xl border-2 border-black/15 bg-white px-3 text-base aria-[invalid=true]:border-alert aria-[invalid=true]:bg-red-50 dark:border-white/20 dark:bg-[#121816] dark:aria-[invalid=true]:bg-red-950/40';
const errorClass = 'mt-1 text-sm font-bold text-alert dark:text-red-300';
const hintClass = 'mb-1 text-sm text-ink/75 dark:text-white/75';

function Badge({ required }: { required: boolean }) {
  return required ? (
    <span className="ml-2 inline-block rounded bg-alert px-1.5 py-0.5 align-[2px] text-xs font-bold leading-none text-white">{C.req}</span>
  ) : (
    <span className="ml-2 inline-block rounded border border-black/30 px-1.5 py-0.5 align-[2px] text-xs font-bold leading-none text-ink/75 dark:border-white/30 dark:text-white/75">
      {C.opt}
    </span>
  );
}

function FieldError({ id, text }: { id: string; text: string | undefined }) {
  return (
    <p id={id} className={errorClass} hidden={!text}>
      {text ? `！ ${text}` : ''}
    </p>
  );
}

function Copy({ value, label, onDone }: { value: string; label: string; onDone: (s: string) => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      onDone(C.ready.copied);
    } catch {
      onDone(C.ready.copyFailed);
    }
  };
  return (
    <Button size="sm" onClick={() => void copy()}>
      {label}
    </Button>
  );
}

function MailRow({ label, children, copy }: { label: string; children: ReactNode; copy: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm font-bold">{label}</dt>
      <dd className="space-y-2">
        <div className="whitespace-pre-wrap rounded-xl bg-brand-soft/60 p-3 [overflow-wrap:anywhere] dark:bg-white/10">{children}</div>
        {copy}
      </dd>
    </div>
  );
}

/**
 * お問い合わせフォーム（P23-01・Issue #10。添付の contact-form の画面を元にした）。
 * GitHub Pages にはサーバーがないので、入力をアプリから送らず、利用者のメールアプリに宛先・件名・本文を入れて渡す（ADR-0016）。
 * 入力は React の状態にだけ持ち、IndexedDB・sessionStorage・URL・アクセス解析のどれにも入れない（画面を離れると消える）
 */
export function ContactForm() {
  const base = useId();
  const id = (f: string) => `${base}-${f}`;
  const [input, setInput] = useState<ContactInput>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});
  const [summary, setSummary] = useState<readonly ContactError[]>([]);
  const [mail, setMail] = useState<ContactMail | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const summaryRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef<HTMLHeadingElement>(null);
  const controls = useRef<Partial<Record<ContactField, HTMLElement | null>>>({});

  // 最新の入力。描画を待たずに更新し、続けて押された「メールの文面を作る」や blur でも古い値を読まないようにする
  const latest = useRef<ContactInput>(EMPTY);

  const update = (field: ContactField, value: string) => {
    const next = { ...latest.current, [field]: value } as ContactInput;
    latest.current = next;
    setInput(next);
    setTouched((t) => ({ ...t, [field]: true }));
    // 表示中のエラーは、直った時点で消す（入力中は新しいエラーを出さない）
    if (!validateContactField(field, next)) setErrors((e) => (e[field] ? { ...e, [field]: '' } : e));
    // 入力を変えたら、作った文面は作り直す
    setMail(null);
    setCopyStatus('');
  };
  const onBlur = (field: ContactField) => {
    if (touched[field]) setErrors((e) => ({ ...e, [field]: validateContactField(field, latest.current) }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = latest.current;
    const found = validateContact(input);
    setErrors(Object.fromEntries(CONTACT_FIELDS.map((f) => [f, found.find((x) => x.field === f)?.message ?? ''])));
    setSummary(found);
    if (found.length) {
      setMail(null);
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setMail(buildContactMail(input));
    setCopyStatus('');
    requestAnimationFrame(() => readyRef.current?.focus());
  };

  const focusField = (field: ContactField) => {
    const el = field === 'category' ? document.querySelector<HTMLInputElement>(`input[name="${id('category')}"]`) : controls.current[field];
    el?.focus();
  };

  const edit = () => {
    setMail(null);
    setCopyStatus('');
    controls.current.message?.focus();
  };

  const rest = MESSAGE_MAX - charLength(input.message);
  const counter = rest >= 0 ? fill(C.message.rest, { n: rest.toLocaleString('ja-JP') }) : fill(C.message.over, { n: (-rest).toLocaleString('ja-JP') });
  const invalid = (f: ContactField) => (errors[f] ? true : undefined);
  const choice = 'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-black/10 px-3 py-2 dark:border-white/15';

  return (
    <Card className="space-y-4" aria-labelledby={id('title')}>
      <div className="space-y-1">
        <h2 id={id('title')} className="text-lg font-bold">
          {C.heading}
        </h2>
        <p>{C.lead}</p>
        <p className="text-sm">
          <Badge required />
          <span className="ml-1">{C.reqNote}</span>
        </p>
        <p className="text-sm text-ink/75 dark:text-white/75">{C.howItWorks}</p>
      </div>

      {summary.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="scroll-mt-40 rounded-xl border-2 border-alert bg-red-50 px-4 py-3 dark:bg-red-950/40">
          <h3 className="font-bold">{C.errorTitle}</h3>
          <ul className="list-disc pl-5">
            {summary.map((x) => (
              <li key={x.field}>
                <a
                  href={`#${id(x.field)}`}
                  className="font-bold text-alert underline dark:text-red-300"
                  onClick={(e) => {
                    e.preventDefault();
                    focusField(x.field);
                  }}
                >
                  {x.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form noValidate onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor={id('email')} className="block font-bold">
            {C.email.label}
            <Badge required={false} />
          </label>
          <p id={id('email-hint')} className={hintClass}>
            {C.email.hint}
          </p>
          <input
            id={id('email')}
            ref={(el) => {
              controls.current.email = el;
            }}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={254}
            value={input.email}
            onChange={(e) => update('email', e.target.value)}
            onBlur={() => onBlur('email')}
            aria-invalid={invalid('email')}
            aria-describedby={`${id('email-hint')} ${id('email-error')}`}
            className={`min-h-12 ${inputClass}`}
          />
          <FieldError id={id('email-error')} text={errors.email} />
        </div>

        <fieldset aria-invalid={invalid('category')} aria-describedby={id('category-error')}>
          <legend className="mb-1 font-bold">
            {C.category.legend}
            <Badge required />
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {CONTACT_CATEGORIES.map((c) => (
              <label key={c.value} className={`${choice} ${errors.category ? 'border-alert dark:border-red-300' : ''}`}>
                <input
                  type="radio"
                  name={id('category')}
                  value={c.value}
                  className="size-6 flex-none accent-brand"
                  checked={input.category === c.value}
                  onChange={() => update('category', c.value)}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
          <FieldError id={id('category-error')} text={errors.category} />
        </fieldset>

        <div>
          <label htmlFor={id('message')} className="block font-bold">
            {C.message.label}
            <Badge required />
          </label>
          <p id={id('message-hint')} className={hintClass}>
            {C.message.hint}
          </p>
          <textarea
            id={id('message')}
            ref={(el) => {
              controls.current.message = el;
            }}
            rows={7}
            value={input.message}
            onChange={(e) => update('message', e.target.value)}
            onBlur={() => onBlur('message')}
            aria-invalid={invalid('message')}
            aria-describedby={`${id('message-hint')} ${id('message-count')} ${id('message-error')}`}
            className={`min-h-40 py-2 ${inputClass}`}
          />
          <p id={id('message-count')} aria-live="polite" className={`text-right text-sm ${rest < 0 ? 'font-bold text-alert dark:text-red-300' : 'text-ink/75 dark:text-white/75'}`}>
            {counter}
          </p>
          <FieldError id={id('message-error')} text={errors.message} />
        </div>

        <div>
          <label htmlFor={id('name')} className="block font-bold">
            {C.name.label}
            <Badge required={false} />
          </label>
          <p id={id('name-hint')} className={hintClass}>
            {C.name.hint}
          </p>
          <input
            id={id('name')}
            ref={(el) => {
              controls.current.name = el;
            }}
            type="text"
            autoComplete="name"
            maxLength={100}
            value={input.name}
            onChange={(e) => update('name', e.target.value)}
            onBlur={() => onBlur('name')}
            aria-invalid={invalid('name')}
            aria-describedby={`${id('name-hint')} ${id('name-error')}`}
            className={`min-h-12 ${inputClass}`}
          />
          <FieldError id={id('name-error')} text={errors.name} />
        </div>

        <p className="text-sm text-ink/75 dark:text-white/75">
          {C.privacy.before}
          <Link to="/privacy" className="underline">
            {C.privacy.label}
          </Link>
          {C.privacy.after}
        </p>
        <Button type="submit" variant="primary" className="w-full">
          {C.submit}
        </Button>
      </form>

      {mail && (
        <section aria-labelledby={id('ready')} className="space-y-3 rounded-xl border-2 border-brand/40 p-4 dark:border-white/20">
          <h3 id={id('ready')} ref={readyRef} tabIndex={-1} className="scroll-mt-40 text-lg font-bold">
            {C.ready.heading}
          </h3>
          <p>{C.ready.body}</p>
          <a
            href={mail.href}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand px-4 font-bold text-white hover:bg-brand/90"
          >
            {C.ready.open}
          </a>
          <h4 className="font-bold">{C.ready.fallbackHeading}</h4>
          <p className="text-sm">{C.ready.fallbackBody}</p>
          <dl className="space-y-3">
            <MailRow label={C.ready.toLabel} copy={<Copy value={mail.to} label={C.ready.copyTo} onDone={setCopyStatus} />}>
              {mail.to}
            </MailRow>
            <MailRow label={C.ready.subjectLabel} copy={<Copy value={mail.subject} label={C.ready.copySubject} onDone={setCopyStatus} />}>
              {mail.subject}
            </MailRow>
            <MailRow label={C.ready.bodyLabel} copy={<Copy value={mail.body} label={C.ready.copyBody} onDone={setCopyStatus} />}>
              <span data-testid="contact-mail-body">{mail.body}</span>
            </MailRow>
          </dl>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={edit}>{C.ready.edit}</Button>
            <span role="status" className="text-sm">
              {copyStatus}
            </span>
          </div>
        </section>
      )}
    </Card>
  );
}
