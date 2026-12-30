import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from './api.js';
import { useAction, useUi } from './ui.jsx';
import GameView from './GameView.jsx';

export default function Workshop() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { toast } = useUi();
  const [games, setGames] = useState(null);
  const [busy, run] = useAction();

  useEffect(() => { run(async () => setGames((await api('/games')).games)); }, [run]);

  useEffect(() => {
    if (!gameId && games?.length) navigate(`/games/${games[0].id}`, { replace: true });
  }, [gameId, games, navigate]);

  const update = useCallback((game) => setGames((all) => all?.map((g) => (g.id === game.id ? game : g))), []);

  const create = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(async () => {
      const { game } = await api('/games', 'POST', { name: form.elements.name.value });
      form.reset();
      setGames((all) => [game, ...(all || [])]);
      navigate(`/games/${game.id}`);
      toast('Game created');
    });
  };

  const game = games?.find((g) => g.id === gameId);
  return (
    <div id="workshop">
      <aside className="card">
        <h2>Your games</h2>
        <form id="gameForm" className="row" onSubmit={create}>
          <input name="name" required maxLength={100} placeholder="Office party 2027" aria-label="Game name" />
          <button disabled={busy}>Create game</button>
        </form>
        <ul id="games">
          {games?.map((g) => (
            <li key={g.id}>
              <button aria-current={g.id === gameId} onClick={() => navigate(`/games/${g.id}`)}>{g.name}<small>{g.status}</small></button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="card">
        {game ? <GameView key={game.id} game={game} onChange={update} />
          : <p>Create or choose a game to start adding people.</p>}
      </section>
    </div>
  );
}
