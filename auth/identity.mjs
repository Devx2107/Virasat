/** Verify an access token with Supabase Auth before trusting its user ID. */
export async function verifyIdentity({ authorization, supabaseUrl, publishableKey, fetchImpl = fetch }) {
  const match = /^Bearer ([^\s]+)$/i.exec(authorization || '');
  if (!match) return null;
  if (!supabaseUrl || !publishableKey) throw new Error('Supabase authentication is not configured.');

  const url = new URL('/auth/v1/user', supabaseUrl);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('Supabase authentication requires HTTPS.');
  }
  const response = await fetchImpl(url, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${match[1]}` },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('Supabase Auth is unavailable.');
  const user = await response.json();
  if (typeof user.id !== 'string' || !user.id) return null;
  return { id: user.id, email: typeof user.email === 'string' ? user.email : '' };
}
