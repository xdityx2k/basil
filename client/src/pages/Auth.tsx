// Sign in, the very first account, joining from an invite, and choosing a new password.
import { useState, type FormEvent } from 'react';
import { friendly, get } from '../data/store.ts';
import { useRoute } from '../nav.ts';
import { Icon } from '../parts/icons.tsx';

const MODES = {
  first: { title: 'Welcome to Basil', text: 'The first account is the super admin.', button: 'Create account', url: '/api/setup' },
  join: { title: 'Join Basil', text: 'Make your account.', button: 'Create account', url: '/api/join' },
  reset: { title: 'Choose a new password', text: '', button: 'Save password', url: '/api/reset' },
  login: { title: 'Welcome back', text: '', button: 'Sign in', url: '/api/login' },
};

export default function Auth({ first }: { first: boolean }) {
  const { page, rest: token } = useRoute();
  const mode = first ? 'first' : token && (page === 'join' || page === 'reset') ? page : 'login';
  const { title, text, button, url } = MODES[mode];
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await get().backend.call!('POST', url, { ...form, token });
      history.replaceState(null, '', location.pathname);
      location.reload();
    } catch (x) {
      setError(friendly(x, 'Basil can’t be reached. Try again.'));
      setBusy(false);
    }
  };
  const field = (key: keyof typeof form, label: string, autoComplete: string, type = 'text') => (
    <label className="lab">
      {label}
      <input
        className="inp"
        type={type}
        autoComplete={autoComplete}
        required
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <div className="desk">
      <main className="auth">
        <form onSubmit={send}>
          <Icon name="basil" size={84} />
          <h1>{title}</h1>
          {text && <p className="mut">{text}</p>}
          {(mode === 'first' || mode === 'join') && field('name', 'Name', 'name')}
          {mode !== 'reset' && field('email', 'Email', 'username', 'email')}
          {mode === 'login'
            ? field('password', 'Password', 'current-password', 'password')
            : field('password', 'Password, 10 characters or more', 'new-password', 'password')}
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          <button className="btn pri big" disabled={busy}>
            {button}
          </button>
          {mode === 'login' && <p className="mut">Forgot it, or new here? Ask a super admin for a link.</p>}
        </form>
      </main>
    </div>
  );
}
