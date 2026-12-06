// Вход владельца: <dialog>, POST /api/login, после успеха — перезагрузка страницы.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface LoginHandle {
  open: () => void;
}

export const LoginDialog = forwardRef<LoginHandle>(function LoginDialog(_, ref) {
  const { t } = useTranslation();
  const dlg = useRef<HTMLDialogElement>(null);
  const pw = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useImperativeHandle(ref, () => ({
    open: () => {
      setErr('');
      if (pw.current) pw.current.value = '';
      dlg.current?.showModal();
      pw.current?.focus();
    },
  }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: pw.current?.value ?? '' }),
      });
      if (r.ok) {
        location.reload();
        return;
      }
      setErr(r.status === 401 ? 'Неверный пароль' : 'Не удалось войти — попробуй позже.');
    } catch {
      setErr('Не удалось войти — попробуй позже.');
    }
    setBusy(false);
    pw.current?.select();
  };
  return (
    <dialog id="loginDlg" ref={dlg} aria-labelledby="loginTitle">
      <form id="loginForm" onSubmit={(e) => void submit(e)}>
        <h2 id="loginTitle" style={{ margin: '0 0 6px' }}>
          {t('Вход')}
        </h2>
        <p className="mut" style={{ margin: '0 0 14px', fontSize: 14 }}>
          {t('Вход только для владельца страницы.')}
        </p>
        <label className="flabel" htmlFor="lpw">
          {t('Пароль')}
        </label>
        <input type="password" id="lpw" ref={pw} autoComplete="current-password" required />
        <p id="lerr" role="alert" style={{ color: 'var(--red)', fontSize: 14, minHeight: '1.2em', margin: '8px 0' }}>
          {err ? t(err) : ''}
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" id="lcancel" onClick={() => dlg.current?.close()}>
            {t('Отмена')}
          </button>
          <button type="submit" className="btn" id="lgo" disabled={busy}>
            {t('Войти')}
          </button>
        </div>
      </form>
    </dialog>
  );
});

/** Выход: POST /api/logout и перезагрузка. */
export async function logout(): Promise<void> {
  try {
    await fetch('/api/logout', { method: 'POST' });
  } catch {
    /* всё равно перезагрузить */
  }
  location.reload();
}
