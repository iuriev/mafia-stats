// «Спросить» (приватный раздел): вопросы своими словами — Claude считает ответ кодом по играм текущего фильтра.
// Перенос ask()/drawLog() и обработчиков формы из site/private.js и site/index.html.
// Ответы Claude показываются как текст (без HTML) и не переводятся.
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { PERIODS } from '../../components/Filters';
import { name } from '../../lib/players';
import { useData } from '../../stores/data';
import { useSettings } from '../../stores/settings';
import { useSel } from '../../views/overview/useSel';
import type { ViewProps } from '../../views/registry';
import { SUG } from './lib';
import { resetAsk, send, useAsk, type Msg } from './store';
import css from './Ask.module.css';

/** Подпись периода как в выпадающем списке «Период» (годы не переводятся). */
export function periodLabel(per: string, t: TFunction): string {
  const l = PERIODS.find(([v]) => v === per)?.[1] ?? per;
  return /[А-Яа-яЁё]/.test(l) ? t(l) : l;
}

function Message({ m }: { m: Msg }) {
  const { t } = useTranslation();
  const text = m.note ? t(m.note) + (m.detail ? ' ' + m.detail : '') : m.content || '…';
  const q = m.role === 'user';
  return (
    <div className={css.msg + ' ' + css[q ? 'q' : 'a'] + (m.err ? ' ' + css.err : '')} data-msg={q ? 'q' : 'a'} data-err={m.err ? '' : undefined}>
      {text}
    </div>
  );
}

export default function AskView(_: ViewProps) {
  const { t, i18n } = useTranslation();
  const sel = useSel();
  const owner = useData((s) => s.OWNER);
  const { log, busy, off, status } = useAsk();
  const [q, setQ] = useState('');
  if (!sel) return null;
  const { A, M, me, ctx } = sel;
  const D = ctx.D;

  const ask = (text: string) => {
    if (!owner) return;
    const S = useSettings.getState().S;
    void send(text, { D, A, me, src: S.src, period: periodLabel(S.per, t), uk: i18n.language === 'uk' });
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const v = q;
    setQ('');
    ask(v);
  };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={css.ask}>
      <div>
        {off && (
          <div className="pan">
            <p style={{ margin: 0 }}>
              {t('Вопросы своими словами пока недоступны: на сервере не задан ключ Anthropic API (переменная ANTHROPIC_API_KEY). Остальные вкладки работают.')}
            </p>
          </div>
        )}
        <div className={css.log} id="log" data-notr={log.length ? '' : undefined}>
          {log.length ? (
            log.map((m, i) => <Message key={i} m={m} />)
          ) : (
            <div className="pan">
              <h2>{t('Спроси что угодно про игры')}</h2>
              <p className="mut" style={{ margin: 0 }}>
                {t('Claude посчитает ответ кодом по')} {A.length} {t('играм текущего фильтра; «я» — это')} <span data-notr>{name(D, me)}</span> ({M.length}{' '}
                {t('игр). Например: «как я играю за шерифа против Sarmat», «кого чаще всего проверяют первым шерифы», «мой лучший месяц».')}
              </p>
            </div>
          )}
        </div>
        <form className={css.askbox} id="af" onSubmit={submit}>
          <textarea
            id="aq"
            rows={2}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={key}
            placeholder={t('Например: кого я чаще всего убиваю первым, когда я дон?')}
            aria-label={t('Вопрос')}
          />
          <button className="btn" id="ab" type="submit" disabled={busy}>
            {t('Спросить')}
          </button>
        </form>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost sm" id="aclear" type="button" onClick={resetAsk}>
            {t('Новый разговор')}
          </button>
          <span className="mut" id="ast">
            {busy && status ? t(status) : ''}
          </span>
        </div>
      </div>
      <div className="pan">
        <h2>{t('Готовые вопросы')}</h2>
        <div className={css.sugg}>
          {SUG.map((s) => (
            <button key={s} type="button" data-s={s} onClick={() => ask(t(s))}>
              {t(s)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
