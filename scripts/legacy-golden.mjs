#!/usr/bin/env node
/*
 * Эталоны старых расчётов для тестов нового интерфейса (React/TS).
 *
 *   node scripts/legacy-golden.mjs                      — посчитать эталоны на готовой фикстуре
 *   node scripts/legacy-golden.mjs --fixture [--tmp D]  — сначала пересобрать фикстуру из data/*.json
 *   node scripts/legacy-golden.mjs --out D              — записать эталоны в D (сверить с app/src/test/golden)
 *
 * Фикстура app/src/test/fixtures/data.json — зафиксированная выборка из полного data.json
 * (scripts/build-data.mjs → временный файл в --tmp или os.tmpdir(), не в dist). По умолчанию она
 * не пересобирается: data/imafia.json меняется каждый день, а эталоны должны быть стабильными.
 *
 * Правило выборки (функция sample):
 *   - все игры imafia с датой от FROM_I до CUT включительно (≈ 4 месяца, с 14.08.2026 — все);
 *   - игры fiim, упорядоченные по (дата, id): каждая FIIM_EVERY-я (индекс % FIIM_EVERY === 0);
 *   - дополнительно: все игры-ничьи; все дубли fiim (g[7]), чья пара imafia попала в выборку
 *     (дубль без пары в выборку не берётся, так что ссылки g[7] всегда валидны);
 *     по одной игре на каждый ник из OV и на ники каждого способа связи FM (exact/nick/likely…),
 *     если их ещё нет, — чтобы были ручные связи и все фильтры вкладки «Ники»;
 *   - FN — только встречающиеся ники в исходном относительном порядке; места -(i+1) перенумерованы;
 *     FM/FS/OV — только для этих ников; PL — uid из мест, цели FM/OV этих ников и ME.
 *
 * Эталоны считает СТАРЫЙ код — site/index.html и site/private.js последнего коммита со старым интерфейсом
 * (LEGACY_REV, 7c6ca1e); файлы удалены из рабочей копии и читаются через `git show 7c6ca1e:…`. Из <script>{…}</script>
 * в index.html и из private.js
 * берутся объявления верхнего уровня (по списку имён), склеиваются в одну функцию-замыкание
 * и исполняются в node:vm. Расчёты, которые в старом коде живут внутри функций-рендеров, получены
 * «обрезкой»: исходник функции обрезается перед строкой-маркером и дописывается `return {…локальные…}`
 * (см. CUTS). Лишь несколько выражений, которые в старом коде записаны прямо внутри HTML-шаблона,
 * скопированы дословно (помечены комментарием «дословно из …»).
 *
 * Часовой пояс зафиксирован Europe/Kyiv: data() считает начало периода d90/d365 через
 * new Date(last).setDate(…).toISOString(), и результат зависит от пояса (переход на летнее время).
 * Тесты на эталонах должны выставлять тот же TZ. LEGACY_TZ=<пояс> — только для проверки этой
 * зависимости (меняет эталоны; в meta.TZ пишется фактический пояс).
 */
process.env.TZ = process.env.LEGACY_TZ || 'Europe/Kyiv';

import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(root, 'app/src/test/fixtures/data.json');
const args = process.argv.slice(2);
const argVal = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const OUT = resolve(argVal('--out') || join(root, 'app/src/test/golden'));
/* последний коммит, где жил старый интерфейс (site/index.html + site/private.js) */
const LEGACY_REV = '7c6ca1ebf9dc7e81232829e07cb3cc4fdebf50d2';
const legacyFile = f => execFileSync('git', ['show', `${LEGACY_REV}:${f}`], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });

/* ---------------- фикстура ---------------- */
const FROM_I = '2026-08-01', CUT = '2026-12-05', FIIM_EVERY = 2;

