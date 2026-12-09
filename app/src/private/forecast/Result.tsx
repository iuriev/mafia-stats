// «Прогноз: кто какое место займёт»: таблица мест по симуляции, итог словами, «Как я считаю».
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import type { PlayerKey } from '../../lib/types';
import type { SimRow } from '../lib/forecast';
import { rich } from '../lib/rich';
import css from './Forecast.module.css';

export interface ResRow extends SimRow {
  label: string;
  isNew: boolean;
}

const pc = (x: number) => Math.round(x * 100) + '%';

export function FcResult({ res, me, fgn }: { res: ResRow[]; me: PlayerKey; fgn: number }) {
  const { t } = useTranslation();
  const n = res.length;
  const mx = Math.max(...res.map((r) => r.mean), 0.1);
  return (
    <Panel title={t('Прогноз: кто какое место займёт')} className="full" id="fcres">
      <div className="tw">
        <table className={`${css.fct} ${css.res}`}>
          <thead>
            <tr>
              <th>{t('Место')}</th>
              <th>{t('Игрок')}</th>
              <th>{t('≈ Баллы за вечер')}</th>
              <th>
                {t('Шанс')}
                <br />
                {t('на 1-е')}
              </th>
              <th>{t('В топ-3')}</th>
              <th>
                {t('Шансы на каждое место')}
                <br />
                <span className="mut" style={{ fontWeight: 600 }}>
                  {t('1-е → {{n}}-е', { n })}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {res.map((r, pl) => {
              const mxp = Math.max(...r.pd);
              const few = !r.isNew && r.m.g < 20;
              return (
                <tr key={r.i} className={r.k === me ? css.me : ''} data-me={r.k === me ? '' : undefined}>
                  <td className={css.pl}>{pl + 1}</td>
                  <td>
                    <b>{r.label}</b>
                    {r.isNew ? (
                      <span className={`${css.sub} ${css.warn}`}>{t('нет в базе — считаю как среднего игрока')}</span>
                    ) : few ? (
                      <span className={`${css.sub} ${css.warn}`}>{t('мало игр ({{n}}) — прогноз грубый', { n: r.m.g })}</span>
                    ) : (
                      <span className={`${css.sub} mut`}>
                        {t('{{count}} игр', { count: r.m.g })} · {t('{{p}} побед', { p: pc(r.m.wr ?? 0) })}
                      </span>
                    )}
                  </td>
                  <td className={css.pts}>
                    <b>{r.mean.toFixed(1)}</b>
                    <span className={css.rng}>{t('обычно {{a}}–{{b}}', { a: r.p10.toFixed(1), b: r.p90.toFixed(1) })}</span>
                    <div className={css.pbar}>
                      <span style={{ width: (r.mean / mx) * 100 + '%' }}></span>
                    </div>
                  </td>
                  <td>
                    <b>{pc(r.p1)}</b>
                  </td>
                  <td>{pc(r.top3)}</td>
                  <td>
                    <div className={css.pd} title={t('Вероятность каждого места: слева 1-е, справа {{n}}-е', { n })}>
                      {r.pd.map((p, j) => (
                        <i
                          key={j}
                          className={p < 0.005 ? css.e : undefined}
                          style={p >= 0.005 ? { opacity: (0.15 + (0.85 * p) / mxp).toFixed(2) } : undefined}
                          title={t('{{j}}-е место: {{p}}', { j: j + 1, p: pc(p) })}
                        ></i>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="summary">
        <Summary res={res} me={me} fgn={fgn} />
      </div>
      <details style={{ marginTop: 14 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('Как я считаю')}</summary>
        <div className="mut" style={{ fontSize: 14, lineHeight: 1.55, marginTop: 8 }}>
          <p>
            {t(
              'Для каждого игрока беру процент побед и средние допы отдельно за мирного, шерифа, мафию и дона — по играм с учётом фильтров «Источник» и «Период» сверху. Если игр мало, результат подтягиваю к среднему по клубу, чтобы 3 игры не делали из новичка гения.',
            )}
          </p>
          <p>
            {t(
              'Потом 4000 раз «проигрываю» вечер: в каждой игре случайно раздаю роли, шанс победы команды зависит от силы тех, кто в ней оказался. Баллы за игру = 1 за победу + допы (средние для этого игрока в этой роли). Итоговое место — по сумме баллов; шансы на места — как часто так вышло в 4000 вечерах.',
            )}
          </p>
          <p>{t('Не учитываются: рассадка по номерам, штрафы, форма дня и кто с кем в ссоре.')}</p>
        </div>
      </details>
    </Panel>
  );
}

/** Итог словами: фаворит, где я, тёмные лошадки, разрыв, мало данных, больше/меньше стола. */
function Summary({ res, me, fgn }: { res: ResRow[]; me: PlayerKey; fgn: number }) {
  const { t } = useTranslation();
  const n = res.length;
  const f = res[0]!,
    s2 = res[1]!;
  const gap = res[Math.min(2, n - 1)]!.mean - res[Math.min(6, n - 1)]!.mean;
  const dark = res
    .slice(3)
    .filter((r) => r.top3 >= 0.25)
    .map((r) => r.label);
  const unk = res.filter((r) => r.isNew || r.m.g < 20).map((r) => r.label);
  const meR = res.findIndex((r) => r.k === me);
  const out: ReactNode[] = [];
  out.push(
    <p key="f">
      <b>{t('Фаворит — {{name}}', { name: f.label })}</b>
      {': '}
      {t('в среднем ≈{{mean}} балла за {{count}} игр, первое место примерно в {{p}} вечеров.', { mean: f.mean.toFixed(1), count: fgn, p: pc(f.p1) })}{' '}
      {f.p1 - s2.p1 < 0.05
        ? t('Почти вровень с ним по шансам {{name}} ({{p}}) — тут фактически двое фаворитов.', { name: s2.label, p: pc(s2.p1) })
        : t('Ближайший преследователь — {{name}} ({{p}}).', { name: s2.label, p: pc(s2.p1) })}
    </p>,
  );
  if (meR >= 0)
    out.push(
      <p key="me">
        {rich(t, 'Ты по прогнозу на {{place}}: ≈{{mean}} балла, шанс на топ-3 — {{p}}.', {
          place: <b>{t('{{n}}-м месте', { n: meR + 1 })}</b>,
          mean: res[meR]!.mean.toFixed(1),
          p: pc(res[meR]!.top3),
        })}
      </p>,
    );
  if (dark.length) out.push(<p key="dk">{t('Тёмные лошадки (в среднем ниже, но в топ-3 попадают часто): {{list}}.', { list: dark.join(', ') })}</p>);
  const rg = Math.round(gap);
  out.push(
    <p key="gap">
      {t('Разница между 3-м и {{m}}-м местом всего ≈{{gap}} балла — {{what}}.', {
        m: Math.min(7, n),
        gap: gap.toFixed(1),
        what: gap < 1 ? t('меньше одной выигранной игры') : t('примерно {{count}} побед', { count: rg }),
      })}{' '}
      {t('Даже у фаворита шанс выиграть вечер редко выше 30%: в мафии за 4–8 игр решает рассадка ролей и удача.')}
    </p>,
  );
  if (unk.length)
    out.push(
      <p key="unk" className="mut">
        {t('Мало данных: {{list}} — для них прогноз близок к среднему игроку клуба.', { list: unk.join(', ') })}
      </p>,
    );
  if (n > 10)
    out.push(
      <p key="big" className="mut">
        {t('Игроков {{n}} — больше одного стола. Считаю, что в каждой игре садятся 10 человек и все играют примерно поровну (≈{{per}} игр на человека).', {
          n,
          per: ((fgn * 10) / n).toFixed(1),
        })}
      </p>,
    );
  if (n < 10)
    out.push(
      <p key="small" className="mut">
        {t('Игроков меньше 10 — свободные места заполняю «средним игроком клуба», в таблице их нет.')}
      </p>,
    );
  return <>{out}</>;
}
