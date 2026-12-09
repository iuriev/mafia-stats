// Общие стили — первыми, до компонентов: CSS Modules статически подключённых компонентов должны встать после них.
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/ui.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { langReady } from './i18n';
import { installChunkReload } from './lib/chunkReload';
import { installErrorReporting } from './lib/errlog';

// Ошибки JS у посетителей → /api/err (только в сборке: не в dev и не в тестах).
if (!import.meta.env.DEV) installErrorReporting();
// Не скачался чанк раздела (сеть, деплой) — одна автоматическая перезагрузка.
installChunkReload();

// При сохранённом «Укр» сначала дожидаемся словаря (его чанк уже качается: см. предзагрузку в index.html),
// чтобы первый кадр был сразу украинским, без мигания русского.
void langReady.then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  ),
);
