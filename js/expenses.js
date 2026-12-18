// File: expenses.js — biaya operasional, pembelian, dan persediaan barang
import { api } from './api.js';
import { $, esc, notify } from './state.js';

let expenseRequest = null, inventoryRequest = null, expenses = [], inventory = [], expenseShown = false, inventoryLoaded = false, inventoryShown = false;
const money = value => 'Rp ' + Number(value || 0).toLocaleString('id-ID');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function setDates() { document.querySelectorAll('#view-expenses input[type="date"]').forEach(input => { if (!input.value) input.value = today(); }); }
function fillItemSelects() {
  $('#inventoryNameOptions').innerHTML = inventory.filter(item => item.aktif !== false && String(item.aktif).toLowerCase() !== 'false').map(item => `<option value="${esc(item.nama)}"></option>`).join('');
  document.querySelectorAll('#inventoryUsageForm select[name="item_id"]').forEach(select => {
    const selected = select.value;
    select.innerHTML = '<option value="">Pilih barang</option>' + inventory.filter(item => item.aktif !== false && String(item.aktif).toLowerCase() !== 'false').map(item => `<option value="${esc(item.id)}">${esc(item.nama)} (stok ${Number(item.stok || 0)} ${esc(item.satuan)})</option>`).join('');
    if (inventory.some(item => String(item.id) === selected)) select.value = selected;
  });
  syncPurchaseItem();
}
function syncPurchaseItem() {
  const form = $('#inventoryPurchaseForm'), normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const name = normalize(form.elements.nama.value);
  const item = inventory.find(value => value.aktif !== false && String(value.aktif).toLowerCase() !== 'false' && normalize(value.nama) === name);
  form.elements.satuan.readOnly = !!item;
  if (item) form.elements.satuan.value = item.satuan;
  else if (form.elements.satuan.readOnly === false && form.elements.satuan.dataset.existing === 'true') form.elements.satuan.value = '';
  form.elements.satuan.dataset.existing = item ? 'true' : 'false';
  $('#purchaseItemHint').textContent = item ? 'Barang sudah ada; pembelian akan menambah stoknya.' : 'Barang baru akan ditambahkan otomatis ke daftar stok.';
}
function render() {
  $('#expensePeriodSummary').textContent = expenseShown ? `${expenses.length.toLocaleString('id-ID')} biaya · Total ${money(expenses.reduce((sum, expense) => sum + Number(expense.total || 0), 0))}` : '';
  $('#inventoryRows').innerHTML = inventory.length ? inventory.map(item => {
    const low = Number(item.stok || 0) <= Number(item.stok_minimum || 0);
    return `<tr class="border-b"><td class="p-2 font-medium">${esc(item.nama)}${String(item.aktif).toLowerCase() === 'false' ? ' <span class="text-xs text-slate-500">(nonaktif)</span>' : ''}</td><td class="p-2"><b class="${low ? 'text-rose-700' : 'text-teal-800'}">${Number(item.stok || 0).toLocaleString('id-ID')} ${esc(item.satuan)}</b>${low ? '<div class="text-xs text-rose-600">Stok minimum</div>' : ''}</td><td class="p-2">${Number(item.stok_minimum || 0).toLocaleString('id-ID')} ${esc(item.satuan)}</td><td class="p-2">${money(item.harga_satuan_rata)}</td><td class="p-2 whitespace-nowrap"><button type="button" class="action-btn action-edit" data-item-edit="${esc(item.id)}">Edit barang</button></td></tr>`;
  }).join('') : '<tr><td colspan="5" class="p-4 text-center text-slate-500">Belum ada barang persediaan.</td></tr>';
  $('#expenseRows').innerHTML = !expenseShown ? '<tr><td colspan="6" class="p-4 text-center text-slate-500">Pilih periode lalu klik Tampilkan.</td></tr>' : expenses.length ? expenses.map(expense => `<tr class="border-b"><td class="p-2 whitespace-nowrap">${esc(expense.tanggal)}</td><td class="p-2">${esc(expense.jenis)}<div class="text-xs text-slate-500">${esc(expense.kategori)}</div></td><td class="p-2">${esc(expense.keterangan)}${expense.inventory_name ? `<div class="text-xs text-slate-500">${esc(expense.inventory_name)} · ${Number(expense.jumlah || 0).toLocaleString('id-ID')} ${esc(expense.satuan)}</div>` : ''}</td><td class="p-2 text-right">${expense.jenis === 'Pembelian Stok' ? `${Number(expense.jumlah || 0).toLocaleString('id-ID')} ${esc(expense.satuan)}` : '—'}</td><td class="p-2 text-right whitespace-nowrap">${money(expense.total)}</td><td class="p-2"><button type="button" class="text-rose-700 hover:text-rose-900" data-expense-delete="${esc(expense.id)}">Hapus</button></td></tr>`).join('') : '<tr><td colspan="6" class="p-4 text-center text-slate-500">Tidak ada biaya pada periode ini.</td></tr>';
  fillItemSelects();
}
function loadExpenses() {
  if (expenseRequest) return expenseRequest;
  const month = $('#expenseMonthSelect').value, year = $('#expenseYearInput').value;
  if (!$('#expenseYearInput').reportValidity()) return Promise.resolve();
  const button = $('#showExpenses'); button.disabled = true;
  $('#expenseMessage').textContent = 'Memuat biaya…';
  expenseRequest = (async () => {
    try { const rows = await api('expenses.list', { month, year }); if ($('#expenseMonthSelect').value === month && $('#expenseYearInput').value === year) { expenses = rows; expenseShown = true; render(); $('#expenseMessage').textContent = ''; } }
    catch (error) { $('#expenseMessage').textContent = 'Data biaya gagal dimuat: ' + error.message; }
    finally { expenseRequest = null; button.disabled = false; }
  })();
  return expenseRequest;
}
function loadInventory(force = false) {
  if (inventoryRequest) return inventoryRequest;
  if (inventoryLoaded && !force) return Promise.resolve();
  inventoryRequest = (async () => {
    try { inventory = await api('inventory.items.list'); inventoryLoaded = true; render(); }
    catch (error) { $('#expenseMessage').textContent = 'Data stok gagal dimuat: ' + error.message; }
    finally { inventoryRequest = null; }
  })();
  return inventoryRequest;
}
async function refreshShownData() {
  if (expenseShown) await loadExpenses();
  if (inventoryShown) await loadInventory(true);
}
function wireForm(formId, action, successMessage, afterSave) {
  const form = $(formId);
  form.addEventListener('submit', async event => {
    event.preventDefault(); const button = form.querySelector('button[type="submit"]') || form.querySelector('button:not([type])');
    if (!form.reportValidity()) return;
    const oldLabel = button.textContent; button.disabled = true; button.textContent = 'Menyimpan…';
    const data = Object.fromEntries(new FormData(form).entries());
    try { await api(action, data); form.reset(); setDates(); if (afterSave) afterSave(); await refreshShownData(); notify(successMessage); }
    catch (error) { notify(error.message); }
    finally { button.disabled = false; button.textContent = oldLabel; }
  });
}
export function initExpenses() {
  const currentPeriod = today().slice(0, 7).split('-');
  $('#expenseMonthSelect').value = currentPeriod[1];
  $('#expenseYearInput').value = currentPeriod[0];
  $('#showExpenses').addEventListener('click', () => loadExpenses());
  for (const input of [$('#expenseMonthSelect'), $('#expenseYearInput')]) input.addEventListener('change', () => { expenseShown = false; expenses = []; render(); $('#expenseMessage').textContent = ''; });
  function showTab(name) {
    const cost = name === 'cost';
    $('#expensesCostPanel').classList.toggle('hidden', !cost);
    $('#expensesStockPanel').classList.toggle('hidden', cost);
    for (const [button, active] of [[$('#expenseTabCost'), cost], [$('#expenseTabStock'), !cost]]) {
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('bg-teal-700', active);
      button.classList.toggle('text-white', active);
      button.classList.toggle('bg-white', !active);
      button.classList.toggle('text-slate-700', !active);
    }
  }
  $('#expenseTabCost').addEventListener('click', () => showTab('cost'));
  $('#expenseTabStock').addEventListener('click', () => { showTab('stock'); inventoryShown = true; loadInventory(); });
  document.querySelector('[data-view="expenses"]').addEventListener('click', () => showTab('cost'));
  wireForm('#routineExpenseForm', 'expenses.create', 'Biaya rutin berhasil disimpan.');
  wireForm('#inventoryItemForm', 'inventory.items.create', 'Barang persediaan berhasil ditambahkan.');
  wireForm('#inventoryPurchaseForm', 'expenses.create', 'Pembelian tersimpan dan stok bertambah.', syncPurchaseItem);
  $('#inventoryPurchaseForm').elements.nama.addEventListener('input', syncPurchaseItem);

  const usageForm = $('#inventoryUsageForm'), usageType = usageForm.elements.jenis, usageQty = usageForm.elements.jumlah;
  usageType.addEventListener('change', () => { const adjustment = usageType.value === 'Penyesuaian'; usageQty.min = adjustment ? '-999999999' : '0.01'; usageQty.placeholder = adjustment ? 'Positif menambah, negatif mengurangi' : ''; });
  // Satu handler mengirim pemakaian atau koreksi stok ke endpoint yang tepat.
  usageForm.addEventListener('submit', async event => {
    event.preventDefault(); if (!usageForm.reportValidity()) return;
    const button = usageForm.querySelector('button'), oldLabel = button.textContent; button.disabled = true; button.textContent = 'Menyimpan…';
    try { const adjustment = usageType.value === 'Penyesuaian'; await api(adjustment ? 'inventory.adjust' : 'inventory.consume', Object.fromEntries(new FormData(usageForm).entries())); usageForm.reset(); setDates(); usageType.value = 'Keluar'; usageQty.min = '0.01'; await refreshShownData(); notify(adjustment ? 'Koreksi stok berhasil disimpan.' : 'Pemakaian stok berhasil dicatat.'); }
    catch (error) { notify(error.message); }
    finally { button.disabled = false; button.textContent = oldLabel; }
  });
  $('#view-expenses').addEventListener('click', async event => {
    const edit = event.target.closest('[data-item-edit]');
    if (edit) {
      const item = inventory.find(value => String(value.id) === edit.dataset.itemEdit); if (!item) return;
      const nama = prompt('Nama barang:', item.nama); if (nama === null) return;
      const satuan = prompt('Satuan:', item.satuan); if (satuan === null) return;
      const stok_minimum = prompt('Batas stok minimum:', item.stok_minimum || 0); if (stok_minimum === null) return;
      edit.disabled = true;
      try { await api('inventory.items.update', { id: item.id, nama, satuan, stok_minimum }); await refreshShownData(); notify('Data barang diperbarui.'); }
      catch (error) { notify(error.message); edit.disabled = false; }
      return;
    }
    const remove = event.target.closest('[data-expense-delete]'); if (!remove) return;
    if (!confirm('Hapus pencatatan biaya ini? Pembelian stok hanya dapat dihapus jika stoknya belum dipakai.')) return;
    remove.disabled = true;
    try { await api('expenses.delete', { id: remove.dataset.expenseDelete }); await refreshShownData(); notify('Biaya berhasil dihapus.'); }
    catch (error) { notify(error.message); remove.disabled = false; }
  });
  window.addEventListener('dentrec:api-mutation', event => { if (/^(expenses|inventory)\./.test(event.detail?.action || '')) inventoryLoaded = false; });
  render();
  setDates();
}
