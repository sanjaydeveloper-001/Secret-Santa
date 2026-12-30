import { useState } from 'react';
import { api } from './api.js';
import { useAction } from './ui.jsx';

export default function AuthPage({ onSignIn }) {
  const [registering, setRegistering] = useState(false);
  const [busy, run] = useAction();

  const submit = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => onSignIn(await api(`/auth/${registering ? 'register' : 'login'}`, 'POST', body)));
  };

  return (
    <section id="auth" className="card narrow">
      <h2>{registering ? 'Create your organizer account' : 'Sign in to your workshop'}</h2>
      <form id="authForm" onSubmit={submit}>
        {registering && <label>Your name <input name="name" required maxLength={80} autoComplete="name" /></label>}
        <label>Email <input name="email" type="email" required autoComplete="email" /></label>
        <label>Password <input name="password" type="password" required minLength={registering ? 10 : undefined}
          autoComplete={registering ? 'new-password' : 'current-password'} /></label>
        <button id="authSubmit" disabled={busy}>{registering ? 'Create account' : 'Sign in'}</button>
      </form>
      <button id="authSwitch" className="link" onClick={() => setRegistering(!registering)}>
        {registering ? 'Have an account? Sign in' : 'New here? Create an account'}
      </button>
    </section>
  );
}
