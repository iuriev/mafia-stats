// Общие стили — первыми, до компонентов: CSS Modules статически подключённых компонентов должны встать после них.
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/ui.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { langReady } from './i18n';

// При сохранённом «Укр» сначала дожидаемся словаря (его чанк уже качается: см. предзагрузку в index.html),
// чтобы первый кадр был сразу украинским, без мигания русского.
void langReady.then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
