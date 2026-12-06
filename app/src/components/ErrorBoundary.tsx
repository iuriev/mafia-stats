// Ошибка при отрисовке: вместо белого экрана — сообщение и кнопка перезагрузки; ошибка уходит в /api/err (lib/errlog).
// Корневая — в main.tsx; у раздела — в Shell (key = вкладка: при переходе на другую вкладку сбрасывается).
import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { reportError } from '../lib/errlog';

function Fallback() {
  const { t } = useTranslation();
  return (
    <div className="empty" role="alert">
      <p>{t('Что-то пошло не так. Попробуй перезагрузить страницу.')}</p>
      <button type="button" className="btn sm" onClick={() => location.reload()}>
        {t('Перезагрузить')}
      </button>
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    reportError(error);
  }

  override render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}
