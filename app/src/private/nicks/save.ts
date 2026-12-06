// Сохранение правок ников (перенос saveOV из site/private.js): mafOV + версия правок (через setOV),
// затем PUT /api/nickmap. Статус для подписи в разделе «Ники» — в маленьком сторе.
import { create } from 'zustand';
import type { NickOverrides } from '../../lib/types';
import { useData } from '../../stores/data';
import { K } from '../lib/k';

/** Подпись рядом с поиском (ключ перевода). */
export const useNickSave = create<{ msg: string }>(() => ({ msg: K('Правки сохраняются на сервере') }));

const FAIL = K('Не удалось сохранить на сервере, правка осталась в браузере');

/** Записать текущие правки на сервер. */
export async function saveOV(): Promise<void> {
  const { OV } = useData.getState();
  let msg: string;
  try {
    const r = await fetch('/api/nickmap', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ov: OV }) });
    msg = r.ok ? K('Сохранено') : r.status === 501 ? K('Сохранено только в этом браузере: на сервере не настроено хранилище') : FAIL;
  } catch {
    msg = FAIL;
  }
  useNickSave.setState({ msg });
}

/** Новые правки: версия растёт (кэши выборок всех разделов сбрасываются), mafOV, сервер. */
export function applyOV(next: NickOverrides): Promise<void> {
  useData.getState().setOV(next);
  return saveOV();
}
