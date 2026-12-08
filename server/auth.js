import { createRemoteJWKSet, jwtVerify } from 'jose';

export function publicAuthConfig(env = process.env) {
  const domain = env.AUTH0_DOMAIN;
  const clientId = env.AUTH0_CLIENT_ID;
  const audience = env.AUTH0_AUDIENCE;
  if (!domain || !/^[a-z0-9.-]+\.auth0\.com$/i.test(domain) || !clientId || !audience) throw new Error('Authentication configuration unavailable.');
  return { domain, clientId, audience };
}

export function createAuthenticator(config, keySet) {
  const issuer = `https://${config.domain}/`;
  const keys = keySet || createRemoteJWKSet(new URL('.well-known/jwks.json', issuer));
  return async request => {
    const match = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') || '');
    if (!match) return null;
    try {
      const { payload } = await jwtVerify(match[1], keys, { issuer, audience: config.audience, algorithms: ['RS256'], requiredClaims: ['sub', 'exp'] });
      if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.endsWith('@clients') || (payload.azp ?? payload.client_id) !== config.clientId) return null;
      return { sub: payload.sub };
    } catch { return null; }
  };
}

let configured;
export async function authenticate(request) {
  // Reject anonymous requests before configuration, JWKS or database access.
  if (!/^Bearer \S+$/i.test(request.headers.get('authorization') || '')) return null;
  try { configured ||= createAuthenticator(publicAuthConfig()); return await configured(request); }
  catch { return null; }
}
