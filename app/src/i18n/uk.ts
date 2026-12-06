// Украинский словарь целиком: общий uk.json + фразы разделов (app/src/views/<вкладка>/uk.json).
// Модуль грузится лениво (import() в ./index.ts → отдельный чанк uk-<хэш>.js) — только когда язык «Укр».
// Тесты могут импортировать его напрямую.
import ukBase from './uk.json';

export const uk = Object.assign(
  {},
  ukBase,
  ...Object.values(import.meta.glob<{ default: Record<string, string> }>('../views/*/uk.json', { eager: true })).map((m) => m.default),
) as Record<string, string>;
