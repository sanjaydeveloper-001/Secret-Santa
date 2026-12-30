import { useState } from 'react';
import { api } from './api.js';
import { useAction, useUi } from './ui.jsx';

const GENDERS = ['Female', 'Male', 'Other'];

function parseLines(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Type at least one line first.');
  return lines.map((line, i) => {
    const [name, email, gender = '', extra] = line.split(',').map((s) => s.trim());
    const match = GENDERS.find((g) => g.toLowerCase() === gender.toLowerCase());
    if (!name || !email || !match || extra !== undefined) throw new Error(`Line ${i + 1} should be: name, email, gender`);
    return { name, email, gender: match };
  });
}

export default function PeopleEditor({ base, editing, onDone, onSaved }) {
  const { toast } = useUi();
  const [bulk, setBulk] = useState('');
  const [busy, run] = useAction();

  const save = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const person = Object.fromEntries(new FormData(form));
    run(async () => {
      await api(`${base}/participants${editing ? `/${editing.id}` : ''}`, editing ? 'PATCH' : 'POST', person);
      toast(editing ? 'Changes saved' : `${person.name} added`);
      form.reset();
      onDone();
      await onSaved();
    });
  };
  const addAll = () => run(async () => {
    const participants = parseLines(bulk);
    await api(`${base}/participants`, 'POST', { participants });
    setBulk('');
    toast(`Added ${participants.length}`);
    await onSaved();
  });

  return (
    <div id="editor" className="panel">
      <h3>{editing ? `Edit ${editing.name}` : 'Add a person'}</h3>
      {/* The key refills the form when a different person is chosen. */}
      <form id="personForm" className="grid" key={editing?.id ?? 'new'} onSubmit={save}>
        <input name="name" required maxLength={80} placeholder="Name" aria-label="Name" defaultValue={editing?.name} autoFocus={!!editing} />
        <input name="email" type="email" required placeholder="Email" aria-label="Email" defaultValue={editing?.email} />
        <select name="gender" aria-label="Gender" defaultValue={editing?.gender}>
          {GENDERS.map((g) => <option key={g}>{g}</option>)}
        </select>
        <button id="personSubmit" disabled={busy}>{editing ? 'Save changes' : 'Add person'}</button>
        {editing && <button type="button" className="secondary" onClick={onDone}>Cancel</button>}
      </form>
      <details>
        <summary>Add many at once</summary>
        <p>One person per line: name, email, gender (Female, Male or Other).</p>
        <textarea id="bulk" rows={5} aria-label="People list" placeholder="Priya, priya@example.com, Female" value={bulk} onChange={(e) => setBulk(e.target.value)} />
        <button id="bulkAdd" disabled={busy} onClick={addAll}>Add all</button>
      </details>
    </div>
  );
}
