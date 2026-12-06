// «Первая ночь»: кого мы убиваем первым, кто убивал меня, доны против меня (firstNight() в site/index.html).
import { useTranslation } from 'react-i18next';
import { Bar } from '../../components/bits';
import { ClipBars } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { useRoute } from '../../hooks/useRoute';
import { avg, pct } from '../../lib/format';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { firstNight } from '../../lib/stats/first-night';
import { useData } from '../../stores/data';
import { setS, useS } from '../../stores/settings';
import type { ViewProps } from '../registry';

const MODES: [string, string][] = [
  ['don', 'Я дон'],
  ['blk', 'Я мафия или дон'],
];

export default function FirstNightView(_: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const { me } = useRoute();
  const src = useS('src');
  const per = useS('per');
  const fn = useS('fn');
  if (!ctx || me == null) return null;
  const D = ctx.D;
  const { M } = selectGames(D, makeKey(ctx), { src, per }, me);
  const o = firstNight(M, fn);
  const nm = (k: Parameters<typeof name>[1]) => name(D, k);

  return (
    <div className="grid">
      <Panel title={fn === 'don' ? 'Кого мы убиваем первым, когда я дон' : 'Кого мы убиваем первым, когда я в мафии'}>
        <div className="row">
          <div className="seg" id="fnm">
            {MODES.map(([v, l]) => (
              <button key={v} type="button" data-v={v} className={fn === v ? 'on' : ''} onClick={() => setS({ fn: v })}>
                {t(l)}
              </button>
            ))}
          </div>
        </div>
        <p className="mut">
          {t('{{count}} игр', { count: o.mine.length })} · {t('шериф убит первым')} {t('{{count}} раз', { count: o.sher })} (
          {pct(o.sher, o.mine.length - o.none)}) · {t('без отстрела')} {o.none}
        </p>
        <ClipBars>
          {o.vs.length ? (
            o.vs.slice(0, 20).map(([k, n]) => <Bar key={String(k)} name={nm(k)} v={n} max={o.vs[0]![1]} txt={n} />)
          ) : (
            <div className="empty">{t('Нет таких игр')}</div>
          )}
        </ClipBars>
      </Panel>
      <Panel title="Кто был доном, когда меня убили первым">
        <p className="mut">
          {t('Убит первым')} {t('{{count}} раз', { count: o.killed.length })} {t('из')} {o.red.length} {t('игр за город')} ({pct(o.killed.length, o.red.length)}
          )
          {o.bms.length > 0 && (
            <>
              {' '}
              · {t('лучший ход: в среднем')} {avg(o.bms.map((g) => g.bm!)).toFixed(1)} {t('из 3')}
            </>
          )}
        </p>
        <ClipBars>
          {o.dks.length ? (
            o.dks.slice(0, 20).map(([k, n]) => <Bar key={String(k)} name={nm(k)} v={n} max={o.dks[0]![1]} txt={n} cls="k" />)
          ) : (
            <div className="empty">{t('Ни разу')}</div>
          )}
        </ClipBars>
      </Panel>
      <Panel title="Доны против меня: как часто начинали с меня" className="full">
        <ClipBars>
          {o.dvr.length ? (
            o.dvr.slice(0, 30).map(([k, x]) => <Bar key={String(k)} name={nm(k)} v={x.k} max={x.n} txt={`${x.k} ${t('из')} ${x.n}`} cls="k" />)
          ) : (
            <div className="empty">{t('Мало данных')}</div>
          )}
        </ClipBars>
        <p className="note">
          {t('Только игры, где я был красным, и доны, с которыми таких игр не меньше двух. Полоса — доля игр, где дон начал отстрел с меня.')}
        </p>
      </Panel>
    </div>
  );
}
