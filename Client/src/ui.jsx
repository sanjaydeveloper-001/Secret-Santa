import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const Ui = createContext(null);
export const useUi = () => useContext(Ui);

// Toast messages and the confirmation dialog, shared by every page.
export function UiProvider({ children }) {
  const [note, setNote] = useState(null);
  const [question, setQuestion] = useState(null);
  const dialog = useRef(null);

  const toast = useCallback((text, error = false) => setNote({ text, error }), []);
  const ask = useCallback((text, yes) => new Promise((done) => setQuestion({ text, yes, done })), []);
  const value = useMemo(() => ({ toast, ask }), [toast, ask]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), note.error ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    if (question && !dialog.current.open) {
      dialog.current.returnValue = 'no';
      dialog.current.showModal();
    }
  }, [question]);

  return (
    <Ui.Provider value={value}>
      {children}
      <dialog id="confirm" ref={dialog} onClose={() => { question?.done(dialog.current.returnValue === 'yes'); setQuestion(null); }}>
        <p>{question?.text}</p>
        <form method="dialog" className="row">
          <button value="no" className="secondary">Cancel</button>
          <button value="yes" id="confirmYes">{question?.yes}</button>
        </form>
      </dialog>
      <div id="toast" role="status" className={note?.error ? 'error' : ''}>{note?.text}</div>
    </Ui.Provider>
  );
}

// Runs one action at a time and shows any error.
export function useAction() {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (action) => {
    setBusy(true);
    try { await action(); } catch (err) { toast(err.message, true); }
    setBusy(false);
  }, [toast]);
  return [busy, run];
}
