/// <reference types="vite/client" />

declare global {
  interface Window {
    /** Владелец ли посетитель: в index.html стоит метка, её подменяет сервер (worker/index.js). */
    __OWNER__: boolean;
    /** Адреса копий данных с хэшем содержимого (вписывает scripts/data-version.mjs при сборке). Нет в vite dev и тестах —
     *  тогда грузятся /data.json и /videos.json. */
    __DATA__?: { data: string; videos: string };
  }
}

export {};
