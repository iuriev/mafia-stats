// «Спросить»: данные для модели (toolData, речи по видео), строка игроков, системный текст и описание
// инструмента run_analysis. Перенос toolData/askVideo/SYS/tools из site/private.js (send()).
// Текст для модели — всегда по-русски и не через t(): он не переводится.
import { RE, SRC_NAME } from '../../lib/format';
import { isGuest, name } from '../../lib/players';
import { srcSet } from '../../lib/select';
import type { VideoFull } from '../../lib/stats/videos';
import type { Game, PlayerKey, RawData, SrcFilter } from '../../lib/types';

/** Готовые вопросы (русский — ключ перевода). */
export const SUG = [
  'Кого я чаще всего убиваю первым, когда я дон?',
  'Кто чаще всего убивает меня первым, когда он дон?',
  'С кем в одной команде я выигрываю чаще всего (минимум 10 игр вместе)?',
  'Против кого мне тяжелее всего играть за город?',
  'Как менялся мой процент побед по месяцам?',
  'Кто в клубе лучший шериф (минимум 15 игр)?',
  'Кто из донов чаще всех стреляет шерифа первой ночью?',
  'Как я играю за мафию в паре с Кайфова?',
  'Сколько раз меня заголосовали при 10 и при 9 игроках за столом?',
] as const;

export interface ToolSeat {
  seat: number;
  player: string;
  nick: string;
  role: string;
  team: 'red' | 'black';
  extra: number;
  firstKilled: boolean;
  bestMove: number | null;
}
interface Who {
  player?: string;
  nick?: string;
  role?: string;
}
export type ToolSpeech = Who & { seat: number; kind: string; alive: number | null; why: string | null; text: string; url: string };
export type ToolOut = Who & { order: number; seat: number; how: string; atTable: number | null; url: string };
export interface ToolVideo {
  video: string | null;
  speeches: ToolSpeech[] | null;
  outs: ToolOut[] | null;
}
export interface ToolGame extends ToolVideo {
  id: string;
  source: 'imafia' | 'fiim' | 'emotion';
  kind: 'club' | 'tournament' | 'unrated';
  date: string;
  winner: 'red' | 'black' | 'draw';
  seats: ToolSeat[];
}

/** Видео игры по id (с учётом дубля) или null. */
export type VideoOf = (gid: string) => VideoFull | null;

const yt = (vid: string, t: number) => 'https://youtu.be/' + vid + '?t=' + t;

/** Речи по видео: alive в разметке — сколько игроков осталось без уходящего, поэтому за столом было alive+1. */
export function askVideo(D: Pick<RawData, 'PL'>, g: Game, v: VideoFull | null): ToolVideo {
  const sp = v && v[3];
  if (!v || !sp || !sp.length) return { video: null, speeches: null, outs: null };
  const who = (n: number): Who => {
    const s = g.seats[n - 1];
    return s ? { player: String(s.k), nick: name(D, s.k), role: RE[s.r] } : {};
  };
  const url = (t: number) => yt(v[0], Math.max(0, Math.round(t)));
  return {
    video: yt(v[0], v[1]),
    speeches: sp.map((x) => ({
      seat: x[0],
      ...who(x[0]),
      kind: x[3],
      alive: typeof x[5] === 'number' ? x[5] : null,
      why: x[3] === 'last' ? x[6] || 'other' : null,
      text: x[4],
      url: url(x[1]),
    })),
    outs: sp
      .filter((x) => x[3] === 'last')
      .map((x, i) => ({ order: i + 1, seat: x[0], ...who(x[0]), how: x[6] || 'other', atTable: typeof x[5] === 'number' ? x[5] + 1 : null, url: url(x[1]) })),
  };
}

/** Игры текущего фильтра в формате для кода модели. */
export function toolData(D: Pick<RawData, 'PL'>, A: Game[], videoOf: VideoOf): ToolGame[] {
  return A.map((g) => ({
    id: g.id,
    source: SRC_NAME[g.src] as ToolGame['source'],
    kind: g.src === 'f' ? (g.kind === 'n' ? 'unrated' : 'club') : g.kind === 't' ? 'tournament' : 'club',
    date: g.date,
    winner: g.win === 1 ? 'red' : g.win === 2 ? 'black' : 'draw',
    seats: g.seats.map((s, i) => ({
      seat: i + 1,
      player: String(s.k),
      nick: name(D, s.k),
      role: RE[s.r],
      team: s.r >= 3 ? 'black' : 'red',
      extra: s.ex,
      firstKilled: !!s.fk,
      bestMove: s.bm,
    })),
    ...askVideo(D, g, videoOf(g.id)),
  }));
}

/** «id=ник (игр)» для игроков с 3+ играми в выборке, по убыванию числа игр. */
export function rosterLine(D: Pick<RawData, 'PL'>, A: Game[]): string {
  const cnt = new Map<PlayerKey, number>();
  for (const g of A) for (const s of g.seats) if (!isGuest(s.k)) cnt.set(s.k, (cnt.get(s.k) || 0) + 1);
  return [...cnt]
    .filter(([, n]) => n >= 3)
    .sort((x, y) => y[1] - x[1])
    .map(([k, n]) => `${String(k)}=${name(D, k)} (${n})`)
    .join('; ');
}