function sample(D) {
  const G = D.G, byId = new Map(G.map(g => [g[0], g]));
  const keep = new Set();
  G.filter(g => g[1] === 'i' && g[4] >= FROM_I && g[4] <= CUT).forEach(g => keep.add(g[0]));
  const F = G.filter(g => g[1] === 'f').sort((a, b) => a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const okDup = g => !g[7] || keep.has(g[7]);
  F.forEach((g, i) => { if (i % FIIM_EVERY === 0 && okDup(g)) keep.add(g[0]); });
  F.forEach(g => { if (g[5] === 0 && okDup(g)) keep.add(g[0]); if (g[7] && keep.has(g[7])) keep.add(g[0]); });
  const nicksIn = () => { const s = new Set(); G.forEach(g => { if (keep.has(g[0])) g[6].forEach(x => { if (x[0] < 0) s.add(D.FN[-x[0] - 1]); }); }); return s; };
  const force = nick => { if (nicksIn().has(nick)) return; const g = F.find(g => !g[7] && g[6].some(x => x[0] < 0 && D.FN[-x[0] - 1] === nick)); if (g) keep.add(g[0]); };
  Object.keys(D.OV || {}).forEach(force);
  const methods = [...new Set(Object.values(D.FM).map(v => v[1]))].sort();
  methods.forEach(m => { const have = [...nicksIn()].filter(n => D.FM[n] && D.FM[n][1] === m).length; if (have < 2) Object.keys(D.FM).filter(n => D.FM[n][1] === m).slice(0, 2 - have).forEach(force); });
  const games = G.filter(g => keep.has(g[0]));
  const used = nicksIn();
  const FN = D.FN.filter(n => used.has(n));
  const idx = new Map(FN.map((n, i) => [n, i]));
  const G2 = games.map(g => [g[0], g[1], g[2], g[3], g[4], g[5], g[6].map(s => [s[0] < 0 ? -(idx.get(D.FN[-s[0] - 1]) + 1) : s[0], ...s.slice(1)]), g[7] && keep.has(g[7]) ? g[7] : 0]);
  const pick = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => ks.has(k)));
  const FM = pick(D.FM, used), FS = pick(D.FS, used), OV = pick(D.OV || {}, used);
  const uids = new Set([D.ME]);
  G2.forEach(g => g[6].forEach(s => { if (s[0] > 0) uids.add(s[0]); }));
  Object.values(FM).forEach(v => { if (v[0] != null) uids.add(v[0]); });
  Object.values(OV).forEach(v => { if (v != null) uids.add(v); });
  const PL = Object.fromEntries(Object.entries(D.PL).filter(([k]) => uids.has(+k)));
  // проверки целостности
  G2.forEach(g => { g[6].forEach(s => { if (s[0] < 0 && FN[-s[0] - 1] == null) throw new Error('битый индекс FN в ' + g[0]); }); if (g[7] && !G2.some(x => x[0] === g[7])) throw new Error('битый дубль ' + g[0]); });
  return { PL, FN, FM, FS, G: G2, ME: D.ME, OV, updated: D.updated };
}

if (args.includes('--fixture') || !existsSync(FIX)) {
  const tmp = argVal('--tmp') || mkdtempSync(join(tmpdir(), 'legacy-golden-'));
  mkdirSync(tmp, { recursive: true });
  const full = join(tmp, 'data-full.json');
  const { buildData } = await import('./build-data.mjs');
  await buildData({ out: full });
  const fx = sample(JSON.parse(readFileSync(full, 'utf8')));
  mkdirSync(dirname(FIX), { recursive: true });
  writeFileSync(FIX, JSON.stringify(fx));
  console.log(`фикстура пересобрана из ${full}`);
}
const D = JSON.parse(readFileSync(FIX, 'utf8'));

/* ---------------- старый код ---------------- */
const html = legacyFile('site/index.html');
const priv = legacyFile('site/private.js');
const sm = html.match(/<script>\n\{\n([\s\S]*?)\n\}\n<\/script>/);
if (!sm) throw new Error('не найден блок <script>{…}</script> в site/index.html');

/* Объявление верхнего уровня: строка с начала `function X(` / `const X=` / `let X=`; продолжается
   строками с отступом, `}` или пустыми; любая другая строка с начала (try{…}, вызов, комментарий) — конец. */
function chunks(code) {
  const out = new Map(); let cur = null;
  for (const l of code.split('\n')) {
    const m = l.match(/^(?:async )?(?:function\s+([\w$]+)\s*\(|(?:const|let)\s+([\w$]+)\s*=)/);
    if (m) { cur = { name: m[1] || m[2], src: [l] }; out.set(cur.name, cur); continue; }
    if (cur && (l === '' || /^[\s}]/.test(l))) { cur.src.push(l); continue; }
    cur = null;
  }
  for (const c of out.values()) c.src = c.src.join('\n');
  return out;
}
const CI = chunks(sm[1]), CP = chunks(priv);
const NEED_I = ['esc', 'RN', 'TITLES', 'pct', 'fd', 'team', 'avg', 'S', 'save', 'mapNick', 'method', 'KEY', 'name', 'nm', 'isF',
  'data', 'ROST', 'roster', 'code', 'fromCode', 'bar', 'badge', 'gtitle', 'overview', 'firstNight', 'rivals', 'club', 'seats',
  'seatRank', 'games', 'card', 'VZ', 'hue', 'svgEsc', 'wedge', 'drawTable', 'rolling', 'drawCal', 'profile', 'CMPC', 'cmpAll',
  'cmpStat', 'cmpPair', 'cmpSig', 'cmpMean', 'CMP_ROLE', 'cmpPick', 'cmpMates', 'partners', 'tip', 'netSummary', 'PRIV', 'HARG',
  'TRL', 'normNick', 'lev', 'FCI', 'fcIndex', 'fcClean', 'fcMatch', 'whoHits'];
