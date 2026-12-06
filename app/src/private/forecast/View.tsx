// «Подготовка к игре» (только владельцу): список сегодняшних игроков → прогноз мест, состав за столом,
// факты, советы. Перенос forecast() из site/private.js и обработчиков fgo/fclr/fall/fgn/data-fpb/#fq.
// Прогноз пересчитывается не на каждую букву: текст «принимается» кнопкой «Составить прогноз»
// (а также при выборе игрока в строке, смене числа игр, «Очистить») — как render() в старом коде.
import { useMemo, useState } from 'react';
import { scrollToSection } from '../../components/Panel';
import { useRoute } from '../../hooks/useRoute';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { PlayerKey } from '../../lib/types';
import { useData } from '../../stores/data';
import { setS, useS, useSettings } from '../../stores/settings';
import type { ViewProps } from '../../views/registry';
import { fcFacts, fcLines, fcLineup, fcResolve, fcSim, fcStats, fcTips } from '../lib/forecast';
import { FcFacts } from './Facts';
import { FcInput } from './Input';
import { FcLineup } from './Lineup';
import { FcResult, type ResRow } from './Result';
import { FcTips } from './Tips';

export default function ForecastView(_: ViewProps) {
  const ctx = useData((s) => s.ctx);
  const { me } = useRoute();
  const src = useS('src');
  const per = useS('per');
  const fgn = useS('fgn');
  const fpick = useS('fpick');
  const [text, setText] = useState(() => useSettings.getState().S.fq);
  const take = () => setText(useSettings.getState().S.fq);

  const sel = ctx && me != null ? selectGames(ctx.D, makeKey(ctx), { src, per }, me) : null;
  const lines = useMemo(() => fcLines(text), [text]);
  const rs = useMemo(() => (ctx ? fcResolve(ctx, lines, fpick) : null), [ctx, lines, fpick]);
  const A = sel?.A;
  const st = useMemo(() => (A ? fcStats(A) : null), [A]);
  const keyStr = rs ? JSON.stringify([rs.keys, rs.newbies.map((r) => r.q)]) : '';
  const sim = useMemo(() => {
    if (!rs || !st || !ctx) return null;
    const { keys, newbies } = rs;
    if (keys.length + newbies.length < 2) return null;
    const all: (PlayerKey | null)[] = [...keys, ...newbies.map(() => null)];
    return fcSim(st, all, fgn)
      .map((x, i): ResRow => ({ ...x, label: i < keys.length ? name(ctx.D, keys[i]!) : newbies[i - keys.length]!.q, isNew: i >= keys.length }))
      .sort((a, b) => b.mean - a.mean);
    // keyStr описывает состав (rs меняется вместе с ним)
  }, [keyStr, st, fgn, ctx]);
  const keys = rs?.keys;
  const fx = useMemo(() => (A && keys ? fcFacts(A, keys) : null), [A, keys]);
  const lu = useMemo(() => (A && keys ? fcLineup(A, keys) : null), [A, keys]);
  const tp = useMemo(() => (A && sel && keys && me != null ? fcTips(A, sel.M, keys, me) : null), [A, sel?.M, keys, me]);

  if (!ctx || !sel || !rs || me == null) return null;
  const go = () => {
    take();
    setTimeout(() => scrollToSection('fcres'), 60);
  };
  const clear = () => {
    setS({ fq: '', fpick: {} });
    setText('');
  };
  const pick = (q: string, v: string) => {
    setS({ fpick: { ...useSettings.getState().S.fpick, [q]: v } });
    take();
  };

  return (
    <div className="grid">
      <FcInput ctx={ctx} rows={rs.rows} known={rs.keys.length} onGo={go} onClear={clear} onPick={pick} onTake={take} />
      {sim && (
        <>
          <FcResult res={sim} me={ctx.D.ME} fgn={fgn} />
          {lu && <FcLineup D={ctx.D} lu={lu} />}
          {fx && <FcFacts D={ctx.D} fx={fx} />}
          {tp && <FcTips D={ctx.D} tp={tp} me={me} inList={rs.keys.includes(me)} />}
        </>
      )}
    </div>
  );
}
