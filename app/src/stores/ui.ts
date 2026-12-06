// Состояние оболочки: открыто ли мобильное меню; игра, к которой прокрутить раздел «Игры».
import { create } from 'zustand';

interface Ui {
  navOpen: boolean;
  /** Не закрывать меню при следующей смене адреса (выбор игрока из открытого меню). */
  keepNav: boolean;
  /** Id игры для прокрутки после перехода в «Игры» (views/games/focus.ts), забирается один раз. */
  focusGame: string | null;
  setNav: (o: boolean) => void;
}

export const useUi = create<Ui>()((set) => ({
  navOpen: false,
  keepNav: false,
  focusGame: null,
  setNav: (navOpen) => set({ navOpen }),
}));
