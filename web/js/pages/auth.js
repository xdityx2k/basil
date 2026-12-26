import { html, useState } from '../preact-htm.js';
import { S, be } from '../store.js';
import { Icon } from '../ui.js';

// Sign in, the very first account, joining from an invite, and choosing a new password.
export function Auth({ route }) {
  const [kind, token] = route.split('/'), mode = S.auth.first ? 'first' : kind === 'join' && token ? 'join' : kind === 'reset' && token ? 'reset' : 'in';
  const [f, set] = useState({ name: '', email: '', password: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const T = { first: ['Welcome to Basil', 'The first account is the super admin.', 'Create account'], join: ['Join Basil', 'Make your account.', 'Create account'], reset: ['Choose a new password', '', 'Save password'], in: ['Welcome back', '', 'Sign in'] }[mode];
  const send = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await be().call('POST', { first: '/api/setup', join: '/api/join', reset: '/api/reset', in: '/api/login' }[mode], { ...f, token }); location.hash = ''; location.reload(); }
    catch (x) { setErr(x.friendly || 'Basil can’t be reached. Try again.'); setBusy(false); }
  };
  const In = (k, label, type, auto) => html`<label class="lab">${label}<input class="inp" type=${type} autocomplete=${auto} required value=${f[k]} onInput=${(e) => set({ ...f, [k]: e.target.value })} /></label>`;
  return html`<main class="auth"><form onSubmit=${send}><${Icon} n="basil" s=${84} /><h1>${T[0]}</h1>${T[1] && html`<p class="mut">${T[1]}</p>`}
    ${(mode === 'first' || mode === 'join') && In('name', 'Name', 'text', 'name')}${mode !== 'reset' && In('email', 'Email', 'email', 'username')}${In('password', mode === 'in' ? 'Password' : 'Password, 10 characters or more', 'password', mode === 'in' ? 'current-password' : 'new-password')}
    ${err && html`<p class="red" role="alert">${err}</p>`}<button class="btn pri big" disabled=${busy}>${T[2]}</button>${mode === 'in' && html`<p class="mut">Forgot it, or new here? Ask a super admin for a link.</p>`}</form></main>`;
}
