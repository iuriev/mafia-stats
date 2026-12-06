// «Скопировать ссылку» на статистику выбранного игрока.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

type St = 'idle' | 'done' | 'fail';
const LABEL: Record<St, string> = { idle: 'Скопировать ссылку', done: 'Ссылка скопирована', fail: 'Не удалось скопировать' };

export function ShareButton() {
  const { t } = useTranslation();
  const [st, setSt] = useState<St>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + '#' + location.hash.slice(1));
      setSt('done');
    } catch {
      setSt('fail');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSt('idle'), 1800);
  };
  return (
    <button
      type="button"
      className={'btn ghost sm share' + (st === 'done' ? ' done' : '')}
      id="share"
      title={t('Скопировать ссылку на статистику этого игрока')}
      aria-label={t('Скопировать ссылку')}
      onClick={() => void click()}
    >
      <svg className="i-ln" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6"
        />
      </svg>
      <svg className="i-ok" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
      <span className="sl">{t(LABEL[st])}</span>
    </button>
  );
}
