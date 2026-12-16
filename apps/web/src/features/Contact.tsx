import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  CONTACT_FIELDS,
  buildContactBody,
  charLength,
  sendContact,
  validateContact,
  validateContactField,
  type ContactError,
  type ContactField,
  type ContactInput,
} from '../lib/contact';
import { CONTACT_TOPICS, EMAIL_MAX, MESSAGE_MAX, NAME_MAX, contactText as C, type ContactTopic } from '../messages/screens/contact';
import { fill } from '../messages/ja';
import { Button, Card } from '../ui/kit';

const EMPTY: ContactInput = { name: '', email: '', topic: CONTACT_TOPICS[0], message: '' };

const inputClass =
  'w-full rounded-xl border-2 border-black/15 bg-white px-3 text-base aria-[invalid=true]:border-alert aria-[invalid=true]:bg-red-50 disabled:opacity-60 dark:border-white/20 dark:bg-[#121816] dark:aria-[invalid=true]:bg-red-950/40';
const errorClass = 'mt-1 text-sm font-bold text-alert dark:text-red-300';
const hintClass = 'mb-1 text-sm text-ink/75 dark:text-white/75';

function Required() {
  return <span className="ml-2 inline-block rounded bg-alert px-1.5 py-0.5 align-[2px] text-xs font-bold leading-none text-white">{C.req}</span>;
}

function FieldError({ id, text }: { id: string; text: string | undefined }) {
  return (
    <p id={id} className={errorClass} hidden={!text}>
      {text ? `！ ${text}` : ''}
    </p>
  );
}

type Result = { ok: boolean; text: string } | null;

/**
 * お問い合わせフォーム（P31-01。Wit-Hub のホームページのフォームを元にした）。
 * 「送信する」を押したときだけ、入力を受付先（Google Apps Script）へ送り、運営者の Google スプレッドシートに記録する（ADR-0020）。
 * 入力は React の状態にだけ持ち、IndexedDB・sessionStorage・URL・アクセス解析のどれにも入れない（画面を離れると消える）
 */
