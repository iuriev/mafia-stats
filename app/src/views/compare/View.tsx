// «Сравнение»: два игрока бок о бок. Адрес #compare.<B>-<игрок сайта> (слева игрок сайта) или
// #compare.<A>.<B>-<игрок сайта> — пара не меняет игрока сайта для других вкладок. Перенос compare()/cmpList() и
// «⇄» из site/index.html; карточки игроков — кнопки выпадающих списков (PlayerSelect, как выбор игрока сайта). Все игры без фильтра периода, с фильтром источников.
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { PlayerSelect } from '../../components/PlayerSelect';
import { navigate, useRoute } from '../../hooks/useRoute';
import { avg, RN } from '../../lib/format';
import { cmpPlayers, code, initial, name } from '../../lib/players';
import { buildHash, cmpArg } from '../../lib/route';
import { CMP_ROLE, cmpMates, cmpMean, cmpPair, cmpPick, cmpSig, cmpStat, type CmpStat, type Pick2 } from '../../lib/stats/compare';
import type { NickCtx, PlayerKey, Role } from '../../lib/types';
import { useData } from '../../stores/data';
import { useS } from '../../stores/settings';
import type { ViewProps } from '../registry';
import css from './Compare.module.css';

const pc = (w: number, n: number) => (n ? Math.round((w * 100) / n) + '%' : '—');
const fx = (x: number) => x.toFixed(2).replace('.', ',');
const sgn = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x > 0 ? 1 : -1);
const sm = (x: ReactNode) => (
  <>
    {' '}
    <small>{x}</small>
  </>
);
/** sg — заметная разница (1 — лучше первого, −1 — второго); d — просто кто больше; d = null — строка без оценки. */
const tone = (sg: number, d: number | null, me: 1 | -1) => (d == null ? undefined : sg ? (sg === me ? 'win' : 'lose') : d ? (d === me ? 'up' : 'dn') : 'eq');
/** Класс значения: сторона, оценка (tone), серым при малой выборке. */
const valCls = (side: string, tn: string | undefined, lo: boolean) => css[side] + (tn ? ' ' + css[tn] : '') + (lo ? ' ' + css.lo : '');

interface RowOpt {
  sg?: number;
  la?: boolean;
  lb?: boolean;
  d?: number | null;
  /** Числа для полоски «кто сколько»; null — без полоски. */
  ra?: number | null;
  rb?: number | null;
}
function Row({ lab, va, vb, o = {} }: { lab: ReactNode; va: ReactNode; vb: ReactNode; o?: RowOpt }) {
  const { sg = 0, la = false, lb = false, d = null, ra = null, rb = null } = o;
  const ta = tone(sg, d, 1),
    tb = tone(sg, d, -1);
  const A1 = (
    <span className={valCls('ca', ta, la)} data-side="a" data-tone={ta}>
      {va}
    </span>
  );
  const B1 = (
    <span className={valCls('cb', tb, lb)} data-side="b" data-tone={tb}>
      {vb}
    </span>
  );
  if (ra != null && rb != null && (ra > 0 || rb > 0)) {
    const t = ra + rb;
    return (
      <div className={css.cr + ' v2'}>
        {A1}
        <span className={css.cl}>
          {lab}
          <span className={css.sb}>
            <i className={css.pa} data-bar="a" style={{ width: ((ra / t) * 100).toFixed(1) + '%' }}></i>
            <i className={css.pb}></i>
          </span>
        </span>
        {B1}
      </div>
    );
  }
  return (
    <div className={css.cr}>
      {A1}
      <span className={css.cl}>{lab}</span>
      {B1}
    </div>
  );
}

/** Строка долей: xa из na против xb из nb; low — меньше лучше; min — меньше стольких игр серым. */
function PRow({ lab, xa, na, xb, nb, low = false, min = 10 }: { lab: ReactNode; xa: number; na: number; xb: number; nb: number; low?: boolean; min?: number }) {
  const s = cmpSig(xa, na, xb, nb);
  const d = na && nb ? sgn(Math.round((xa * 100) / na) - Math.round((xb * 100) / nb)) : 0;
  return (
    <Row
      lab={lab}
      va={
        <>
          {pc(xa, na)}
          {sm(na)}
        </>
      }
      vb={
        <>
          {pc(xb, nb)}
          {sm(nb)}
        </>
      }
      o={{ sg: low ? -s : s, la: na < min, lb: nb < min, d: low ? -d : d, ra: na ? xa / na : null, rb: nb ? xb / nb : null }}
    />
  );
}

