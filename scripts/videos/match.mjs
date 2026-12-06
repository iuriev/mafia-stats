// Сопоставление кадров видео (номер игры с плашки, ники по слотам) с играми сайта.

/** Нормализация ника для сравнения: регистр, похожие латинские/кириллические буквы, без пробелов и знаков. */
const HOMO = {
  a: 'а',
  b: 'в',
  c: 'с',
  e: 'е',
  h: 'н',
  i: 'і',
  k: 'к',
  m: 'м',
  o: 'о',
  p: 'р',
  t: 'т',
  x: 'х',
  y: 'у',
  ї: 'і',
  и: 'і',
  ы: 'і',
  й: 'і',
  ё: 'е',
  є: 'е',
  э: 'е',
  ґ: 'г',
};
export function normNick(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/^\s*\d{1,2}\s+/, '')
    .replace(/[\s._\-()'"`’,•·…*]+/g, '')
    .replace(/./g, (c) => HOMO[c] || c);
}

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length,
    n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Похожесть ников 0..1. Обрезанный на плашке ник («Пані з При…») сравнивается с началом полного. */
export function nickSim(ocr, real) {
  const a = normNick(ocr),
    b = normNick(real);
  if (a.length < 2 || !b) return 0;
  const bb = a.length < b.length ? b.slice(0, Math.max(a.length, 3)) : b;
  return 1 - lev(a, bb) / Math.max(a.length, bb.length);
}

/** Сколько слотов кадра совпало с рассадкой игры (nicks — массив из 10 строк или null). */
export function seatScore(nicks, gameNicks) {
  let s = 0;
  for (let i = 0; i < 10; i++) if (nicks[i] && gameNicks[i] && nickSim(nicks[i], gameNicks[i]) >= 0.7) s++;
  return s;
}

/**
 * Какой игре принадлежит кадр. sample.alt — те же ники, разложенные по слотам для другой раскладки плашек.
 * candidates: [{id, no (номер imafia или null), nicks: [10 ников по слотам]}].
 * Номер с плашки решает сразу; иначе — рассадка (≥4 совпавших слота и отрыв от второй игры ≥2).
 */
export function labelSample(sample, candidates) {
  if (sample.no != null) {
    // Турнир: номер imafia «2.1» = игра 2 за столом 1, на плашке «Стіл 1 | Гра 2».
    const table = Number(/Ст[іiІI1l]л\s*(\d+)/.exec(sample.top || '')?.[1]) || null;
    const same = (c) => {
      if (c.no == null) return false;
      const [game, tbl] = String(c.no).split('.').map(Number);
      if (tbl == null || Number.isNaN(tbl)) return game === sample.no;
      return game === sample.no && (table == null || tbl === table);
    };
    const hits = candidates.filter(same);
    if (hits.length === 1) {
      // Турнир: номера однозначные, и OCR путает цифры (3 ↔ 5, 3 ↔ 8) — если по рассадке кадр явно
      // из другой игры, номеру не верим. В клубе номера трёхзначные: ошибка OCR редко даёт номер соседней игры,
      // а на стыке игр номер на плашке меняется раньше рассадки — там номер важнее.
      const vs = [sample.nicks, ...(sample.alt || [])].filter(Boolean);
      const score = (c) => (vs.length ? Math.max(...vs.map((v) => seatScore(v, c.nicks))) : 0);
      const own = score(hits[0]);
      const other = candidates
        .filter((c) => c !== hits[0])
        .map((c) => [c.id, score(c)])
        .sort((a, b) => b[1] - a[1])[0];
      if (String(hits[0].no).includes('.') && other && other[1] >= 2 && other[1] - own >= 2) return other[0];
      return hits[0].id;
    }
  }
  const variants = [sample.nicks, ...(sample.alt || [])].filter(Boolean);
  if (!variants.length) return null;
  const scored = candidates.map((c) => [c.id, Math.max(...variants.map((v) => seatScore(v, c.nicks)))]).sort((a, b) => b[1] - a[1]);
  if (!scored.length || scored[0][1] < 4) return null;
  if (scored[1] && scored[0][1] - scored[1][1] < 2) return null;
  return scored[0][0];
}

/**
 * Последовательность кадров → отрезки игр [[gameId, start, end]].
 * Одиночный кадр чужой игры посреди другой считается шумом.
 */
export function matchSegments(samples, candidates) {
  const lab = samples.map((s) => ({ t: s.t, id: labelSample(s, candidates) }));
  for (let i = 1; i < lab.length - 1; i++) {
    if (lab[i].id && lab[i - 1].id && lab[i - 1].id === lab[i + 1].id && lab[i].id !== lab[i - 1].id) lab[i].id = lab[i - 1].id;
  }
  const segs = [];
  for (const l of lab) {
    if (!l.id) continue;
    const last = segs[segs.length - 1];
    if (last && last[0] === l.id) last[2] = l.t;
    else segs.push([l.id, l.t, l.t]);
  }
  // Игра, разорванная чужими кадрами, — оставляем самый длинный кусок, чтобы отрезки игр не перекрывались.
  const byId = new Map();
  for (const s of segs) {
    const p = byId.get(s[0]);
    if (!p) {
      byId.set(s[0], s);
      continue;
    }
    if (s[2] - s[1] > p[2] - p[1]) {
      byId.set(s[0], s);
      p[0] = null;
    } else s[0] = null;
  }
  return segs.filter((s) => s[0]);
}