export interface SysInput {
  D: Pick<RawData, 'PL'>;
  me: PlayerKey;
  src: SrcFilter;
  /** Подпись выбранного периода, как в выпадающем списке (на текущем языке). */
  period: string;
  uk: boolean;
  A: Game[];
  TD: ToolGame[];
}

/** Системный текст: идёт перед первым вопросом разговора. */
export function sysText({ D, me, src, period, uk, A, TD }: SysInput): string {
  const set = srcSet(src);
  const emo = TD.some((g) => g.source === 'emotion');
  const base = set.has('i') && set.has('f') ? 'оба (дубли убраны)' : set.has('i') ? 'только imafia' : set.has('f') ? 'только fiim' : '';
  const srcLine = emo ? [base, 'emotion.games'].filter(Boolean).join(' + ') : base;
  const emoNote = emo
    ? `\nЕщё есть игры наших игроков на emotion.games (source:'emotion'; kind 'tournament' — турниры, 'club' — вечера клубов Rocky Mafia Club и Mafia Universe). За их столами бывают гости — игроки, которых нет у нас; их player — 'e:<id emotion>'. Лучшего хода там нет (bestMove = null), доп. баллы — без турнирного коэффициента.`
    : '';
  return `Ты — аналитик спортивной мафии (правила ФИИМ, 10 игроков: 6 мирных, шериф, 2 мафии, дон). Вопросы задаются от лица игрока ${name(D, me)} (его id "${String(me)}"): «я», «мои игры» — это он. Данные — игры клуба Cappuccino Mafia Club с двух сайтов: imafia.org (с 14.08.2026) и fiim.world (сентябрь 2024 — август 2026), уже отфильтрованные приложением: источник = ${srcLine}, период = ${period}. Всего ${TD.length} игр.${emoNote}
${uk ? 'Отвечай по-украински' : 'Отвечай по-русски'}, коротко, с точными цифрами. Для любых подсчётов ОБЯЗАТЕЛЬНО вызывай инструмент run_analysis (тело JS-функции с аргументами games и ME, используй return). Не считай в уме. При ошибке исправь код и попробуй ещё (до 3 раз).
games[i] = {id, source:'imafia'|'fiim', kind:'club'|'tournament'|'unrated', date:'YYYY-MM-DD', winner:'red'|'black'|'draw', seats:[{seat:1..10, player (id-строка; у игроков imafia — число строкой, у тех кто есть только на fiim — 'f:ник'), nick, role:'civilian'|'sheriff'|'mafia'|'don', team:'red'|'black', extra (доп. баллы), firstKilled (убит первой ночью), bestMove (угадано чёрных в лучшем ходе или null)}], video, speeches, outs}.
Первую ночь отстреливает мафия, решение обычно за доном. В протоколах нет ни голосований, ни ночных выстрелов после первой ночи, ни проверок шерифа.
Часть игр (${TD.filter((g) => g.outs).length} из ${TD.length}) есть на видео, и для них речи размечены моделью по расшифровке (возможны неточности); у остальных video, speeches и outs = null:
- video — ссылка на начало игры;
- outs — кто и как выбыл, по порядку последних слов: [{order, seat, player, nick, role, how:'vote' (заголосован)|'night' (убит ночью)|'other' (удалён), atTable (сколько игроков было за столом в момент ухода, включая уходящего), url}]. «Заголосовали при 9 игроках» — how==='vote' && atTable===9. Дожившие до конца в outs не попадают;
- speeches — все речи: [{seat, player, nick, role, kind:'day' (дневная минута)|'split' (попил)|'last' (последнее слово)|'other', alive (сколько игроков в игре; у last — уже без уходящего), why (у last: как и в outs.how), text (краткий пересказ: кого выставил, кого подозревает), url}].
На вопросы про голосования, ночные убийства после первой ночи и речи отвечай по играм с video и всегда говори, по скольким играм посчитано (сколько игр игрока с видео из всех его игр). Давай 1–3 ссылки url на конкретные моменты, если они к месту.
Игроки (id=ник (игр)): ${rosterLine(D, A)}`;
}

/** Инструмент, которым модель считает по играм. */
export const TOOLS = [
  {
    name: 'run_analysis',
    description: 'Выполняет тело JS-функции с аргументами (games, ME) и возвращает JSON результата (до 7000 символов). Используй return.',
    input_schema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Тело функции. Пример: return games.filter(g=>g.seats.some(s=>s.player===ME&&s.role==="don")).length;' },
      },
      required: ['code'],
    },
  },
];

/** Код ошибки ответа /api/ask: no_key (нет ключа), rate_limited (429), not_granted (401) или ''. */
export function askErrCode(status: number, error: unknown): '' | 'no_key' | 'rate_limited' | 'not_granted' {
  return status === 429 ? 'rate_limited' : status === 401 ? 'not_granted' : error === 'no_key' ? 'no_key' : '';
}
