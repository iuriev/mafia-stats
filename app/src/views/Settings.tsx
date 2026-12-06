// «Настройки» (только мобильный): источник, язык, период.
import { useTranslation } from 'react-i18next';
import { FilterGroups } from '../components/Filters';

export default function Settings() {
  const { t } = useTranslation();
  return (
    <div className="pan setpan">
      <div className="setbox" id="setBox">
        <FilterGroups />
      </div>
      <p className="note">{t('Настройки запоминаются на этом устройстве.')}</p>
    </div>
  );
}
