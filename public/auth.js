const $ = selector => document.querySelector(selector);
const hidePrivate = () => { $('#inventory-view').hidden = true; $('#form-view').hidden = true; for (const s of document.querySelectorAll('main>section')) if (s.id !== 'auth-view') s.hidden=true; };
hidePrivate();
window.fridgeAuthReady = (async () => {
  // Only the separate localhost preview server injects this marker.
  // Production APIs still verify every request independently.
  if (document.body.dataset.preview === 'true') {
    $('#auth-view').hidden = true; $('#inventory-view').hidden = false;
    return { role: 'admin', headers: async () => ({}) };
  }
  try {
    const configResponse = await fetch('/api/auth-config', { cache: 'no-store' });
    if (!configResponse.ok) throw new Error();
    const config = await configResponse.json();
    const client = await window.auth0.createAuth0Client({ domain: config.domain, clientId: config.clientId, cacheLocation: 'memory', authorizationParams: { audience: config.audience, redirect_uri: location.origin } });
    $('#sign-in').onclick = async () => {
      try { await client.loginWithRedirect(); }
      catch { $('#auth-status').textContent = 'Unable to start login. Please try again.'; }
    };
    const query = new URLSearchParams(location.search);
    if (query.has('error')) {
      history.replaceState({}, '', location.pathname);
      $('#auth-status').textContent = 'Login was not completed. Please try again.';
      return null;
    }
    if (query.has('code') && query.has('state')) {
      try { await client.handleRedirectCallback(); }
      finally { history.replaceState({}, '', location.pathname); }
    }
    $('#sign-in').disabled = false;
    if (!await client.isAuthenticated()) { $('#auth-status').textContent = 'Sign in to open your household inventory.'; return null; }
    for (const button of document.querySelectorAll('.sign-out')) button.onclick = () => { hidePrivate(); return client.logout({ logoutParams: { returnTo: location.origin } }); };
    async function bearer() { return { Authorization: `Bearer ${await client.getTokenSilently()}` }; }
    async function getHomes(method = 'GET') {
      const response = await fetch('/api/session', { method, headers: await bearer(), cache: 'no-store' });
      if (!response.ok) throw new Error();
      return (await response.json()).households;
    }
    const homes = await getHomes();
    if (!homes.length) {
      $('#sign-in').hidden = true; $('#create-household').hidden = false;
      $('#auth-logout').hidden = false;
      $('#auth-status').textContent = 'Create a new household to begin. Your inventory starts empty.';
      $('#create-household').onclick = async () => {
        $('#create-household').disabled = true;
        try { await getHomes('POST'); location.replace(location.origin); }
        catch { $('#auth-status').textContent = 'Unable to create the household. Please retry.'; $('#create-household').disabled = false; }
      };
      return null;
    }
    const previous = localStorage.getItem('fridge-household');
    const home = homes.find(item => item.id === previous) || homes[0];
    const select = $('#household-select');
    for (const item of homes) select.add(new Option(item.name, item.id));
    select.value = home.id;
    select.onchange = () => { localStorage.setItem('fridge-household', select.value); location.reload(); };
    $('#account-role').textContent = home.role === 'admin' ? 'Administrator' : 'Caregiver';
    $('#account-bar').hidden = false; $('#auth-view').hidden = true;
    $('#inventory-view').hidden = false;
    return { role: home.role, headers: async () => ({ ...await bearer(), 'X-Household-ID': home.id }) };
  } catch {
    hidePrivate();
    $('#auth-status').textContent = 'Unable to complete login or load household access. Refresh to try again.';
    return null;
  }
})();
