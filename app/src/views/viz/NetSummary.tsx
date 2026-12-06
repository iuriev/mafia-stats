// «Что это значит»: выводы по партнёрам и соперникам относительно моего среднего (старый netSummary()).
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { name } from '../../lib/players';
import type { NetSummary as NS, Partner } from '../../lib/stats/viz';
import type { RawData } from '../../lib/types';

export function NetSummary({ D, N, mode }: { D: RawData; N: NS; mode: string }) {
  const { t } = useTranslation();
  const AVp = Math.round(N.AV * 100);
  const f = (w: number, n: number) => t('{{p}}% ({{w}} из {{n}})', { p: Math.round((w * 100) / n), w, n });
  const r = (w: number, n: number) => Math.round((w / n) * 100);
  const who = (o: Partner) => <b>{name(D, o.k)}</b>;
  const list = (a: Partner[], tail: (o: Partner) => ReactNode) =>
    a.map((o, i) => (
      <Fragment key={String(o.k)}>
        {i > 0 && ', '}
        {who(o)}
        {tail(o)}
      </Fragment>
    ));
  const sk = N.sk;
  return (
    <div className="summary">
      <h2>{t('Что это значит')}</h2>
      <p>
        {t('Мой средний процент побед —')} <b>{AVp}%</b> {t('({{w}} из {{n}} игр).', { w: N.w, n: N.n })}{' '}
        {mode === 'bub'
          ? t('Зелёный кружок — с этим игроком в одной команде я выигрываю чаще своего среднего, красный — реже.')
          : t('Красные линии стоят на нём: всё, что правее или выше, — лучше моего обычного уровня, левее или ниже — хуже.')}
      </p>
      {sk && (
        <p>
          <b>{t('Главный перекос — {{name}}.', { name: name(D, sk.k) })}</b>{' '}
          {sk.d > 0
            ? t('Вместе с ним я выигрываю только {{a}}, а против него — {{b}}. Играть против него у меня получается, а в одной команде — нет.', {
                a: f(sk.sw, sk.sn),
                b: f(sk.ow, sk.on),
              })
            : t('Вместе мы выигрываем {{a}}, а против него я выигрываю только {{b}}. Отличный партнёр и неудобный соперник.', {
                a: f(sk.sw, sk.sn),
                b: f(sk.ow, sk.on),
              })}
        </p>
      )}
      {N.bestP.length > 0 && (
        <p>
          <b>{t('Лучшие партнёры')}</b> {t('(в одной команде заметно выше моих {{p}}%):', { p: AVp })} {list(N.bestP, (o) => ` — ${f(o.sw, o.sn)}`)}.
        </p>
      )}
      {N.worstP.length > 0 && (
        <p>
          <b>{t('С кем вместе не складывается:')}</b> {list(N.worstP, (o) => ` — ${f(o.sw, o.sn)}`)}.
        </p>
      )}
      {N.hardO.length > 0 && (
        <p>
          <b>{t('Кто меня обыгрывает')}</b>
          {t(', когда мы по разные стороны:')} {list(N.hardO, (o) => ` — ${t('я выигрываю {{a}}', { a: f(o.ow, o.on) })}`)}.
        </p>
      )}
      {N.easyO.length > 0 && (
        <p>
          <b>{t('Кого обыгрываю чаще обычного:')}</b> {list(N.easyO, (o) => ` — ${f(o.ow, o.on)}`)}.
        </p>
      )}
      {N.green.length > 0 && (
        <p>
          <b>{t('Хорошо при любом раскладе:')}</b> {list(N.green, (o) => ` ${t('(вместе {{a}}%, против {{b}}%)', { a: r(o.sw, o.sn), b: r(o.ow, o.on) })}`)}.
        </p>
      )}
      {N.neutral.length > 0 && (
        <p>
          <b>{t('Ровно, на моём обычном уровне:')}</b> {list(N.neutral, (o) => ` (${r(o.sw, o.sn)}% / ${r(o.ow, o.on)}%)`)}.
        </p>
      )}
      <p className="mut">
        {t('В выводы попадают только пары, где хотя бы 15 игр в одной команде или против (для перекоса — по 10). Где игр меньше, цифры ещё шумные.')}
      </p>
    </div>
  );
}
