// «Подготовка к игре» (только владельцу): список сегодняшних игроков → прогноз мест, состав за столом,
// факты, советы. Перенос forecast() из site/private.js и обработчиков fgo/fclr/fall/fgn/data-fpb/#fq.
// Прогноз пересчитывается не на каждую букву: текст «принимается» кнопкой «Составить прогноз»
// (а также при выборе игрока в строке, смене числа игр, «Очистить») — как render() в старом коде.
// Сама симуляция (fcSim) — в Web Worker'е (sim.ts): пока считается новый прогноз, виден прежний и «Считаю…».
import { useEffect, useMemo, useState } from 'react';
import { Busy } from '../../components/Busy';
import { scrollToSection } from '../../components/Panel';
import { useCalc } from '../../lib/calc/useCalc';
import { useRoute } from '../../hooks/useRoute';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { useData } from '../../stores/data';
import { setS, useS, useSettings } from '../../stores/settings';
import type { ViewProps } from '../../views/registry';
import { fcFacts, fcJubilees, fcLines, fcLineup, fcResolve, fcTips, localToday } from '../lib/forecast';
import { FcFacts } from './Facts';
import { FcInput } from './Input';
import { FcLineup } from './Lineup';
import { FcResult, type ResRow } from './Result';
import { simCalc } from './sim';
import type { SimQuery } from './simCompute';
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
  // Запрос к воркеру: состав, игр за вечер и выборка (фильтры, игрок); правки ников — через ctx.
  const q: SimQuery | null =
    rs && me != null && rs.keys.length + rs.newbies.length >= 2 ? { src, per, me, keys: rs.keys, newbies: rs.newbies.map((r) => r.q), fgn } : null;
  const calc = useCalc(simCalc, ctx, q, q ? JSON.stringify(q) : '');
  const res = calc.r;
  const rq = calc.q;
  const sim = useMemo(() => {
    if (!res || !rq || !ctx) return null;
    const n = rq.keys.length;
    return res.map((x, i): ResRow => ({ ...x, label: i < n ? name(ctx.D, rq.keys[i]!) : rq.newbies[i - n]!, isNew: i >= n })).sort((a, b) => b.mean - a.mean);
  }, [res, rq, ctx]);
  // «Составить прогноз» прокручивает к результату, когда он посчитан (при первом расчёте блока ещё нет).
  const [scrollReq, setScrollReq] = useState(0);
  const [scrolled, setScrolled] = useState(0);
  const none = q == null;
  useEffect(() => {
    if (scrollReq === scrolled) return;
    // считать нечего (меньше двух игроков) — запрос прокрутки снимается, чтобы страница не прыгнула позже
    if (none) return void setScrolled(scrollReq);
    if (calc.busy || !sim) return;
    const id = setTimeout(() => {
      setScrolled(scrollReq);
      scrollToSection('fcres');
    }, 60);
    return () => clearTimeout(id);
  }, [scrollReq, scrolled, calc.busy, sim, none]);
  const keys = rs?.keys;
  const fx = useMemo(() => (A && keys ? fcFacts(A, keys) : null), [A, keys]);
  const lu = useMemo(() => (A && keys ? fcLineup(A, keys) : null), [A, keys]);
  // Юбилеи — по всем играм клуба (оба источника, без дублей), независимо от фильтров «Источник/Период».
  const all = ctx && me != null ? selectGames(ctx.D, makeKey(ctx), { src: 'all', per: 'all' }, me).A : undefined;
  const P = rs ? rs.keys.length + rs.newbies.length : 0;
  const jb = useMemo(() => (all && keys ? fcJubilees(all, keys, { G: fgn, P, today: localToday() }) : []), [all, keys, fgn, P]);
  const selM = sel?.M;
  const tp = useMemo(() => (A && selM && keys && me != null ? fcTips(A, selM, keys, me) : null), [A, selM, keys, me]);

  if (!ctx || !sel || !rs || me == null) return null;
  const go = () => {
    take();
    setScrollReq((n) => n + 1);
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
      <Busy on={calc.busy} />
      <FcInput ctx={ctx} rows={rs.rows} known={rs.keys.length} onGo={go} onClear={clear} onPick={pick} onTake={take} />
      {sim && (
        <>
          <FcResult res={sim} me={ctx.D.ME} fgn={rq?.fgn ?? fgn} />
          {lu && <FcLineup D={ctx.D} lu={lu} />}
          {(fx || jb.length > 0) && <FcFacts D={ctx.D} fx={fx} jb={jb} />}
          {tp && <FcTips D={ctx.D} tp={tp} me={me} inList={rs.keys.includes(me)} />}
        </>
      )}
    </div>
  );
}