/** Строка средних; cn — показывать число игр. */
function MRow({ lab, x, y, cn = false }: { lab: ReactNode; x: number[]; y: number[]; cn?: boolean }) {
  const ma = x.length ? avg(x) : null,
    mb = y.length ? avg(y) : null;
  return (
    <Row
      lab={lab}
      va={
        ma == null ? (
          '—'
        ) : (
          <>
            {fx(ma)}
            {cn && sm(x.length)}
          </>
        )
      }
      vb={
        mb == null ? (
          '—'
        ) : (
          <>
            {fx(mb)}
            {cn && sm(y.length)}
          </>
        )
      }
      o={{ sg: cmpMean(x, y), d: ma != null && mb != null ? sgn(+ma.toFixed(2) - +mb.toFixed(2)) : 0, ra: ma, rb: mb }}
    />
  );
}

function One({ lab, v }: { lab: ReactNode; v: ReactNode }) {
  return (
    <div className={css.cr + ' ' + css.one}>
      <span className={css.cl}>{lab}</span>
      <span className={css.cv}>{v}</span>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className={css.ck}>
      <h3>{t(title)}</h3>
      {children}
    </section>
  );
}

/** Выпадающий список для одной стороны: value — игрок на ней, skip — игрок на другой стороне (его нет в списке);
 *  mates — без запроса первыми частые соседи skip (экран выбора второго игрока); children — своя кнопка (карточка). */
function Side({
  ctx,
  value,
  skip,
  label,
  mates = false,
  className,
  btnClassName,
  btnData,
  children,
  onPick,
}: {
  ctx: NickCtx;
  value: PlayerKey | null;
  skip: PlayerKey;
  label: string;
  mates?: boolean;
  className?: string;
  btnClassName?: string;
  btnData?: Record<`data-${string}`, string>;
  children?: ReactNode;
  onPick: (k: PlayerKey) => void;
}) {
  const { t } = useTranslation();
  const src = useS('src');
  const first = useMemo(() => (mates ? cmpMates(ctx, skip, 8, src).map(([k]) => k) : undefined), [ctx, skip, mates, src]);
  return (
    <PlayerSelect
      className={css.sel + (className ? ' ' + className : '')}
      btnClassName={btnClassName}
      btnData={btnData}
      value={value}
      exclude={skip}
      first={first}
      firstFoot={t('игроков · сначала частые соседи')}
      label={label}
      placeholder={t('Выбрать игрока')}
      onChange={onPick}
    >
      {children}
    </PlayerSelect>
  );
}

/** Карточка игрока одной стороны — кнопка выпадающего списка (цвет аватара: pa синий, pb золотой). */
function Who({
  ctx,
  k,
  skip,
  o,
  cls,
  label,
  onPick,
}: {
  ctx: NickCtx;
  k: PlayerKey;
  skip: PlayerKey;
  o: CmpStat;
  cls: 'pa' | 'pb';
  label: string;
  onPick: (k: PlayerKey) => void;
}) {
  const { t } = useTranslation();
  return (
    <Side
      ctx={ctx}
      value={k}
      skip={skip}
      label={label}
      className={css.side + ' ' + css['s' + cls]}
      btnClassName={css.cp + ' ' + css[cls]}
      btnData={{ 'data-who': cls }}
      onPick={onPick}
    >
      <span className="ava">{initial(ctx.D, k)}</span>
      <span className={css.cpt}>
        <b data-notr>{name(ctx.D, k)}</b>
        <small>
          {t('{{count}} игр', { count: o.n })} · {pc(o.w, o.n)} {t('побед')}
        </small>
      </span>
    </Side>
  );
}

/** Перейти к паре A — B (игрок сайта в адресе не меняется). */
const go = (ctx: NickCtx, A: PlayerKey, B: PlayerKey, meCode: string) => navigate(buildHash('compare', cmpArg(code(ctx.D, A), code(ctx.D, B), meCode), meCode));

