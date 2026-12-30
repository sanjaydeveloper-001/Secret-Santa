import { useState } from 'react';
import { api } from './api.js';
import { useAction } from './ui.jsx';
import santa from '../assets/Logo.png';

export default function AuthPage({ onSignIn }) {
  const [registering, setRegistering] = useState(false);
  const [busy, run] = useAction();

  const submit = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => onSignIn(await api(`/auth/${registering ? 'register' : 'login'}`, 'POST', body)));
  };

  return (
    <div className="home">
      <section className="hero">
        <div className="medallion"><img src={santa} alt="Santa Claus laughing" width="736" height="736" /></div>
        <h2>Draw names. Keep the secret.</h2>
        <p className="lead">Set up your gift exchange and everyone gets their match by email. Not even you, the organizer, can see who has whom.</p>
        <ol className="how">
          <li><b>Add your people</b><span>One at a time or a whole list.</span></li>
          <li><b>Draw names</b><span>One click matches everyone.</span></li>
          <li><b>Emails go out</b><span>Each person learns only their own.</span></li>
        </ol>
      </section>

      <section id="auth" className="card">
        <h2>{registering ? 'Create your organizer account' : 'Sign in to your workshop'}</h2>
        <form id="authForm" onSubmit={submit}>
          {registering && <label>Your name <input name="name" required maxLength={80} autoComplete="name" /></label>}
          <label>Email <input name="email" type="email" required autoComplete="email" /></label>
          <label>Password <input name="password" type="password" required minLength={registering ? 10 : undefined}
            autoComplete={registering ? 'new-password' : 'current-password'} /></label>
          {registering && <small className="help">Use at least 10 characters.</small>}
          <button id="authSubmit" className="big wide" disabled={busy}>{registering ? 'Create account' : 'Sign in'}</button>
        </form>
        <button id="authSwitch" className="link" onClick={() => setRegistering(!registering)}>
          {registering ? 'Have an account? Sign in' : 'New here? Create an account'}
        </button>
      </section>
    </div>
  );
}
