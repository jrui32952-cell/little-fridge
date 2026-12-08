import { FOOD_TYPES, LOCATIONS, UNITS, TYPE_LABELS, quantityLabel } from './options.js';
const access = await (window.fridgeAuthReady || Promise.resolve(null));
const $ = selector => document.querySelector(selector);
const form = $('#food-form');
const fields = [...form.querySelectorAll('input, select')];
const byName = Object.fromEntries(fields.map(field => [field.name, field]));
const formStatus = $('#form-status'), listStatus = $('#list-status');
const list = $('#food-list'), panel = $('#inventory-panel'), dialog = $('#delete-dialog');
let items = [], loaded = false, selectedType = '', editingId = null, busy = false, pendingDelete = null;
let returnFocus = null, formBaseline = "", inventoryScroll = 0;
const formSnapshot = () => JSON.stringify(fields.map(field => field.value));

function status(element, message = '', error = false) {
  element.textContent = message;
  element.dataset.error = String(error);
}
function setBusy(value) {
  busy = value;
  form.setAttribute('aria-busy', String(value));
  $('#save-food').textContent = value ? 'Please wait…' : editingId !== null ? 'Save changes' : 'Save food';
  $('#refresh-list').textContent = value ? 'Please wait…' : 'Refresh';
  panel.setAttribute('aria-busy', String(value));
  for (const control of document.querySelectorAll('button, input, select')) control.disabled = value;
}
async function api(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    if (!access) throw new Error('Sign in to access your household.');
    const headers = { ...options.headers, ...await access.headers() };
    const response = await fetch(url, { ...options, headers, signal: controller.signal, cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || 'The request could not be completed. Please try again.');
    if (data === null) throw new Error('Unexpected server response. Please try again.');
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The request took too long. Check your connection and try again.');
    if (error instanceof TypeError) throw new Error('Unable to reach the server. Check your connection and try again.');
    throw error;
  } finally { clearTimeout(timer); }
}
function showView(view) {
  if (!access) return;
  $('#inventory-view').hidden = view !== 'inventory';
  $('#form-view').hidden = view !== 'form';
  document.body.dataset.view = view;
  (view === 'form' ? $('#form-heading') : $('#inventory-heading')).focus();
  window.scrollTo(0, 0);
}
function validate(field) {
  field.setCustomValidity('');
  if (field.name === 'name' && !field.value.trim()) field.setCustomValidity('Enter a food name.');
  if (field.name === 'quantity' && (!field.value || !Number.isInteger(Number(field.value)) || Number(field.value) < 1 || Number(field.value) > 999)) field.setCustomValidity('Enter a whole number from 1 to 999.');
  if (field.tagName === 'SELECT' && !field.value) field.setCustomValidity(`Choose a ${field.name === 'food_type' ? 'food type' : field.name === 'location' ? 'storage location' : 'unit'}.`);
  const valid = field.checkValidity();
  document.getElementById(`${field.id}-error`).textContent = valid ? '' : field.validationMessage;
  field.toggleAttribute('aria-invalid', !valid);
  if (!valid) field.setAttribute('aria-invalid', 'true');
  return valid;
}
function clearForm() {
  editingId = null;
  form.reset();
  $('#form-heading').textContent = 'Add food';
  $('#form-copy').textContent = 'Record one food at a time.';
  $('#save-food').textContent = 'Save food';
  $('#editing-context').hidden = true;
  status(formStatus);
  for (const field of fields) {
    field.setCustomValidity(''); field.removeAttribute('aria-invalid');
    document.getElementById(`${field.id}-error`).textContent = '';
  }
}
function addFood(trigger) {
  if (busy) return;
  returnFocus = trigger; inventoryScroll = window.scrollY;
  clearForm(); formBaseline = formSnapshot(); showView('form');
}
function editFood(item, trigger) {
  if (busy) return;
  returnFocus = trigger; inventoryScroll = window.scrollY;
  clearForm(); editingId = item._id;
  byName.name.value = item.name;
  byName.quantity.value = item.quantity;
  byName.food_type.value = FOOD_TYPES.includes(item.food_type) ? item.food_type : '';
  byName.unit.value = UNITS.includes(item.unit) ? item.unit : '';
  byName.location.value = LOCATIONS.includes(item.location) ? item.location : '';
  $('#form-heading').textContent = 'Edit food';
  $('#form-copy').textContent = 'Update this saved item.';
  $('#save-food').textContent = 'Save changes';
  $('#editing-context').textContent = `Editing ${item.name}`;
  $('#editing-context').hidden = false;
  if (!item.food_type || !item.unit || !item.location) status(formStatus, 'This earlier record has missing details. Choose its type, unit and location before saving.');
  formBaseline = formSnapshot();
  showView('form');
}
function cancelForm() {
  if (busy) return false;
  if (!$('#form-view').hidden && formSnapshot() !== formBaseline && !window.confirm('Discard your unsaved changes?')) return false;
  const focus = returnFocus;
  clearForm(); showView('inventory');
  if (focus?.isConnected) focus.focus({ preventScroll: true });
  window.scrollTo(0, inventoryScroll);
  return true;
}
function clearFilters() {
  selectedType = ''; $('#location-filter').value = '';
  updateFilterButtons(); render();
}
function updateFilterButtons() {
  for (const button of $('#type-filters').children) button.setAttribute('aria-pressed', String(button.dataset.type === selectedType));
}
function render() {
  const location = $('#location-filter').value;
  const filtered = items.filter(item => (!selectedType || item.food_type === selectedType) && (!location || item.location === location));
  const fragment = document.createDocumentFragment();
  for (const item of filtered) {
    const node = $('#food-template').content.cloneNode(true);
    node.querySelector('.food-name').textContent = item.name;
    node.querySelector('.food-meta').textContent = `${TYPE_LABELS[item.food_type] || 'Type not recorded'} · ${LOCATIONS.includes(item.location) ? item.location : 'Location not recorded'}`;
    node.querySelector('.food-quantity').textContent = quantityLabel(item.quantity, item.unit);
    const type = FOOD_TYPES.includes(item.food_type) ? item.food_type : 'Other';
    node.querySelector('use').setAttribute('href', `/assets/food-icons.svg#${type}`);
    const edit = node.querySelector('.edit-item'), remove = node.querySelector('.remove-item');
    edit.setAttribute('aria-label', `Edit ${item.name}`); remove.setAttribute('aria-label', `Remove ${item.name}`);
    edit.disabled = remove.disabled = busy;
    remove.hidden = access?.role !== 'admin';
    edit.addEventListener('click', () => editFood(item, edit));
    remove.addEventListener('click', () => {
      if (busy) return;
      pendingDelete = { item, trigger: remove };
      $('#delete-description').textContent = `Remove “${item.name}” from this household inventory? This cannot be undone.`;
      dialog.showModal(); $('#cancel-delete').focus();
    });
    fragment.append(node);
  }
  list.replaceChildren(fragment);
  $('#food-count').textContent = !loaded ? 'Unavailable' : selectedType || location ? `${filtered.length} of ${items.length}` : `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  $('#empty-state').hidden = !loaded || items.length !== 0;
  $('#no-results').hidden = !loaded || items.length === 0 || filtered.length !== 0;
}
async function loadItems() {
  status(listStatus, 'Loading your food…');
  try {
    const data = await api('/api/fridge-items');
    if (!Array.isArray(data) || data.some(item => !item || typeof item._id !== 'string' || typeof item.name !== 'string' || !Number.isInteger(item.quantity))) throw new Error('Unexpected inventory response. Please try again.');
    items = data; loaded = true; render(); status(listStatus); return true;
  } catch (error) {
    items = []; loaded = false; render();
    status(listStatus, `${error.message} Use Refresh to reload the list.`, true); return false;
  }
}
for (const type of ['', ...FOOD_TYPES]) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'chip'; button.dataset.type = type;
  button.textContent = type ? TYPE_LABELS[type] : 'All';
  button.setAttribute('aria-pressed', String(type === ''));
  button.addEventListener('click', () => { selectedType = type; updateFilterButtons(); render(); });
  $('#type-filters').append(button);
}
$('#location-filter').addEventListener('change', render);
$('#clear-filters').addEventListener('click', clearFilters);
for (const field of fields) {
  field.addEventListener('input', () => validate(field));
  field.addEventListener('change', () => validate(field));
  field.addEventListener('blur', () => validate(field));
}
$('#add-food').addEventListener('click', event => addFood(event.currentTarget));
$('#empty-add').addEventListener('click', event => addFood(event.currentTarget));
$('#back-to-inventory').addEventListener('click', cancelForm);
$('#cancel-edit').addEventListener('click', cancelForm);
$('#home').addEventListener('click', () => { if (!busy && cancelForm()) clearFilters(); });
$('#refresh-list').addEventListener('click', async () => {
  if (busy) return; setBusy(true); await loadItems(); setBusy(false);
});
form.addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  const valid = fields.map(validate);
  if (valid.includes(false)) { fields[valid.indexOf(false)].focus(); return; }
  const body = { name: byName.name.value.trim(), quantity: Number(byName.quantity.value), food_type: byName.food_type.value, unit: byName.unit.value, location: byName.location.value };
  const updating = editingId !== null;
  const url = updating ? `/api/fridge-item?id=${encodeURIComponent(editingId)}` : '/api/fridge-item';
  setBusy(true); status(formStatus, 'Saving food…');
  try {
    await api(url, { method: updating ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    clearForm(); clearFilters();
    const refreshed = await loadItems();
    showView('inventory');
    status(listStatus, refreshed ? (updating ? 'Food updated.' : 'Food saved to the inventory.') : 'Food saved, but the list could not be reloaded. Use Refresh; do not add it again.', !refreshed);
  } catch (error) {
    status(formStatus, `${error.message} Your input has been kept. If a save may have reached the server, return to the inventory and refresh before retrying to avoid a duplicate.`, true);
  } finally { setBusy(false); }
});
$('#cancel-delete').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { const trigger = pendingDelete?.trigger; pendingDelete = null; if (trigger?.isConnected && !busy) trigger.focus(); });
$('#confirm-delete').addEventListener('click', async () => {
  const target = pendingDelete; if (!target || busy) return;
  setBusy(true); dialog.close(); status(listStatus, 'Removing food…');
  try {
    await api(`/api/fridge-item?id=${encodeURIComponent(target.item._id)}`, { method: 'DELETE' });
    const refreshed = await loadItems();
    status(listStatus, refreshed ? 'Food removed.' : 'Food removed, but the list could not be reloaded. Use Refresh.', !refreshed);
  } catch (error) { status(listStatus, error.message, true); }
  finally { setBusy(false); $('#inventory-heading').focus(); }
});
setBusy(true);
if (access) await loadItems();
setBusy(false);
