const $ = selector => document.querySelector(selector);
const hidePrivate = () => { $('#account-bar').hidden = true; $('#inventory-view').hidden = true; $('#form-view').hidden = true; for (const s of document.querySelectorAll('main>section')) if (s.id !== 'auth-view') s.hidden=true; };
hidePrivate();
const inviteHash = /^#invite=([a-f\d]{64})$/i.exec(location.hash);
if (inviteHash) { sessionStorage.setItem('fridge-invitation', inviteHash[1]); history.replaceState({}, '', location.pathname + location.search); }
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
    $('#sign-in').disabled = false;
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
    const pendingInvitation = sessionStorage.getItem('fridge-invitation');
    const showJoin = () => { hidePrivate(); $('#auth-view').hidden = true; $('#join-view').hidden = false; $('#join-cancel').onclick = () => { sessionStorage.removeItem('fridge-invitation'); location.replace(location.origin); }; };
    if (!await client.isAuthenticated()) {
      $('#auth-status').textContent = 'Sign in to open your household inventory.';
      if (pendingInvitation) { showJoin(); $('#join-summary').textContent = 'Sign in to review this care space invitation.'; $('#join-sign-in').hidden = false; $('#join-sign-in').onclick = () => client.loginWithRedirect(); }
      return null;
    }
    for (const button of document.querySelectorAll('.sign-out')) button.onclick = () => { hidePrivate(); return client.logout({ logoutParams: { returnTo: location.origin } }); };
    async function bearer() { return { Authorization: `Bearer ${await client.getTokenSilently()}` }; }
    async function getHomes(method = 'GET') {
      const response = await fetch('/api/session', { method, headers: await bearer(), cache: 'no-store' });
      if (!response.ok) throw new Error();
      return (await response.json()).households;
    }
    if (pendingInvitation) {
      showJoin();
      async function invitation(action) {
        const response = await fetch('/api/invitation', { method: 'POST', headers: { ...await bearer(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: pendingInvitation, action, name: $('#join-name').value }), cache: 'no-store' });
        const data = await response.json(); if (!response.ok) throw Error(data.error || 'Unable to review invitation.'); return data;
      }
      try {
        const invite = await invitation('preview');
        $('#join-summary').textContent = 'Join ' + invite.name + ' as a caregiver. You can view, add and update food records.';
        $('#join-accept').hidden = false;
        $('#join-accept').onclick = async () => {
          $('#join-accept').disabled = true;
          try { const data = await invitation('accept'); localStorage.setItem('fridge-household', data.householdId); sessionStorage.removeItem('fridge-invitation'); location.replace(location.origin); }
          catch(e) { $('#join-status').textContent = e.message; $('#join-accept').disabled = false; }
        };
      } catch(e) { $('#join-status').textContent = e.message; }
      return null;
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