export function ContactForm() {
  const base = useId();
  const id = (f: string) => `${base}-${f}`;
  const [input, setInput] = useState<ContactInput>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});
  const [summary, setSummary] = useState<readonly ContactError[]>([]);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const controls = useRef<Partial<Record<ContactField, HTMLElement | null>>>({});

  // 最新の入力。描画を待たずに更新し、続けて押された「送信する」や blur でも古い値を読まないようにする
  const latest = useRef<ContactInput>(EMPTY);

  const update = <K extends keyof ContactInput>(field: K, value: ContactInput[K]) => {
    const next = { ...latest.current, [field]: value };
    latest.current = next;
    setInput(next);
    setResult(null);
    if (field === 'topic') return;
    const f = field as ContactField;
    setTouched((t) => ({ ...t, [f]: true }));
    // 表示中のエラーは、直った時点で消す（入力中は新しいエラーを出さない）
    if (!validateContactField(f, next)) setErrors((e) => (e[f] ? { ...e, [f]: '' } : e));
  };
  const onBlur = (field: ContactField) => {
    if (touched[field]) setErrors((e) => ({ ...e, [field]: validateContactField(field, latest.current) }));
  };

  const showResult = (r: Result) => {
    setResult(r);
    requestAnimationFrame(() => resultRef.current?.focus());
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const current = latest.current;
    const found = validateContact(current);
    setErrors(Object.fromEntries(CONTACT_FIELDS.map((f) => [f, found.find((x) => x.field === f)?.message ?? ''])));
    setSummary(found);
    setResult(null);
    if (found.length) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setSending(true);
    const ok = await sendContact(buildContactBody(current, honeypotRef.current?.value ?? ''));
    setSending(false);
    if (ok) {
      latest.current = EMPTY;
      setInput(EMPTY);
      setTouched({});
      if (honeypotRef.current) honeypotRef.current.value = '';
      showResult({ ok: true, text: C.sent });
    } else {
      // 入力は残し、時間をおいて送り直せるようにする
      showResult({ ok: false, text: C.failed });
    }
  };

  const focusField = (field: ContactField) => controls.current[field]?.focus();

  const rest = MESSAGE_MAX - charLength(input.message);
  const counter = rest >= 0 ? fill(C.message.rest, { n: rest.toLocaleString('ja-JP') }) : fill(C.message.over, { n: (-rest).toLocaleString('ja-JP') });
  const invalid = (f: ContactField) => (errors[f] ? true : undefined);

  return (
    <Card className="space-y-4" aria-labelledby={id('title')}>
      <div className="space-y-2">
        <h2 id={id('title')} className="text-lg font-bold">
          {C.heading}
        </h2>
        <p>{C.lead}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink/75 dark:text-white/75">
          <li>{C.notes.reply}</li>
          <li>{C.notes.consult}</li>
          <li>
            {C.notes.privacy.before}
            <Link to="/privacy" className="underline">
              {C.notes.privacy.label}
            </Link>
            {C.notes.privacy.after}
          </li>
        </ul>
        <p className="text-sm">
          <Required />
          <span className="ml-1">{C.reqNote}</span>
        </p>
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

      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-5" aria-busy={sending || undefined}>
        <div>
          <label htmlFor={id('name')} className="block font-bold">
            {C.name.label}
            <Required />
          </label>
          <input
            id={id('name')}
            ref={(el) => {
              controls.current.name = el;
            }}
            type="text"
            autoComplete="name"
            maxLength={NAME_MAX}
            placeholder={C.name.placeholder}
            value={input.name}
            disabled={sending}
            onChange={(e) => update('name', e.target.value)}
            onBlur={() => onBlur('name')}
            aria-required="true"
            aria-invalid={invalid('name')}
            aria-describedby={id('name-error')}
            className={`min-h-12 ${inputClass}`}
          />
          <FieldError id={id('name-error')} text={errors.name} />
        </div>

        <div>
          <label htmlFor={id('email')} className="block font-bold">
            {C.email.label}
            <Required />
          </label>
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
            maxLength={EMAIL_MAX}
            placeholder={C.email.placeholder}
            value={input.email}
            disabled={sending}
            onChange={(e) => update('email', e.target.value)}
            onBlur={() => onBlur('email')}
            aria-required="true"
            aria-invalid={invalid('email')}
            aria-describedby={id('email-error')}
            className={`min-h-12 ${inputClass}`}
          />
          <FieldError id={id('email-error')} text={errors.email} />
        </div>

        <div>
          <label htmlFor={id('topic')} className="block font-bold">
            {C.topic.label}
          </label>
          <select
            id={id('topic')}
            value={input.topic}
            disabled={sending}
            onChange={(e) => update('topic', e.target.value as ContactTopic)}
            className={`min-h-12 ${inputClass}`}
          >
            {CONTACT_TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={id('message')} className="block font-bold">
            {C.message.label}
            <Required />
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
            placeholder={C.message.placeholder}
            value={input.message}
            disabled={sending}
            onChange={(e) => update('message', e.target.value)}
            onBlur={() => onBlur('message')}
            aria-required="true"
            aria-invalid={invalid('message')}
            aria-describedby={`${id('message-hint')} ${id('message-count')} ${id('message-error')}`}
            className={`min-h-40 py-2 ${inputClass}`}
          />
          <p id={id('message-count')} aria-live="polite" className={`text-right text-sm ${rest < 0 ? 'font-bold text-alert dark:text-red-300' : 'text-ink/75 dark:text-white/75'}`}>
            {counter}
          </p>
          <FieldError id={id('message-error')} text={errors.message} />
        </div>

        {/* スパム対策（人には見えない入力欄。ホームページのフォームと同じ _gotcha） */}
        <div className="hidden" aria-hidden="true">
          <label>
            {C.honeypot}
            <input ref={honeypotRef} type="text" name="_gotcha" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={sending}>
          {sending ? C.sending : C.submit}
        </Button>
      </form>

      {result && (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="status"
          className={`scroll-mt-40 rounded-xl border-2 px-4 py-3 ${
            result.ok ? 'border-brand/50 bg-brand-soft/60 dark:bg-white/10' : 'border-alert bg-red-50 dark:bg-red-950/40'
          }`}
        >
          {result.text}
        </div>
      )}
    </Card>
  );
}
