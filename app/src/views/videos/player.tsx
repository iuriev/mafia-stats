// Плеер YouTube для «Видео с играми» и «Разбора игры»: кнопки времени и модальный <dialog> со встроенным
// видео (youtube-nocookie). Ролики, которые нельзя встраивать (embed=0), сразу открываются в новой вкладке.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { fmtT, ytEmbed, ytUrl } from '../../lib/stats/videos';
import { useVideos } from '../../stores/videos';
import css from './Videos.module.css';

const usePlayer = create<{ at: { vid: string; t: number } | null }>()(() => ({ at: null }));

/** Открыть ролик с отметки времени (с запасом 3 с). */
export function openVideo(vid: string, t: number): void {
  if (useVideos.getState().V[vid]?.[2] === 0) {
    window.open(ytUrl(vid, t), '_blank', 'noopener');
    return;
  }
  usePlayer.setState({ at: { vid, t } });
}

/** Кнопка времени: «12:34» → видео с этого места. */
export function TimeBtn({ vid, t, sm = false }: { vid: string; t: number; sm?: boolean }) {
  return (
    <button type="button" className={css.vdt + (sm ? ' ' + css.sm : '')} data-vt={vid} data-vs={t} onClick={() => openVideo(vid, t)}>
      {fmtT(t)}
    </button>
  );
}

/** «▶ Игра с начала · 1:23» и название ролика. */
export function StartRow({ vid, t, children }: { vid: string; t: number; children?: React.ReactNode }) {
  const { t: tr } = useTranslation();
  const title = useVideos((s) => s.V[vid]?.[0] ?? '');
  return (
    <div className={css.vdh}>
      <button type="button" className="btn ghost sm" data-vt={vid} data-vs={t} onClick={() => openVideo(vid, t)}>
        ▶ {tr('Игра с начала')} · {fmtT(t)}
      </button>
      {children}
      {/* С кнопкой «Разбор игры» обе кнопки в одном ряду, название видео — строкой ниже. */}
      <span className={'mut ' + css.vdv + (children ? ' ' + css.vdvw : '')} data-notr>
        {title}
      </span>
    </div>
  );
}

// closedby="any" — закрытие кликом по фону (Chrome/Firefox); для Safari ниже запасной обработчик клика.
const lightDismiss = { closedby: 'any' } as Record<string, string>;

/** Диалог с плеером; рендерится один раз в разделе. */
export function VideoDialog() {
  const { t } = useTranslation();
  const at = usePlayer((s) => s.at);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (at && !d.open) d.showModal();
    if (!at && d.open) d.close();
  }, [at]);
  useEffect(() => () => usePlayer.setState({ at: null }), []);

  const onClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const d = dlg.current;
    if (!d || e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: клик мимо окна — запасной способ закрыть для мыши (если нет closedby); с клавиатуры закрывает Escape
    <dialog id="vidDlg" ref={dlg} aria-label={t('Видео игры')} {...lightDismiss} onClose={() => usePlayer.setState({ at: null })} onClick={onClick}>
      <div className={css.vdbar}>
        <a id="vdExt" target="_blank" rel="noopener" href={at ? ytUrl(at.vid, at.t) : undefined}>
          {t('Открыть на YouTube')} ↗
        </a>
        <button type="button" className="btn ghost sm" id="vdClose" onClick={() => dlg.current?.close()}>
          {t('Закрыть')}
        </button>
      </div>
      <div className={css.vdframe}>
        <iframe
          id="vdIf"
          src={at ? ytEmbed(at.vid, at.t) : 'about:blank'}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          title="YouTube"
        ></iframe>
      </div>
    </dialog>
  );
}