function Cards({ ctx, A, B, meCode }: { ctx: NickCtx; A: PlayerKey; B: PlayerKey; meCode: string }) {
  const { t } = useTranslation();
  const src = useS('src');
  const { a, b, pa, pb, P } = useMemo(() => {
    const a = cmpStat(ctx, A, src),
      b = cmpStat(ctx, B, src);
    return { a, b, pa: cmpPick(a), pb: cmpPick(b), P: cmpPair(ctx, A, B, src) };
  }, [ctx, A, B, src]);
  const rl = (x: Pick2 | null | undefined) =>
    x ? (
      <>
        {t(CMP_ROLE[x[0] as Role])}
        {sm(Math.round(x[1] * 100) + t('% побед'))}
      </>
    ) : (
      '—'
    );
  const sl = (x: Pick2 | null | undefined, tail = '% побед') =>
    x ? (
      <>
        {x[0]}
        {sm(Math.round(x[1] * 100) + t(tail))}
      </>
    ) : (
      '—'
    );
  const opp = P.opp.aw + P.opp.bw;
  const wins = (lab: string) => t(lab) + t(': победы');
  const swap = () => go(ctx, B, A, meCode);
  return (
    <div className={css.cmp}>
      <div className={css.cmptop}>
        <Who ctx={ctx} k={A} skip={B} o={a} cls="pa" label={t('Игрок слева')} onPick={(k) => go(ctx, k, B, meCode)} />
        <button type="button" className="btn ghost sm" id="cswap" title={t('Поменять местами')} aria-label={t('Поменять местами')} onClick={swap}>
          ⇄
        </button>
        <Who ctx={ctx} k={B} skip={A} o={b} cls="pb" label={t('Игрок справа')} onPick={(k) => go(ctx, A, k, meCode)} />
      </div>
      <div className={css.cmpg}>
        <div className={css.cmpc}>
          <Card title="Общее">
            <Row lab={t('Игр')} va={a.n} vb={b.n} />
            <PRow lab={t('Процент побед')} xa={a.w} na={a.n} xb={b.w} nb={b.n} />
            <MRow lab={t('Баллы за игру (только imafia)')} x={a.pts} y={b.pts} cn />
            <MRow lab={t('Доп. баллы за игру')} x={a.ex} y={b.ex} />
          </Card>
          <Card title="Карты">
            {([1, 2, 3, 4] as Role[]).map((r) => (
              <PRow key={r} lab={wins(RN[r])} xa={a.role[r].w} na={a.role[r].n} xb={b.role[r].w} nb={b.role[r].n} />
            ))}
            <Row lab={t('Лучшая карта')} va={rl(pa.bestR)} vb={rl(pb.bestR)} />
            <Row lab={t('Худшая карта')} va={rl(pa.worstR)} vb={rl(pb.worstR)} />
          </Card>
        </div>
        <div className={css.cmpc}>
          <Card title="Форма">
            <PRow lab={t('Победы за последние 20 игр')} xa={a.last20.w} na={a.last20.n} xb={b.last20.w} nb={b.last20.n} />
          </Card>
          <Card title="Слоты">
            <Row lab={t('Лучший слот')} va={sl(pa.bestS)} vb={sl(pb.bestS)} />
            <Row lab={t('Худший слот')} va={sl(pa.worstS)} vb={sl(pb.worstS)} />
            <Row lab={t('Чаще всего убивают первым')} va={sl(pa.fkS, '% игр за город')} vb={sl(pb.fkS, '% игр за город')} />
            <PRow lab={t('Убит первым: доля игр за город')} xa={a.fk} na={a.rn} xb={b.fk} nb={b.rn} low />
          </Card>
          <Card title="Друг против друга">
            {!P.n ? (
              <One lab={t('За одним столом не играли')} v="" />
            ) : (
              <>
                <One lab={t('Игр за одним столом')} v={P.n} />
                <One
                  lab={wins('В одной команде')}
                  v={
                    P.same.n ? (
                      <>
                        {pc(P.same.w, P.same.n)}
                        {sm(`${P.same.w} ${t('из')} ${P.same.n}`)}
                      </>
                    ) : (
                      '—'
                    )
                  }
                />
                <Row
                  lab={wins('Друг против друга')}
                  va={P.opp.aw}
                  vb={P.opp.bw}
                  o={{
                    sg: opp >= 10 && Math.abs(P.opp.aw - P.opp.bw) / Math.sqrt(opp) >= 2 ? sgn(P.opp.aw - P.opp.bw) : 0,
                    d: sgn(P.opp.aw - P.opp.bw),
                    ra: P.opp.aw,
                    rb: P.opp.bw,
                  }}
                />
                <Row lab={t('Доном начинал отстрел с соперника')} va={P.donA} vb={P.donB} />
              </>
            )}
          </Card>
        </div>
      </div>
      <p className="note">
        {t(
          'Все игры imafia и fiim, фильтры бокового меню здесь не действуют. Маленькое число — сколько игр в расчёте. Яркий зелёный — заметно лучше, яркий красный — заметно хуже; бледные цвета — разница есть, но может быть случайной; серый — поровну. Тонкие серые цифры — меньше 10 игр, они ещё шумные. Лучший и худший — только карты с 10+ играми и слоты с 8+.',
        )}
      </p>
    </div>
  );
}

export default function CompareView({ arg }: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const { me, meCode } = useRoute();
  if (!ctx || me == null) return null;
  const { A, B } = cmpPlayers(ctx, arg, me);
  if (B != null) return <Cards ctx={ctx} A={A} B={B} meCode={meCode} />;
  const nm = name(ctx.D, A);
  return (
    <Panel
      toc={false}
      head={
        <>
          {t('Сравнить')} {nm} {t('с игроком')}
        </>
      }
    >
      <p className="mut">
        {t('Выбери второго игрока: в начале списка — те, с кем чаще всего играет')} <span data-notr>{nm}</span>.
      </p>
      <div className={css.cmpqs + ' ' + css.pick}>
        <Side ctx={ctx} value={null} skip={A} label={t('Второй игрок')} mates onPick={(k) => go(ctx, A, k, meCode)} />
      </div>
    </Panel>
  );
}
