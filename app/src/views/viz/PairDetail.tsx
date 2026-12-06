// Подробности пары «я и выбранный игрок» под картой (старый pairDetail()).
import { useTranslation } from 'react-i18next';
import { gameTitle } from '../../components/bits';
import { fd, pct, RN } from '../../lib/format';
import { name } from '../../lib/players';
import { pairDetail } from '../../lib/stats/viz';
import type { MyGame, PlayerKey, RawData } from '../../lib/types';

export function PairDetail({ D, M, me, k, onClose }: { D: RawData; M: MyGame[]; me: PlayerKey; k: PlayerKey; onClose: () => void }) {
  const { t } = useTranslation();
  const P = pairDetail(M, k);
  if (!P) return null;
  const role = (r: keyof typeof RN) => t(RN[r]).toLowerCase();
  return (
    <div className="summary" id="pdet">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{t('{{a}} и {{b}}', { a: name(D, me), b: name(D, k) })}</h2>
        <button type="button" className="btn ghost sm" id="pdetClose" onClick={onClose}>
          {t('Закрыть')}
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Ситуация')}</th>
              <th>{t('Игр')}</th>
              <th>{t('Мои победы')}</th>
              <th>%</th>
            </tr>
          </thead>
          <tbody>
            {P.rows.map((r) => (
              <tr key={r.label}>
                <td>{t(r.label)}</td>
                <td>{r.n}</td>
                <td>{r.n ? r.w : '—'}</td>
                <td>
                  <b>{r.n ? pct(r.w, r.n) : '—'}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 12 }}>
        {t('Он доном убил меня первым:')} <b>{P.hk}</b> {t('раз', { count: P.hk })}. {t('Я доном убил его первым:')} <b>{P.ik}</b> {t('раз', { count: P.ik })}.
      </p>
      <p className="mut" style={{ margin: 0 }}>
        {t('Последние игры (моя роль / его роль):')}{' '}
        {P.last.map(({ g, his }, i) => (
          <span key={g.id}>
            {i > 0 && ' '}
            <span className="src" title={gameTitle(t, g)}>
              {`${fd(g.date)} · ${role(g.role)} / ${role(his)} · ${g.won ? t('победа') : t('поражение')}`}
            </span>
          </span>
        ))}
      </p>
    </div>
  );
}
