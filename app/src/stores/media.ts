// Мобильная раскладка (ширина до 900 px, как MOB в старом коде) как zustand-стор: слушает matchMedia.
import { create } from 'zustand';

export const MOBILE_QUERY = '(max-width:900px)';

const mql = typeof matchMedia === 'function' ? matchMedia(MOBILE_QUERY) : null;

interface MediaStore {
  /** Ширина окна попадает в MOBILE_QUERY. */
  mobile: boolean;
}

export const useMedia = create<MediaStore>()(() => ({ mobile: mql?.matches ?? false }));

mql?.addEventListener('change', () => useMedia.setState({ mobile: mql.matches }));