const NEED_P = ['NSK', 'nsortFn', 'nth', 'nicks', 'fcLines', 'lgt', 'FCS', 'fcStats', 'fcModel', 'rng32', 'fcSim', 'TL', 'plRu',
  'RAZ', 'GAM', 'fcFacts', 'fcLineup', 'fcTips', 'VD', 'vdKind', 'vdStage', 'vdFin', 'fmtT'];
const take = (C, names, where) => names.map(n => { const c = C.get(n); if (!c) throw new Error(`нет объявления ${n} в ${where}`); return c.src; });

/* Обрезка рендер-функций: [функция, маркер (строго 1 раз), что вернуть]. */
const CUTS = [
  ['overview', 'const eve=', '{M,w,red,blk,yr,byD,days}'],
  ['firstNight', 'return `<div class="grid">', '{mine,vs,sher,none,killed,red,dks,dvr,bms}'],
  ['rivals', 'const gw=', '{L,P}'],
  ['club', 'const rc=', '{A,P,L,redW,shFK,kills,seatFK}'],
  ['seats', 'const mx=', '{r}'],
  ['seatRank', 'const S2=', '{AV,R}'],
  ['games', 'const ro=', '{L,all}'],
  ['drawTable', 'const mx=', '{rows}'],
  ['drawCal', 'const draw=', '{byD,years}'],
  ['netSummary', 'const items=[]', '{AV,L,skew,bestP,worstP,hardO,easyO,green,neutral}'],
  ['nicks', 'const linked', '{rows,L}'],
  ['fcFacts', 'const tops', '{F,out}'],
  ['fcLineup', 'const tr=', '{ks,L,NL,lv,GG,red,cr,rows}'],
  ['fcTips', 'const P100', '{rows,clubB,clubR,clubS,myRA,myBA}'],
];
const all = new Map([...CI, ...CP]);
const cuts = CUTS.map(([fn, mark, ret]) => {
  const src = all.get(fn).src; const i = src.indexOf(mark);
  if (i < 0 || src.indexOf(mark, i + 1) >= 0) throw new Error(`маркер «${mark}» в ${fn}: должен встречаться ровно один раз`);
  return src.slice(0, i).replace(new RegExp(`^function ${fn}\\(`), `function __${fn}(`) + `\nreturn ${ret};\n}`;
});

const parts = [...take(CI, NEED_I, 'index.html'), ...take(CP, NEED_P, 'private.js'), ...cuts];
parts.forEach((p, i) => { try { new vm.Script('(function(){' + p + '\n})'); } catch (e) { throw new Error('не разбирается кусок #' + i + ': ' + p.slice(0, 80) + '\n' + e.message); } });

