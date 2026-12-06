/// <reference types="vite/client" />

declare global {
  interface Window {
    /** Владелец ли посетитель: в index.html стоит метка, её подменяет сервер (worker/index.js). */
    __OWNER__: boolean;
    /** Адреса копий данных с хэшем содержимого (вписывает scripts/data-version.mjs при сборке): data, полная база видео
     *  videos и её лёгкий список vlist (файлы игр — по хэшам из списка). Нет в vite dev и тестах — тогда грузятся
     *  /data.json и полная /videos.json. */
    __DATA__?: { data: string; videos: string; vlist?: string };
  }
}

export {};
