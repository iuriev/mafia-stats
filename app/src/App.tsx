// Корень приложения: загрузка данных, приватный модуль владельцу, язык документа, оболочка.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { applyDocLang, type Lang } from './i18n';
import { Shell } from './Shell';
import { boot, useData } from './stores/data';
import { loadPrivate } from './views/registry';

export function App() {
  const { i18n } = useTranslation();
  const owner = useData((s) => s.OWNER);
  useEffect(() => {
    void boot();
  }, []);
  useEffect(() => {
    if (owner) void loadPrivate();
  }, [owner]);
  useEffect(() => {
    applyDocLang((i18n.language === 'uk' ? 'uk' : 'ru') as Lang);
  }, [i18n.language]);
  return <Shell />;
}