const el = () => ({ clientWidth: 800, clientHeight: 600, innerHTML: '', textContent: '', style: {}, classList: { toggle() {}, add() {} }, addEventListener() {} });
const ctx = vm.createContext({
  __D: D,
  document: { getElementById: el, querySelector: () => null, querySelectorAll: () => [] },
  location: { hash: '', origin: 'http://localhost', pathname: '/' },
  localStorage: { getItem: () => null, setItem() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
  console,
});
/* как boot(): D, ME=D.ME, OV={...D.OV}, OVV++ */
const prog = `(function(){
let D=__D,ME=D.ME,OV={...D.OV},OVV=1,cache={},LANG='ru',OWNER=true,OWNCHK=true;
${parts.join('\n')}
const __S0=JSON.stringify(S);
return {ev:s=>eval(s),reset:()=>{S=JSON.parse(__S0);ME=D.ME;OV={...D.OV};OVV=1;cache={}},set:(k,v)=>{switch(k){case 'ME':ME=v;break;case 'OV':OV=v;OVV++;cache={};break;default:S[k]=v}}};
})()`;
const L = vm.runInContext(prog, ctx, { filename: 'legacy.js' });
const ev = s => L.ev(s);

/* ---------------- сериализация ---------------- */
const tag = v => Object.prototype.toString.call(v);
const odd = { undef: 0, nan: 0, inf: 0 };
function plain(v) {
  if (v === undefined) { odd.undef++; return '$undefined'; }
  if (typeof v === 'number') { if (Number.isNaN(v)) { odd.nan++; return '$NaN'; } if (!Number.isFinite(v)) { odd.inf++; return v > 0 ? '$Infinity' : '$-Infinity'; } return v; }
  if (v === null || typeof v !== 'object') return v;
  const t = tag(v);
  if (t === '[object Map]') return [...v].map(([k, x]) => [plain(k), plain(x)]);
  if (t === '[object Set]') return [...v].map(plain);
  if (ArrayBuffer.isView(v)) return Array.from(v);
  if (Array.isArray(v)) return v.map(plain);
  const o = {}; for (const k of Object.keys(v)) o[k] = plain(v[k]); return o;
}
const files = {};
function put(file, input, output) { (files[file] ||= []).push({ input, output: plain(output) }); }

/* ---------------- сценарии ---------------- */
const ME0 = D.ME;
L.reset();
const R0 = ev('roster().list');
const P2 = R0.find(([k]) => typeof k === 'number' && k !== ME0)[0];
const P3 = R0.find(([k]) => typeof k === 'string')[0];
const PLAYERS = [ME0, P2, P3];
const SRCS = ['all', 'i', 'f'], PERS = ['all', '2026', 'd90'];
const FILTERS = SRCS.flatMap(src => PERS.map(per => ({ src, per })));
const withS = (o, f) => { L.reset(); for (const [k, v] of Object.entries(o)) L.set(k, v); return f(); };
const gameFull = g => ({ id: g.id, src: g.src, kind: g.kind, no: g.no, date: g.date, win: g.win, seats: g.seats, ...(g.mi != null ? { mi: g.mi, role: g.role, won: g.won, ex: g.ex, fk: g.fk, bm: g.bm } : {}) });
const sl = a => ({ first: a.slice(0, 5).map(gameFull), last: a.slice(-5).map(gameFull) });

// data, roster, code
for (const f of FILTERS) {
  withS({ ...f }, () => { const { A } = ev('data()'); put('data', { ...f, part: 'A' }, { n: A.length, ids: A.map(g => g.id), ...sl(A) }); });
  for (const me of PLAYERS) withS({ ...f, ME: me }, () => {
    const { M } = ev('data()');
    put('data', { ...f, me, part: 'M' }, { n: M.length, ids: M.map(g => g.id), mi: M.map(g => g.mi), role: M.map(g => g.role), won: M.map(g => g.won), ...sl(M) });
  });
}
L.reset();
put('roster', { ov: 'default' }, ev('roster().list'));
{ const R = ev('roster()'); put('roster', { ov: 'default', part: 'byLabel' }, R.byLabel); }
const codeKeys = [ME0, P2, P3, ...R0.filter(([k]) => typeof k === 'string').slice(1, 4).map(([k]) => k), 'f:нет такого', 999999];
put('roster', { fn: 'code' }, codeKeys.map(k => [k, ev(`code(${JSON.stringify(k)})`)]));
const codes = ['p' + ME0, 'p' + P2, 'p999999', 'p0', 'f0', 'f1', 'f5', 'f' + (D.FN.length - 1), 'f' + D.FN.length, ...codeKeys.map(k => ev(`code(${JSON.stringify(k)})`))];
put('roster', { fn: 'fromCode' }, codes.map(c => [c, ev(`fromCode(${JSON.stringify(c)})`)]));
{ // ручная правка ников: привязать ник P3 к ME и отвязать один связанный ник
  const n3 = P3.slice(2), linked = Object.keys(D.FM).find(n => D.FM[n][0] != null && !(n in D.OV));
  const ov = { ...D.OV, [n3]: ME0, [linked]: null };
  withS({ OV: ov }, () => put('roster', { ov }, { list: ev('roster().list'), meM: ev('data().M.length'), A: ev('data().A.length') }));
}

// overview, firstNight, rivals, seats, viz
for (const f of FILTERS) for (const me of PLAYERS) {
  const inp = { ...f, me };
  withS({ ...f, ME: me }, () => {
    const o = ev('__overview()');
    if (typeof o === 'string') { put('overview', inp, { empty: true }); return; }
    // дословно из overview(): KPI и плитки ролей записаны прямо в шаблоне
    const kpi = ev(`(()=>{const {M}=data();const w=M.filter(g=>g.won).length,red=M.filter(g=>g.role<3),blk=M.filter(g=>g.role>=3);
      return {raw:{n:M.length,w,redN:red.length,redW:red.filter(g=>g.won).length,blkN:blk.length,blkW:blk.filter(g=>g.won).length,ex:avg(M.map(g=>g.ex)),fk:M.filter(g=>g.fk).length},
        text:[M.length,pct(w,M.length),pct(red.filter(g=>g.won).length,red.length),pct(blk.filter(g=>g.won).length,blk.length),avg(M.map(g=>g.ex)).toFixed(2),M.filter(g=>g.fk).length],
        roles:[1,2,3,4].map(r=>{const a=M.filter(g=>g.role===r);const ww=a.filter(g=>g.won).length;return {r,n:a.length,w:ww,ex:avg(a.map(g=>g.ex)),pct:pct(ww,a.length),exS:avg(a.map(g=>g.ex)).toFixed(2)}})}})()`);
    put('overview', inp, { ...kpi, years: Object.keys(o.yr).sort().reverse().map(k => [k, o.yr[k]]), evenings: o.days.map(d => [d, o.byD[d].map(g => [g.id, g.role, g.won])]) });
  });
  for (const fn of ['don', 'blk']) withS({ ...f, ME: me, fn }, () => {
    const o = ev('__firstNight()');
    put('firstNight', { ...inp, fn }, { mine: o.mine.length, vs: o.vs, sher: o.sher, none: o.none, dk: o.dks, dvr: o.dvr, killed: o.killed.length, red: o.red.length,
      bm: o.bms.length ? ev('avg(__in)'.replace('__in', JSON.stringify(o.bms.map(g => g.bm)))) : null });
  });
  for (const rmin of [1, 5]) withS({ ...f, ME: me, rmin }, () => { const o = ev('__rivals()'); put('rivals', { ...inp, rmin }, { players: o.P.size, L: o.L }); });
  withS({ ...f, ME: me }, () => {
    const { M } = ev('data()');
    const r = ev('__seats()').r; const sr = ev('__seatRank(data().M)');
    put('seats', inp, { r, rank: typeof sr === 'string' ? null : sr });
    const prof = ev('profile(data().A,ME)');
    const part = ev('partners(data().M)');
    const ns = ev('__netSummary()');
    const net = typeof ns === 'string' ? null : (() => {
      const ks = a => a.map(o => o.k);
      // дословно из netSummary(): const sk=skew.find(o=>Math.abs(o.d)>=.15)
      const sk = ns.skew.find(o => Math.abs(o.d) >= .15);
      return { AV: ns.AV, skew: ns.skew.map(o => [o.k, o.d]), sk: sk ? sk.k : null, bestP: ks(ns.bestP), worstP: ks(ns.worstP), hardO: ks(ns.hardO), easyO: ks(ns.easyO), green: ks(ns.green), neutral: ks(ns.neutral) };
    })();
    const table = [0, 1, 2, 3, 4].map(vr => { L.set('vr', vr); return [vr, ev('__drawTable(document.getElementById("vz"),data().M)').rows]; });
    const cal = ev('__drawCal(data().M)');
    const v = { n: M.length, profile: prof, partners: part, net, table, cal: { years: cal.years, byD: Object.keys(cal.byD).sort().map(d => [d, cal.byD[d]]) } };
    if (f.per === 'all') v.rolling = [10, 20, 40].flatMap(w => [0, 1, 2, 3, 4].map(vr => [w, vr, ev(`rolling(${vr}==0?data().M:data().M.filter(g=>g.role==${vr}),${w})`)]));
    put('viz', inp, v);
  });
  // games: несколько комбинаций фильтров
  if (f.per === 'all') {
    const other = String(me === ME0 ? P2 : ME0);
    const combos = [{}, { gr: '1' }, { gr: '2' }, { gr: '4', gres: 'w' }, { gres: 'l' }, { gres: 'ws' }, { gpl: other }, { gpl: other, gres: 'ws' }, { gpl: other, gres: 'wo' }, { gpl: other, gres: 'ls' }, { gpl: other, gres: 'lo' }, { gpl: String(P3), gr: '3' },
      { gall: true }, { gall: true, gres: 'c' }, { gall: true, gres: 'm' }, { gall: true, gres: 'w' }, { gall: true, gpl: String(me) }, { gall: true, gres: 'c', gpl: String(P3) }];
    for (const c of combos) withS({ ...f, ME: me, ...c }, () => { const o = ev('__games()'); put('games', { ...inp, ...c }, { gres: ev('S.gres'), ids: o.L.map(g => g.id) }); });
  }
}

// club: не зависит от игрока; детали — для трёх игроков
for (const f of FILTERS) for (const cmin of [1, 10]) withS({ ...f, cmin }, () => {
  const o = ev('__club()');
  const out = { A: o.A.length, players: o.P.size, redW: o.redW, shFK: o.shFK, kills: o.kills, seatFK: o.seatFK, L: o.L.map(({ dv, kb, mate, ...x }) => x) };
  if (cmin === 1) out.detail = PLAYERS.map(cp => { L.set('cp', cp); return [cp, ev(`(()=>{const o=__club().P.get(S.cp);if(!o)return null;
    // дословно из club(): блок деталей игрока
    const top=m=>[...m].sort((a,b)=>b[1]-a[1]);const mates=[...o.mate].filter(([,x])=>x[0]>=5).sort((a,b)=>b[1][1]/b[1][0]-a[1][1]/a[1][0]);
    return {n:o.n,w:o.w,ex:o.ex,fk:o.fk,dn:o.dn,dsh:o.dsh,dnone:o.dnone,dv:top(o.dv),kb:top(o.kb),mates}})()`)]; });
  put('club', { ...f, cmin }, out);
});

// compare: все игры без фильтров
L.reset();
for (const k of [...PLAYERS, R0[3][0], R0[4][0]]) {
  const st = ev(`cmpStat(${JSON.stringify(k)})`);
  put('compare', { fn: 'cmpStat', k }, st);
  put('compare', { fn: 'cmpPick', k }, ev(`cmpPick(cmpStat(${JSON.stringify(k)}))`));
  put('compare', { fn: 'cmpMates', k, lim: 8 }, ev(`cmpMates(${JSON.stringify(k)},8)`));
}
for (const [a, b] of [[ME0, P2], [P2, ME0], [ME0, P3], [P2, P3], [ME0, R0[3][0]], [ME0, 'f:нет такого']]) put('compare', { fn: 'cmpPair', a, b }, ev(`cmpPair(${JSON.stringify(a)},${JSON.stringify(b)})`));
const SIG = [[5, 9, 5, 10], [5, 10, 5, 10], [10, 20, 2, 20], [30, 50, 15, 50], [15, 50, 30, 50], [0, 10, 0, 10], [10, 10, 10, 10], [10, 10, 0, 10], [60, 100, 48, 100], [55, 100, 41, 100], [26, 40, 14, 40], [7, 12, 2, 30]];
put('compare', { fn: 'cmpSig' }, SIG.map(x => [x, ev(`cmpSig(${x.join(',')})`)]));
{ let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; const arr = (n, m, d) => Array.from({ length: n }, () => Math.round((m + (rnd() - .5) * d) * 10) / 10);
  const MEAN = [[arr(9, 1, 1), arr(20, 0, 1)], [arr(10, .5, .4), arr(10, .5, .4)], [arr(15, .6, .3), arr(15, .1, .3)], [arr(30, .2, 1), arr(25, .3, 1)], [arr(12, .1, .2), arr(40, .4, .2)], [Array(10).fill(.3), Array(10).fill(.3)], [Array(10).fill(.5), Array(12).fill(.1)]];
  put('compare', { fn: 'cmpMean' }, MEAN.map(([a, b]) => [[a, b], ev(`cmpMean(${JSON.stringify(a)},${JSON.stringify(b)})`)])); }

// ники и поиск
const NN = ['KHARKIV', 'Харків', 'Харьков', 'kharkov', 'Білка VN', 'Белка', 'Сонечко (vn)', 'Ksena', 'Ксена', 'Змій', 'Змей', 'Їжак', 'Щука', 'Mad Max (Скажений Макс)', 'Шкіряний чоловіче', 'Ёлка', 'ёж', 'Пані з Привітом', 'O. Henry', 'О_Henry', 'Rain-2', 'Rain 2', 'Phoenixx', 'Xантер', 'Хантер', 'quokka', 'Wow', 'Tsoy', 'Jabami', 'Yagami', 'Ягамі', 'Èlan', 'Zoë', '', '   ', '123', 'АААббб', 'Ґандж', 'Єва', 'Юля', 'Щастя', 'Ціцерон', 'Philosoph'];
put('nicks', { fn: 'normNick' }, NN.map(x => [x, ev(`normNick(${JSON.stringify(x)})`)]));
const LEV = [['', ''], ['', 'abc'], ['abc', ''], ['kitten', 'sitting'], ['harkiv', 'harkov'], ['belka', 'bilka'], ['sarmat', 'sarmta'], ['abc', 'abc'], ['змій', 'змей'], ['a', 'b'], ['flaw', 'lawn'], ['intention', 'execution']];
put('nicks', { fn: 'lev' }, LEV.map(([a, b]) => [[a, b], ev(`lev(${JSON.stringify(a)},${JSON.stringify(b)})`)]));
const FCC = ['пан Сармат', 'Пані Лейла', 'пани Гроза', 'pan Kot', 'Mr. Smith', 'mrs Jones', 'Ms. X', 'Білка (гість)', 'Білка (vn)', 'Кот [гость]', 'Кот (очень длинное пояснение)', 'пан', '(гість)', 'Пані з Привітом', '  KHARKIV  ', 'X (1)', 'Тато (Вінниця)'];
put('nicks', { fn: 'fcClean' }, FCC.map(x => [x, ev(`fcClean(${JSON.stringify(x)})`)]));
const FCM = ['KHARKIV', 'kharkiv', 'Харків', 'Харьков', 'kharkov', 'Билка', 'Білка', 'Belka', 'Сонечко', 'Sonechko', 'пан Сармат', 'Sarmat (гість)', 'Сарматт', 'Cappucino', 'Капучино', 'Ксена', 'Ksena', 'Скорпион', 'Scorpion', 'Notsure', 'Not sure', 'Нотшур', 'Шило', 'Shilo', 'Легенда', 'Легенда 8', 'Шкіряний', 'Пані з привітом', 'з Привітом', 'Ягами', 'Yagami (гость)', 'Mediatorka', 'Медиаторка', 'MiroN', 'Мирон', 'Ехтазі', 'Ekstazi', 'Новичок Петя', 'zz', 'Amber', 'Амбер', 'Зай', 'Zai'];
put('nicks', { fn: 'fcMatch' }, FCM.map(x => [x, ev(`fcMatch(${JSON.stringify(x)})`)]));
const WHO = ['kh', 'харк', 'біл', 'sar', 'ш', 'шило', 'not', 'a', 'ка', 'zzz', 'cappuccino', 'легенда'];
put('nicks', { fn: 'whoHits' }, WHO.map(q => [q, ev(`whoHits(${JSON.stringify(q)})`)]));
put('nicks', { fn: 'fcIndex' }, ev('fcIndex()').map(e => ({ k: e.k, n: e.n, a: e.a, nn: e.nn, ws: e.ws })));

// таблица ников (private.js nicks)
L.reset();
put('nickTable', { part: 'rows' }, ev('__nicks()').rows);
for (const nf of ['check', 'all', 'linked', 'none']) for (const nq of ['', 'ка', 'kh']) withS({ nf, nq }, () => put('nickTable', { nf, nq }, ev('__nicks()').L.map(r => r.n)));
for (const [nsk, nsd] of [['n', 1], ['n', -1], ['g', 1], ['p', 1], ['lg', -1], ['u', 1], ['u', -1], ['m', 1]]) withS({ nf: 'all', nsk, nsd }, () => put('nickTable', { nf: 'all', nsk, nsd }, ev('__nicks()').L.map(r => r.n)));

// прогноз (private.js)
const TXT = ['1. KHARKIV\n2. Sarmat\n3. Білка…', 'KHARKIV, Sarmat; Білка', '  - Ксена \n• Змій\n* «Шило»\n10) Notsure\n11 Cappuccino\n– Зай', 'kharkiv\nKHARKIV\nKharkiv', '', null, '1.\n2.\n3', '12 стульев, 7-й "лишний", `код`'];
put('forecast', { fn: 'fcLines' }, TXT.map(t => [t, ev(`fcLines(${JSON.stringify(t)})`)]));
const top = R0.map(([k]) => k);
const L10 = [ME0, ...top.filter(k => k !== ME0).slice(0, 9)];
const L12 = [...L10, P3, top.find(k => typeof k === 'string' && k !== P3), null].filter((k, i, a) => a.indexOf(k) === i || k === null);
for (const f of [{ src: 'all', per: 'all' }, { src: 'i', per: 'all' }, { src: 'all', per: '2026' }]) withS({ ...f }, () => {
  const st = ev('fcStats()');
  put('forecast', { fn: 'fcStats', ...f }, { C: st.C, red: st.red, players: st.P.size, P: [...PLAYERS, ...L10.slice(1, 4)].map(k => [k, st.P.get(k) ?? null]) });
  put('forecast', { fn: 'fcModel', ...f }, [...PLAYERS, ...L10.slice(1, 4), null, 'f:нет такого'].map(k => [k, ev(`fcModel(${JSON.stringify(k)})`)]));
});
if (L12.length !== 12) throw new Error('состав L12: ' + L12.length + ' игроков');
for (const [keys, G] of [[L10, 4], [L10, 1], [L12, 4], [L12.slice(0, 7).concat([null]), 6]]) withS({}, () => put('forecast', { fn: 'fcSim', keys, G }, ev(`fcSim(${JSON.stringify(keys)},${G})`)));
for (const f of [{ src: 'all', per: 'all' }, { src: 'i', per: 'all' }]) for (const keys of [L10, L12, L10.slice(0, 5), L10.slice(0, 3)]) {
  withS({ ...f }, () => {
    const fx = ev(`__fcFacts(${JSON.stringify(keys)})`);
    put('forecast', { fn: 'fcFacts', ...f, keys }, typeof fx === 'string' ? fx : { F: fx.F.map(({ k, type, cls, score, html }) => ({ k, type, cls, score, html })), order: fx.out.map(x => fx.F.indexOf(x)) });
    const lu = ev(`__fcLineup(${JSON.stringify(keys)})`);
    put('forecast', { fn: 'fcLineup', ...f, keys }, typeof lu === 'string' ? lu : { L: lu.L, NL: lu.NL, lv: lu.lv, GG: lu.GG.map(g => g.id), red: lu.red, cr: lu.cr, rows: lu.rows });
  });
  for (const me of PLAYERS) withS({ ...f, ME: me }, () => { const t = ev(`__fcTips(${JSON.stringify(keys)})`); put('forecast', { fn: 'fcTips', ...f, me, keys }, t); });
}

{ // широкий состав — чтобы сработали редкие факты (серия, мишень; «Форма» и «Нюх на шерифа» на фикстуре не срабатывают)
  const keys = top.slice(0, 80);
  withS({}, () => { const fx = ev(`__fcFacts(${JSON.stringify(keys)})`); put('forecast', { fn: 'fcFacts', src: 'all', per: 'all', keys }, { F: fx.F.map(({ k, type, cls, score, html }) => ({ k, type, cls, score, html })), order: fx.out.map(x => fx.F.indexOf(x)) }); });
}

// видео (private.js)
const SP = [];
for (const k of ['day', 'split', 'last', 'other']) for (const alive of [null, 10, 9, 7]) for (const why of k === 'last' ? ['night', 'vote', 'other', null] : [null]) SP.push([0, 1, 'x', k, 0, alive, why]);
put('videos', { fn: 'vdStage' }, SP.map(sp => [sp, ev(`vdStage(${JSON.stringify(sp)})`)]));
put('videos', { fn: 'vdStage', note: 'alive undefined' }, ['day', 'last', 'other', 'split'].map(k => [k, ev(`vdStage([0,1,'x',${JSON.stringify(k)},0])`)]));
put('videos', { fn: 'vdFin' }, ['3x3', '2x2', '1x1', 'guess', 'red', '', null].map(e => [e, ev(`vdFin(${JSON.stringify(e)})`)]));
put('videos', { fn: 'fmtT' }, [0, 0.4, 0.5, 59.4, 59.5, 61, 599, 3599.4, 3599.6, 3600, 3725, 36000, 86399].map(s => [s, ev(`fmtT(${s})`)]));

/* ---------------- запись ---------------- */
mkdirSync(OUT, { recursive: true });
const meta = { generatedBy: 'scripts/legacy-golden.mjs', fixture: 'app/src/test/fixtures/data.json', TZ: process.env.TZ, LANG: 'ru', players: PLAYERS, filters: FILTERS };
const counts = {};
for (const [f, cases] of Object.entries(files)) {
  const s = JSON.stringify({ meta, cases }) + '\n';
  writeFileSync(join(OUT, f + '.json'), s);
  counts[f] = [cases.length, Math.round(s.length / 1024)];
}

/* ---------------- сводка ---------------- */
const nM = files.data.filter(c => c.input.part === 'M' && c.input.src === 'all' && c.input.per === 'all');
const g = (f, p) => files[f].filter(p).length;
console.log(`фикстура: ${D.G.length} игр (imafia ${D.G.filter(x => x[1] === 'i').length}, fiim ${D.G.filter(x => x[1] === 'f').length}, дублей ${D.G.filter(x => x[7]).length}, ничьих ${D.G.filter(x => x[5] === 0).length}), PL ${Object.keys(D.PL).length}, FN ${D.FN.length}, ${Math.round(readFileSync(FIX).length / 1024)} КБ`);
console.log(`игроки: ${nM.map(c => `${c.input.me}=${c.output.n}`).join(', ')} (all/all)`);
console.log(`TZ=${process.env.TZ}; непустые: netSummary ${g('viz', c => c.output.net && c.output.net.bestP.length + c.output.net.hardO.length > 0)}/${files.viz.length}, seatRank ${g('seats', c => c.output.rank)}/${files.seats.length}, cmpPick.bestS ${g('compare', c => c.input.fn === 'cmpPick' && c.output.bestS !== '$undefined')}, fcFacts ${files.forecast.filter(c => c.input.fn === 'fcFacts').map(c => typeof c.output === 'string' ? 0 : c.output.F.length).join('/')}`);
console.log(`особые значения: undefined ${odd.undef}, NaN ${odd.nan}, Infinity ${odd.inf}`);
console.log('эталоны: ' + Object.entries(counts).map(([f, [n, kb]]) => `${f} ${n}×, ${kb} КБ`).join(' · '));
