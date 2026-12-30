let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

const API_URL = import.meta.env.REACT_APP_API_URL || 'https://secretsantaapi.josan.tech';

export async function api(path, method = 'GET', body) {
  const token = sessionStorage.getItem('token');
  let res, json;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    json = await res.json();
  } catch {
    throw new Error('Cannot reach the server. Check that it is running, then try again.');
  }
  if (json.success) return json.data;
  if (res.status === 401 && !path.startsWith('/auth')) onUnauthorized();
  const details = (json.error?.details || []).map((d) => `${d.field}: ${d.message}`);
  throw new Error([json.error?.message || 'Request failed', ...details].join('\n'));
}
