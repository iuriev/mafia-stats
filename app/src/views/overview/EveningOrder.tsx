// «Игры за вечер»: процент побед по номеру игры за вечер и после победы/поражения, отметка — ожидание по ролям игрока.
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { eveningStats, type EvKey } from '../../lib/stats/evening';
import type { MyGame } from '../../lib/types';
import s from './EveningOrder.module.css';

const LABEL: Record<EvKey, string> = {
  '1': '1-я игра',
  '2': '2-я игра',
  '3': '3-я игра',
  '4+': '4-я и дальше',
  afterW: 'после победы',
  afterL: 'после поражения',
};
/** Для вывода: «Первая игра вечера», «После поражения» и т.д. */
const SUBJ: Record<EvKey, string> = {
  '1': 'Первая игра вечера',
  '2': 'Вторая игра вечера',
  '3': 'Третья игра вечера',
  '4+': 'Четвёртая игра вечера и дальше',
  afterW: 'Игра после победы',
  afterL: 'Игра после поражения',
};

const p = (a: number, b: number) => (b ? Math.round((a * 100) / b) : 0);

export function EveningOrder({ M }: { M: MyGame[] }) {
  const { t } = useTranslation();
  const rows = eveningStats(M).filter((r) => r.n > 0);
  const notable = rows.filter((r) => r.notable);
  return (
    <Panel title="Игры за вечер" className="full">
      <div className={s.rows}>
        {rows.map((r) => (
          <div className={s.row + (r.k.startsWith('after') ? ' ' + s.after : '')} key={r.k} data-ev={r.k}>
            <span className={s.lab}>{t(LABEL[r.k])}</span>
            <span className={s.bar} title={t('ожидаемо {{exp}}%', { exp: p(r.e, r.n) })}>
              <i className={s.fill + (r.notable ? ' ' + (r.z > 0 ? s.up : s.down) : '')} style={{ width: p(r.w, r.n) + '%' }} />
              <i className={s.exp} style={{ left: p(r.e, r.n) + '%' }} />
            </span>
            <span className={s.pct}>{p(r.w, r.n)}%</span>
            <span className={s.cnt}>{t('{{w}} из {{n}}', { w: r.w, n: r.n })}</span>
          </div>
        ))}
      </div>
      <p className="note">{t('Отметка — ожидаемый процент по ролям, на которых игрок играл в этих играх.')}</p>
      {notable.length ? (
        notable.map((r) => (
          <p className={s.verdict} key={r.k}>
            {t(r.z > 0 ? '{{what}} — заметно сильнее: {{pct}}% при ожидаемых {{exp}}%' : '{{what}} — заметно слабее: {{pct}}% при ожидаемых {{exp}}%', {
              what: t(SUBJ[r.k]),
              pct: p(r.w, r.n),
              exp: p(r.e, r.n),
            })}
          </p>
        ))
      ) : (
        <p className={s.verdict}>{t('Заметной разницы нет.')}</p>
      )}
    </Panel>
  );
}
