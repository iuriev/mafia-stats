// Оболочка: боковое меню, шапка, раздел по адресу, диалог входа, классы body.
import { Suspense, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginDialog, logout, type LoginHandle } from './components/LoginDialog';
import { Toc, TocProvider } from './components/Panel';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { UpdateBanner } from './components/UpdateBanner';
import { useRoute, useRouteEffects } from './hooks/useRoute';
import { isPriv } from './lib/route';
import { useData } from './stores/data';
import { useUi } from './stores/ui';
import { useRegistry } from './views/registry';

function Loading() {
  const { t } = useTranslation();
  const { status, got, total } = useData();
  if (status === 'error') return <div className="loading">{t('Не удалось загрузить данные. Обнови страницу.')}</div>;
  const kb = got ? ` ${Math.round(got / 1024)} ${t('КБ')}${total ? ` ${t('из')} ${Math.round(total / 1024)}` : ''}` : '';
  return (
    <div className="loading" id="ld">
      {t('Загружаю данные…')}
      {kb}
    </div>
  );
}

function View() {
  const { t } = useTranslation();
  const r = useRoute();
  const views = useRegistry((s) => s.views);
  const status = useData((s) => s.status);
  if (status !== 'ready') return <Loading />;
  if (r.waiting) return <div className="loading">{t('Проверяю доступ…')}</div>;
  const V = views[r.tab];
  if (!V) return <div className="empty">{t('Раздел переносится')}</div>;
  return (
    <TocProvider key={r.tab + '|' + r.meCode}>
      <Toc />
      <ErrorBoundary key={r.tab}>
        <Suspense fallback={<div className="loading">{t('Загружаю данные…')}</div>}>
          <V arg={r.arg} />
        </Suspense>
      </ErrorBoundary>
    </TocProvider>
  );
}

export function Shell() {
  const r = useRoute();
  useRouteEffects(r);
  const owner = useData((s) => s.OWNER);
  const navOpen = useUi((s) => s.navOpen);
  const login = useRef<LoginHandle>(null);

  useEffect(() => {
    const b = document.body.classList;
    b.toggle('inclub', r.tab === 'club');
    b.toggle('inpriv', isPriv(r.tab));
  }, [r.tab]);
  useEffect(() => {
    document.body.classList.toggle('navopen', navOpen);
  }, [navOpen]);

  return (
    <>
      <div className="app">
        <Sidebar onAuth={() => (owner ? void logout() : login.current?.open())} />
        <div>
          <Topbar />
          <main>
            <div className="wrap" id="view">
              <View />
            </div>
          </main>
        </div>
      </div>
      <LoginDialog ref={login} />
      <UpdateBanner />
    </>
  );
}
