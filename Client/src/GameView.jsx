import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useAction, useUi } from './ui.jsx';
import PeopleEditor from './PeopleEditor.jsx';

export default function GameView({ game, onChange }) {
  const { toast, ask } = useUi();
  const [data, setData] = useState({ people: [], emails: null });
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const timer = useRef(null);
  const latest = useRef(0);
  const polls = useRef(0);
  const base = `/games/${game.id}`;

  const reload = useCallback(async () => {
    clearTimeout(timer.current);
    const current = ++latest.current;
    const [status, list] = await Promise.all([api(`${base}/status`), api(`${base}/participants`)]);
    if (current !== latest.current) return;
    onChange(status.game);
    setData({ people: list.participants, emails: status.emails });
    // A retried email can still read "failed" for a moment, so look a few more times.
    const busySending = status.emails.pending + status.emails.sending > 0
      || (status.game.status === 'Started' && polls.current < 3);
    if (busySending && polls.current++ < 30) timer.current = setTimeout(() => run(reload), 4000);
  }, [base, onChange, run]);

  useEffect(() => {
    run(reload);
    return () => { latest.current++; clearTimeout(timer.current); };
  }, [reload, run]);

  const refresh = () => { polls.current = 0; return reload(); };
  const { people, emails } = data;
  const locked = ['Started', 'Completed'].includes(game.status);

  const remove = async (p) => {
    if (!(await ask(`Remove ${p.name} from this game?`, 'Remove'))) return;
    run(async () => {
      await api(`${base}/participants/${p.id}`, 'DELETE');
      if (editing?.id === p.id) setEditing(null);
      toast(`${p.name} removed`);
      await reload();
    });
  };
  const start = async () => {
    const small = people.length < 4 ? ' With fewer than 4 people, players can work out who has whom.' : '';
    if (!(await ask(`Draw names for ${people.length} people and email them? The list cannot be changed afterwards, so check every address.${small}`, 'Draw names'))) return;
    run(async () => {
      await api(`${base}/start`, 'POST');
      toast('Names drawn. Emails are on their way! 🎅');
      await refresh();
    });
  };
  const retry = (path) => run(async () => {
    const { queued } = await api(`${base}${path}`, 'POST');
    toast(queued ? `Retrying ${queued} email(s)` : 'Nothing can be retried yet. Emails still sending unlock after 10 minutes.');
    await refresh();
  });

  const hint = {
    Draft: 'Add at least 2 people to draw names.',
    Ready: `${people.length} people are ready. The list locks once you draw.`,
    Started: 'Names are drawn and the list is locked. Some emails are not sent yet.',
    Completed: 'All emails were accepted by the mail server. Merry Christmas! 🎄',
  }[game.status];

  const step = { Draft: 0, Ready: 1, Started: 2, Completed: 3 }[game.status];

  return (
    <>
      <div className="head"><h2>{game.name}</h2><span id="badge" className={`badge ${game.status}`}>{game.status}</span></div>
      <p className="hint">{hint}</p>
      <ol className="progress">
        {['Add people', 'Draw names', 'Emails sent'].map((label, i) => (
          <li key={label} className={i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>{label}</li>
        ))}
      </ol>
      {locked && emails && (
        <dl id="stats">
          {[['Sent', emails.sent], ['Sending', emails.sending], ['Waiting', emails.pending], ['Failed', emails.failed]].map(([label, n]) => (
            <div key={label} className={label === 'Failed' && n > 0 ? 'failed' : ''}><dt>{label}</dt><dd>{n}</dd></div>
          ))}
        </dl>
      )}
      {people.length > 0 && <h3>People ({people.length})</h3>}
      <ul id="people">
        {people.map((p) => (
          <li key={p.id}>
            <span className="avatar" aria-hidden="true">{p.name.trim().charAt(0).toUpperCase()}</span>
            <div className="info">
              <b>{p.name}</b>
              <small>{p.email}, {p.gender}</small>
              {locked && p.emailStatus && (
                <small className={p.emailStatus}>Email {p.emailStatus}{p.emailError && ` (${p.emailError})`}</small>
              )}
            </div>
            {!locked && <>
              <button className="secondary" onClick={() => setEditing(p)}>Edit</button>
              <button className="secondary" disabled={busy} onClick={() => remove(p)}>Remove</button>
            </>}
            {locked && p.emailStatus && p.emailStatus !== 'sent' && (
              <button disabled={busy} onClick={() => retry(`/participants/${p.id}/retry-email`)}>Retry</button>
            )}
          </li>
        ))}
      </ul>
      {!locked && <PeopleEditor base={base} editing={editing} onDone={() => setEditing(null)} onSaved={reload} />}
      <div className="actions">
        {!locked && <button id="start" className="big" disabled={busy || people.length < 2} onClick={start}>🎁 Draw names and send emails</button>}
        {game.status === 'Started' && <button disabled={busy} onClick={() => retry('/retry-emails')}>Retry unsent emails</button>}
        <button className="secondary" disabled={busy} onClick={() => run(refresh)}>Refresh</button>
      </div>
    </>
  );
}
