import { publicAuthConfig } from '../../server/auth.js';
export default function () {
  try { return Response.json(publicAuthConfig(), { headers: { 'Cache-Control': 'no-store' } }); }
  catch { return Response.json({ error: 'Login is temporarily unavailable.' }, { status: 503 }); }
}
export const config = { path: '/api/auth-config' };
