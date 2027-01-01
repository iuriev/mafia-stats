// Приватная часть (только владельцу): подключается через import() из views/registry.ts (loadPrivate),
// собирается в dist/private/. Регистрирует свои разделы в публичном реестре.
// Строка-маркер ниже нужна scripts/check-site.mjs и smoke (не должна попасть в публичные файлы).
import { lazy } from 'react';
import i18n from '../i18n';
import { useData } from '../stores/data';
import { privateHooks, registerViews } from '../views/registry';
import ukAsk from './ask/uk.json';
import { saveOV } from './nicks/save';
import ruYear from './year/ru.json';
import ukYear from './year/uk.json';
import ruPriv from './ru.json';
import ukPriv from './uk.json';

export const PRIVATE_MARKER = 'run_analysis';

export function initPrivate(): string {
  // Фразы «Подготовки к игре» и «Ников» — до регистрации разделов.
  i18n.addResourceBundle('uk', 'translation', ukPriv, true, true);
  i18n.addResourceBundle('ru', 'translation', ruPriv, true, true);
  i18n.addResourceBundle('uk', 'translation', ukAsk, true, true); // «Спросить»
  i18n.addResourceBundle('uk', 'translation', ukYear, true, true); // «Как прошёл год»
  i18n.addResourceBundle('ru', 'translation', ruYear, true, true);
  // Правки ников на сервер: если /api/nickmap ответил раньше загрузки этого модуля и сервер пуст — записать сейчас.
  privateHooks.saveOV = saveOV;
  if (useData.getState().pushOV) {
    useData.setState({ pushOV: false });
    void saveOV();
  }
  registerViews({
    year: lazy(() => import('./year/View')),
    forecast: lazy(() => import('./forecast/View')),
    ask: lazy(() => import('./ask/View')),
    nicks: lazy(() => import('./nicks/View')),
  }); // «Видео» и «Разбор» — публичные (views/videos, views/analysis)
  return PRIVATE_MARKER;
}
