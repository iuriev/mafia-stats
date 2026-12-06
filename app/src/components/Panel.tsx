// Панель раздела (.pan с h2) и мобильное оглавление «На странице:» по панелям раздела.
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useIsMobile';
import { useToc } from '../stores/toc';

/** Короткие названия панелей для оглавления (как TOCS в старом коде). */
export const TOCS: [RegExp, string][] = [
  [/^Кого мы убиваем первым/, 'Кого убиваем'],
  [/^Кто был доном/, 'Кто убивал меня'],
  [/^Доны против меня/, 'Доны против меня'],
  [/^Мой процент побед по месту и роли/, 'Место и роль'],
  [/^Мой процент побед по месту/, '% по месту'],
  [/^Сколько раз я сидел/, 'Сколько сидел'],
  [/^Меня убили первым/, 'Убит первым'],
  [/^Мои победы по месту: за город/, 'Город / мафия'],
  [/^На каком месте мне лучше/, 'Где садиться'],
  [/^Процент побед по ходу/, 'Динамика'],
  [/^По годам/, 'По годам'],
  [/^Вечер за вечером/, 'Вечера'],
  [/^Игроки клуба по ролям/, 'Игроки по ролям'],
  [/^Какое место убивают первым/, 'Место первой жертвы'],
  [/^Рекорды и ачивки/, 'Рекорды'],
  [/^Партнёры и соперники/, 'Партнёры'],
];
/** Короткое название по русскому заголовку; если нет в TOCS — до первого «:»/«,», не длиннее 22 знаков. */
export function tocShort(title: string): { key: string; cut: boolean } {
  for (const [re, v] of TOCS) if (re.test(title)) return { key: v, cut: false };
  const s = title.split(/[:,]/)[0] ?? title;
  return s.length > 22 ? { key: s.slice(0, 21) + '…', cut: true } : { key: s, cut: false };
}

/** Граница раздела: оболочка ставит на неё key (вкладка + игрок), чтобы раздел начинался заново.
 *  Сами панели регистрируются в общем сторе оглавления stores/toc.ts. */
export function TocProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

interface PanelProps {
  /** Заголовок по-русски (ключ перевода); можно передать готовый узел в head. */
  title?: string;
  head?: ReactNode;
  /** Класс сверх .pan (например full). */
  className?: string;
  id?: string;
  /** Показывать в оглавлении (по умолчанию да, если есть title). */
  toc?: boolean;
  children?: ReactNode;
}

/** .pan с h2; регистрируется в оглавлении. */
export function Panel({ title, head, className, id, toc = true, children }: PanelProps) {
  const { t } = useTranslation();
  const add = useToc((s) => s.add);
  const auto = 'sec-' + useId().replace(/[^\w-]/g, '');
  const pid = id ?? auto;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!toc || !title || !ref.current) return;
    return add({ id: pid, title, el: ref.current });
  }, [add, toc, title, pid]);
  return (
    <div className={'pan' + (className ? ' ' + className : '')} id={pid} ref={ref}>
      {(title || head) && <h2>{head ?? t(title!)}</h2>}
      {children}
    </div>
  );
}

/** Прокрутка к элементу с учётом липкой шапки и оглавления. */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const off =
    ((document.querySelector('.side') as HTMLElement | null)?.offsetHeight || 0) +
    ((document.querySelector('.toc') as HTMLElement | null)?.offsetHeight || 0) +
    8;
  window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - off, behavior: 'smooth' });
}

/** Мобильное оглавление: только на мобильном и если панелей с заголовком две и больше. */
export function Toc() {
  const { t } = useTranslation();
  const mobile = useIsMobile();
  const items = useToc((s) => s.items);
  if (!mobile || items.length < 2) return null;
  return (
    <nav className="toc" aria-label={t('Разделы страницы')}>
      <span className="toc-l">{t('На странице:')}</span>
      {items.map((e) => {
        const s = tocShort(e.title);
        return (
          <button key={e.id} type="button" onClick={() => scrollToSection(e.id)}>
            {s.cut ? s.key : t(s.key)}
          </button>
        );
      })}
    </nav>
  );
}
