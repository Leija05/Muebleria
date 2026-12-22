import { useEffect, useState } from 'react';
import { api } from './api';

export function useData(path) {
  const [state, set] = useState({ data: null, error: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    api(path).then((data) => alive && set({ data, error: '' })).catch((e) => alive && set({ data: null, error: e.message }));
    return () => { alive = false; };
  }, [path, version]);
  return { ...state, reload: () => setVersion((v) => v + 1) };
}

/** cols: [título, clave | función(fila)] */
export function Table({ cols, rows, empty = 'Sin registros' }) {
  if (!rows) return <p>Cargando…</p>;
  if (!rows.length) return <p>{empty}</p>;
  return (
    <table>
      <thead><tr>{cols.map(([t]) => <th key={t}>{t}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => (
        <tr key={row.id ?? i}>{cols.map(([t, c]) => <td key={t}>{typeof c === 'function' ? c(row) : row[c]}</td>)}</tr>
      ))}</tbody>
    </table>
  );
}

/** fields: [nombre, etiqueta, tipo | arreglo de opciones [valor, texto]] */
export function Form({ fields, initial = {}, submit = 'Guardar', onSubmit }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await onSubmit(values); setValues(initial); } catch (err) { setError(err.message); }
    setBusy(false);
  }
  return (
    <form className="row" onSubmit={send}>
      {fields.map(([name, label, type = 'text']) => {
        const set = (v) => setValues({ ...values, [name]: v });
        return (
          <label key={name}>{label}
            {Array.isArray(type) ? (
              <select value={values[name] ?? ''} onChange={(e) => set(e.target.value)}>
                <option value="">Elegir…</option>
                {type.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            ) : type === 'checkbox' ? (
              <input type="checkbox" checked={!!values[name]} onChange={(e) => set(e.target.checked)} />
            ) : (
              <input type={type} step={type === 'number' ? 'any' : undefined} value={values[name] ?? ''} onChange={(e) => set(e.target.value)} />
            )}
          </label>
        );
      })}
      <button disabled={busy}>{submit}</button>
      {error && <span className="error">{error}</span>}
    </form>
  );
}

export function ActionButton({ children, onClick, className }) {
  const [busy, setBusy] = useState(false);
  return <button className={className} disabled={busy} onClick={async () => {
    setBusy(true);
    try { await onClick(); } catch (e) { alert(e.message); }
    setBusy(false);
  }}>{children}</button>;
}
