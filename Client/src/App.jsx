import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { setUnauthorizedHandler } from './api.js';
import { Snow } from './Festive.jsx';
import santa from '../assets/Logo.png';
import AuthPage from './AuthPage.jsx';
import Workshop from './Workshop.jsx';

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => sessionStorage.getItem('token') && sessionStorage.getItem('who'));
  const [snow, setSnow] = useState(() => (localStorage.getItem('snow')
    ?? (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on')) === 'on');

  const signIn = ({ token, organizer }) => {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('who', organizer.name);
    setUser(organizer.name);
    navigate('/', { replace: true });
  };
  const signOut = useCallback(() => {
    sessionStorage.clear();
    setUser(null);
  }, []);
  // Set during render so it is ready before any child makes a request.
  setUnauthorizedHandler(signOut);
  useEffect(() => localStorage.setItem('snow', snow ? 'on' : 'off'), [snow]);

  const workshop = user ? <Workshop /> : <Navigate to="/login" replace />;
  return (
    <>
      <Snow on={snow} />
      <header>
        <h1 className="brand"><img src={santa} alt="" />Secret Santa</h1>
        <nav>
          {user && <span className="who">{user}</span>}
          <button id="snowBtn" className="ghost" aria-pressed={snow} onClick={() => setSnow(!snow)}>Snow: {snow ? 'on' : 'off'}</button>
          {user && <button id="logout" className="ghost" onClick={signOut}>Sign out</button>}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage onSignIn={signIn} />} />
          <Route path="/" element={workshop} />
          <Route path="/games/:gameId" element={workshop} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer>
        <p>Made with <span role="img" aria-label="love">❤️</span> by <strong>Joseph Sanjay</strong></p>
      </footer>
    </>
  );
}
