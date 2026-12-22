export const session = {
  get user() { return JSON.parse(localStorage.getItem('user') || 'null'); },
  save({ token, user }) { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); },
  clear() { localStorage.clear(); location.href = '/'; },
};

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') session.clear();
  if (!res.ok) throw new Error(data.error || 'No se pudo completar');
  return data;
}
export const mxn = (n) => Number(n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
// Las fechas solas (AAAA-MM-DD) se muestran tal cual; las que traen hora, en la zona del negocio.
export const day = (v) => {
  if (!v) return '';
  if (v.length === 10) return v.split('-').reverse().join('/');
  return new Date(v).toLocaleDateString('es-MX', { timeZone: 'America/Matamoros', day: '2-digit', month: '2-digit', year: 'numeric' });
};
