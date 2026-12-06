// Мобильная раскладка: обёртка над стором stores/media.ts.
import { useMedia } from '../stores/media';

export { MOBILE_QUERY } from '../stores/media';

export function useIsMobile(): boolean {
  return useMedia((s) => s.mobile);
}
