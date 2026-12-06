// «Советы на вечер»: кого проверять, искать, стрелять, покупать — только среди сегодняшних игроков.
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { name } from '../../lib/players';
import type { PlayerKey, RawData } from '../../lib/types';
import { tipTop, type TipRow, type Tips } from '../lib/forecast';
import css from './Forecast.module.css';

const P100 = (x: number) => Math.round(x * 100) + '%';

interface CardProps {
  D: RawData;
  title: string;
  sub: string;
  list: TipRow[];
  why: (r: TipRow) => ReactNode[];
  empty: string;
}

function Card({ D, title, sub, list, why, empty }: CardProps) {
  const { t } = useTranslation();
  return (
    <div className={css.tip} data-tip>
      <h3>{t(title)}</h3>
      <p className={'mut ' + css['tip-s']}>{t(sub)}</p>
      <ol>
        {list.map((r) => {
          const w = why(r);
          return (
            <li key={String(r.k)}>
              <b>{name(D, r.k)}</b>
              {r.g < 20 && (
                <>
                  {' '}
                  <span className={css.fst + ' ' + css.mb}>{t('мало игр')}</span>
                </>
              )}
              <div className={css['tip-w']}>
                {w.length
                  ? w.map((x, i) => (
                      <Fragment key={i}>
                        {i ? ' · ' : ''}
                        {x}
                      </Fragment>
                    ))
                  : t(empty)}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function FcTips({ D, tp, me, inList }: { D: RawData; tp: Tips; me: PlayerKey; inList: boolean }) {
  const { t } = useTranslation();
  const { rows, clubB, clubR, clubS } = tp;
  const few = (n: number) =>
    n < 10 && (
      <>
        {' — '}
        <b style={{ color: 'var(--gold)' }}>{t('мало общих игр')}</b>
      </>
    );
  const meName = name(D, me);
  const sher = (
    <Card
      D={D}
      title="Я шериф — кого проверять первым"
      sub="Самые опасные в чёрной роли: если он мафия, город без проверки, скорее всего, проиграет."
      list={tipTop(rows, 'sSher')}
      empty="нет данных — считаю как среднего"
      why={(r) => {
        const o: ReactNode[] = [];
        if (r.B.n) o.push(t('в мафии выигрывает {{p}} ({{w}} из {{n}}; клуб {{c}})', { p: P100(r.B.raw!), w: r.B.w, n: r.B.n, c: P100(clubB) }));
        if (r.hb.n) o.push(t('когда он чёрный, а ты красный, — ты выигрываешь {{w}} из {{n}} (обычно {{b}})', { w: r.hb.w, n: r.hb.n, b: P100(r.hb.base) }));
        return o;
      }}
    />
  );
  const civ = (
    <Card
      D={D}
      title="Я мирный — кого искать"
      sub="Кто обыгрывает именно тебя: когда он был чёрным, а ты красным, город с тобой проигрывал чаще обычного."
      list={tipTop(rows, 'sCiv')}
      empty="нет общих игр"
      why={(r) => {
        const o: ReactNode[] = [];
        if (r.hb.n)
          o.push(
            <>
              {t('он чёрный, ты красный — ты выиграл {{w}} из {{n}} ({{p}}; обычно {{b}})', {
                w: r.hb.w,
                n: r.hb.n,
                p: P100(r.hb.w / r.hb.n),
                b: P100(r.hb.base),
              })}
              {few(r.hb.n)}
            </>,
          );
        if (r.B.n) o.push(t('в мафии вообще выигрывает {{p}}', { p: P100(r.B.raw!) }));
        return o;
      }}
    />
  );
  const shoot = (
    <Card
      D={D}
      title="Я мафия — кого стрелять"
      sub="Самые сильные красные: с ними в городе мафия чаще проигрывает."
      list={tipTop(rows, 'sShoot')}
      empty="нет данных — считаю как среднего"
      why={(r) => {
        const o: ReactNode[] = [];
        if (r.R.n) o.push(t('за город выигрывает {{p}} ({{w}} из {{n}}; клуб {{c}})', { p: P100(r.R.raw!), w: r.R.w, n: r.R.n, c: P100(clubR) }));
        if (r.hr.n) o.push(t('когда он красный, а ты чёрный, — ты выигрываешь {{w}} из {{n}} (обычно {{b}})', { w: r.hr.w, n: r.hr.n, b: P100(r.hr.base) }));
        if (r.fk != null && r.fkN >= 10) o.push(t('клуб стреляет его первым в {{p}} игр за город', { p: P100(r.fk) }));
        return o;
      }}
    />
  );
  const buy = (
    <Card
      D={D}
      title="Я мафия — кого покупать"
      sub="Кого тебе легче всего переиграть: когда он красный, а ты чёрный, ты выигрываешь чаще обычного. Его проще убедить и держать на своей стороне — и выгоднее оставить в живых."
      list={tipTop(rows, 'sBuy')}
      empty="нет общих игр"
      why={(r) => {
        const o: ReactNode[] = [];
        if (r.hr.n)
          o.push(
            <>
              {t('он красный, ты чёрный — ты выиграл {{w}} из {{n}} ({{p}}; обычно {{b}})', {
                w: r.hr.w,
                n: r.hr.n,
                p: P100(r.hr.w / r.hr.n),
                b: P100(r.hr.base),
              })}
              {few(r.hr.n)}
            </>,
          );
        if (r.R.n) o.push(t('за город вообще выигрывает {{p}}', { p: P100(r.R.raw!) }));
        return o;
      }}
    />
  );
  const don = (
    <Card
      D={D}
      title="Я дон — кого проверять на шерифа"
      sub="Кто опаснее всего, если он шериф: найти его — главная задача дона."
      list={tipTop(rows, 'sDon')}
      empty="нет данных"
      why={(r) => {
        const o: ReactNode[] = [];
        if (r.Sh.n) o.push(t('шерифом выигрывает {{w}} из {{n}} (клуб {{c}})', { w: r.Sh.w, n: r.Sh.n, c: P100(clubS) }));
        if (r.R.n) o.push(t('за город в целом {{p}}', { p: P100(r.R.raw!) }));
        return o;
      }}
    />
  );
  return (
    <Panel
      title={t('Советы на вечер:')}
      head={
        <>
          {t('Советы на вечер:')} {meName}
        </>
      }
      className="full"
      id="fctips"
    >
      <p className="mut" style={{ marginTop: -4 }}>
        {inList
          ? ''
          : t('{{name}} нет в списке игроков — советы всё равно посчитаны для него. Сменить игрока можно в главном выборе сверху.', { name: meName }) + ' '}
        {t('Учитываю только тех, кто сегодня за столом.')}
      </p>
      <h3 className={css.tgh + ' red'}>{t('Если я красный')}</h3>
      <div className={css.tips + ' ' + css.two}>
        {sher}
        {civ}
      </div>
      <h3 className={css.tgh + ' ' + css.blk}>{t('Если я чёрный')}</h3>
      <div className={css.tips}>
        {shoot}
        {buy}
        {don}
      </div>
      <p className="note">
        {t(
          'Это подсказка из статистики, а не из игры: роли раздаются случайно, и решать надо по тому, что происходит за столом — речи, голосования, реакции. Цифры с маленьким числом игр подтянуты к среднему по клубу. Если с игроком мало общих игр, сравнение «ты против него» почти не влияет на порядок.',
        )}
      </p>
    </Panel>
  );
}
