/// <reference types="vite/client" />

declare global {
  interface Window {
    /** Владелец ли посетитель: в index.html стоит метка, её подменяет сервер (worker/index.js). */
    __OWNER__: boolean;
  }
}

export {};
