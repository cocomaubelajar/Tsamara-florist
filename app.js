// ==================== KONFIGURASI ====================
const WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbwzzWJR2OipwEpmOkRDJu4C8PR7PDKAQTl5ZEaLHvo5XxrXNs0_tQnftgYP7rSOMYFX/exec';
const STORE_WA_NUMBER = '6285604072483';

const STORAGE = {
  INV: 'tsamara_inventory',
  LOG: 'tsamara_log',
  KULAKAN: 'tsamara_kulakan',
  PESANAN: 'tsamara_pesanan',
  QUEUE: 'tsamara_sync_queue',
  TUTUP_KIOS: 'tsamara_tutup_kios',
  AUTH_CFG: 'tsamara_auth_config',
  AUTH_SESSION: 'tsamara_auth_session'
};

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// ==================== AUTENTIKASI & HAK AKSES (RBAC) ====================
let selectedLoginRole = 'karyawan';

function getAuthConfig() {
  const defaults = {
    adminPin: '291078',
    karyawanPin: '0901',
    employees: ['Santi', 'Tinna'],
    pinChanged: false
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE.AUTH_CFG));
    if (!saved) return defaults;
    const savedEmployees = Array.isArray(saved.employees) ? saved.employees : [];
    const legacyEmployees = ['Kasir Utama', 'Shift Pagi', 'Shift Sore'];
    const usesLegacyEmployees = savedEmployees.length === legacyEmployees.length &&
      legacyEmployees.every(name => savedEmployees.includes(name));
    return {
      adminPin: saved.adminPin === '123456' ? defaults.adminPin : (saved.adminPin || defaults.adminPin),
      karyawanPin: saved.karyawanPin === '1234' ? defaults.karyawanPin : (saved.karyawanPin || defaults.karyawanPin),
      employees: usesLegacyEmployees || savedEmployees.length === 0 ? defaults.employees : savedEmployees,
      pinChanged: Boolean(saved.pinChanged)
    };
  } catch (e) {
    return defaults;
  }
}

function saveAuthConfig(cfg) {
  localStorage.setItem(STORAGE.AUTH_CFG, JSON.stringify(cfg));
}

function createUniqueId(prefix) {
  const randomPart = window.crypto && typeof window.crypto.randomUUID === 'function'
    ? window.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${randomPart}`;
}

function getCurrentSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE.AUTH_SESSION) || 'null');
  } catch (e) {
    return null;
  }
}

function isAdmin() {
  const session = getCurrentSession();
  return Boolean(session && session.role === 'admin');
}

function isAuthenticated() {
  return Boolean(getCurrentSession());
}

function populateLoginEmployees() {
  const cfg = getAuthConfig();
  const sel = document.getElementById('loginEmployeeSelect');
  if (!sel) return;
  sel.innerHTML = [
    ...cfg.employees.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`),
    '<option value="__other__">Lainnya</option>'
  ].join('');
  handleLoginEmployeeChange();
}

function handleLoginEmployeeChange() {
  const isOther = selectedLoginRole === 'karyawan' &&
    document.getElementById('loginEmployeeSelect').value === '__other__';
  const group = document.getElementById('loginOtherEmployeeGroup');
  const input = document.getElementById('loginOtherEmployeeInput');
  group.hidden = !isOther;
  input.required = isOther;
  if (!isOther) input.value = '';
}

function selectLoginRole(role) {
  selectedLoginRole = role === 'admin' ? 'admin' : 'karyawan';
  document.getElementById('roleBtnKaryawan').classList.toggle('active', selectedLoginRole === 'karyawan');
  document.getElementById('roleBtnAdmin').classList.toggle('active', selectedLoginRole === 'admin');

  const empGroup = document.getElementById('loginEmployeeGroup');
  const pinLabel = document.getElementById('loginPinLabel');
  const pinInput = document.getElementById('loginPinInput');
  const errBox = document.getElementById('loginError');

  empGroup.style.display = selectedLoginRole === 'karyawan' ? 'block' : 'none';
  document.getElementById('loginOtherEmployeeInput').value = '';
  handleLoginEmployeeChange();
  pinLabel.textContent = selectedLoginRole === 'admin' ? '🔑 PIN Admin' : '🔑 PIN Karyawan';
  pinInput.value = '';
  errBox.classList.remove('show');
  setTimeout(() => pinInput.focus(), 50);
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const cfg = getAuthConfig();
  const pin = document.getElementById('loginPinInput').value.trim();
  const errBox = document.getElementById('loginError');

  if (selectedLoginRole === 'admin') {
    if (pin !== cfg.adminPin) {
      errBox.textContent = 'PIN Admin tidak sesuai. Silakan coba lagi.';
      errBox.classList.add('show');
      document.getElementById('loginPinInput').select();
      return;
    }
    localStorage.setItem(STORAGE.AUTH_SESSION, JSON.stringify({
      role: 'admin',
      name: 'Admin Kios',
      loginAt: new Date().toISOString()
    }));
  } else {
    if (pin !== cfg.karyawanPin) {
      errBox.textContent = 'PIN Karyawan salah. Hubungi Admin jika lupa PIN.';
      errBox.classList.add('show');
      document.getElementById('loginPinInput').select();
      return;
    }
    const selectedEmployee = document.getElementById('loginEmployeeSelect').value;
    const otherEmployeeName = document.getElementById('loginOtherEmployeeInput').value.trim();
    if (selectedEmployee === '__other__' && !otherEmployeeName) {
      errBox.textContent = 'Masukkan nama petugas / kasir.';
      errBox.classList.add('show');
      document.getElementById('loginOtherEmployeeInput').focus();
      return;
    }
    const empName = selectedEmployee === '__other__' ? otherEmployeeName : (selectedEmployee || 'Karyawan');
    localStorage.setItem(STORAGE.AUTH_SESSION, JSON.stringify({
      role: 'karyawan',
      name: empName,
      loginAt: new Date().toISOString()
    }));
  }

  errBox.classList.remove('show');
  document.getElementById('loginPinInput').value = '';
  document.getElementById('loginOverlay').classList.add('hidden');
  applyRolePermissions();
  showPage('dashboard');
  const s = getCurrentSession();
  showToast(`Selamat datang, ${s.name}`);
}

function applyRolePermissions() {
  const session = getCurrentSession();
  const badge = document.getElementById('roleBadgeBtn');
  const greeting = document.getElementById('clockGreeting');

  document.body.classList.remove('role-admin', 'role-karyawan');
  if (!session) return;

  if (session.role === 'admin') {
    document.body.classList.add('role-admin');
    if (badge) {
      badge.textContent = '🛡️ Admin';
      badge.classList.add('is-admin');
    }
    if (greeting) greeting.textContent = 'Mode Admin · Pengatur Data Kios';
  } else {
    document.body.classList.add('role-karyawan');
    if (badge) {
      badge.textContent = `🧑‍💼 ${session.name}`;
      badge.classList.remove('is-admin');
    }
    if (greeting) greeting.textContent = `Shift Kasir · ${session.name}`;
  }

  renderInventoryList();
  renderKulakan();
  renderPesanan();
  updateDashboard();
  scheduleAutoSync();
}

function initAuth() {
  populateLoginEmployees();
  const session = getCurrentSession();
  const overlay = document.getElementById('loginOverlay');

  if (session) {
    overlay.classList.add('hidden');
    applyRolePermissions();
  } else {
    overlay.classList.remove('hidden');
    selectLoginRole('karyawan');
  }
}

function logoutUser() {
  const doLogout = () => {
    closeAccountModal();
    localStorage.removeItem(STORAGE.AUTH_SESSION);
    document.body.classList.remove('role-admin', 'role-karyawan');
    populateLoginEmployees();
    document.getElementById('loginOverlay').classList.remove('hidden');
    selectLoginRole('karyawan');
    showToast('Anda telah keluar dari sesi');
  };

  if (cart.length > 0) {
    customConfirm('Masih ada item di keranjang kasir. Tetap keluar dan ganti akun?', (ok) => {
      if (ok) doLogout();
    });
  } else {
    doLogout();
  }
}

function openAccountModal() {
  const session = getCurrentSession();
  if (!session) return;

  const roleLabel = session.role === 'admin' ? '🛡️ Admin (Pengatur Data Penuh)' : '🧑‍💼 Karyawan (Kasir & Operasional)';
  document.getElementById('accountSessionInfo').innerHTML = `
    <div class="flex-between"><span>Petugas Aktif</span><strong>${escapeHtml(session.name)}</strong></div>
    <div class="flex-between" style="margin-bottom:0;"><span>Hak Akses</span><strong>${roleLabel}</strong></div>
  `;

  if (isAdmin()) {
    document.getElementById('settingAdminPin').value = '';
    document.getElementById('settingKaryawanPin').value = '';
    renderEmployeeManager();
  }

  document.getElementById('accountModal').classList.add('show');
}

function closeAccountModal() {
  document.getElementById('accountModal').classList.remove('show');
}

function savePinSettings() {
  if (!isAdmin()) {
    showToast('Akses khusus Admin', true);
    return;
  }
  const newAdminPin = document.getElementById('settingAdminPin').value.trim();
  const newKaryawanPin = document.getElementById('settingKaryawanPin').value.trim();

  if (!newAdminPin && !newKaryawanPin) {
    showToast('Isi minimal satu kolom PIN baru', true);
    return;
  }
  if ((newAdminPin && !/^\d{4,8}$/.test(newAdminPin)) || (newKaryawanPin && !/^\d{4,8}$/.test(newKaryawanPin))) {
    showToast('PIN harus berupa 4–8 digit angka', true);
    return;
  }

  const cfg = getAuthConfig();
  if (newAdminPin) cfg.adminPin = newAdminPin;
  if (newKaryawanPin) cfg.karyawanPin = newKaryawanPin;
  cfg.pinChanged = true;
  saveAuthConfig(cfg);

  document.getElementById('settingAdminPin').value = '';
  document.getElementById('settingKaryawanPin').value = '';
  showToast('PIN berhasil diperbarui');
}

function renderEmployeeManager() {
  const cfg = getAuthConfig();
  const cont = document.getElementById('employeeListManager');
  if (!cont) return;
  cont.innerHTML = cfg.employees.map((name, idx) => `
    <span class="emp-chip">
      ${escapeHtml(name)}
      ${cfg.employees.length > 1 ? `<button type="button" onclick="removeEmployeeName(${idx})" title="Hapus nama" aria-label="Hapus ${escapeHtml(name)}">✕</button>` : ''}
    </span>
  `).join('');
}

function addEmployeeName() {
  if (!isAdmin()) return;
  const input = document.getElementById('newEmployeeInput');
  const name = input.value.trim();
  if (!name) {
    showToast('Nama karyawan tidak boleh kosong', true);
    return;
  }
  const cfg = getAuthConfig();
  if (cfg.employees.some(e => e.toLowerCase() === name.toLowerCase())) {
    showToast('Nama karyawan sudah ada', true);
    return;
  }
  cfg.employees.push(name);
  saveAuthConfig(cfg);
  input.value = '';
  renderEmployeeManager();
  populateLoginEmployees();
  showToast('Nama karyawan ditambahkan');
}

function removeEmployeeName(idx) {
  if (!isAdmin()) return;
  const cfg = getAuthConfig();
  if (cfg.employees.length <= 1) {
    showToast('Minimal harus ada 1 akun karyawan', true);
    return;
  }
  cfg.employees.splice(idx, 1);
  saveAuthConfig(cfg);
  renderEmployeeManager();
  populateLoginEmployees();
  showToast('Nama karyawan dihapus');
}

// ==================== OFFLINE SYNC QUEUE ====================
function getSyncQueue() {
  const raw = localStorage.getItem(STORAGE.QUEUE);
  if (!raw) return [];
  const queue = JSON.parse(raw);
  if (!Array.isArray(queue)) throw new Error('Format antrean sinkronisasi lokal tidak valid');
  return queue;
}

let isSyncing = false;
let isFlushingQueue = false;
let lastSyncError = null;
let lastSyncAttemptAt = 0;
let flushPromise = null;
let fullSyncPromise = null;
let autoSyncTimer = null;

function setSyncQueue(queue) {
  localStorage.setItem(STORAGE.QUEUE, JSON.stringify(queue));
  updateSyncBadge();
}

function enqueueSync(payload) {
  const queue = getSyncQueue();
  const snapshotTypes = ['sync_inventori', 'sync_kulakan', 'sync_pesanan'];
  if (snapshotTypes.includes(payload.type)) {
    const existingIdx = queue.findIndex(q => q.payload.type === payload.type);
    if (existingIdx !== -1) {
      queue[existingIdx] = { id: Date.now(), queuedAt: new Date().toISOString(), payload };
      setSyncQueue(queue);
      return;
    }
  }
  queue.push({ id: Date.now() + Math.random(), queuedAt: new Date().toISOString(), payload });
  setSyncQueue(queue);
}

function updateSyncBadge() {
  const btn = document.getElementById('syncStatusBtn');
  if (!btn) return;
  let count = 0;
  try {
    count = getSyncQueue().length;
  } catch (error) {
    lastSyncError = error;
  }
  btn.classList.remove('pending', 'offline', 'syncing', 'error');

  if (!navigator.onLine) {
    btn.classList.add('offline');
    btn.textContent = count > 0 ? `🔴 Offline (${count})` : '🔴 Offline';
  } else if (isSyncing || isFlushingQueue) {
    btn.classList.add('syncing');
    btn.textContent = '🟡 Menyinkronkan';
  } else if (lastSyncError) {
    btn.classList.add('error');
    btn.textContent = '🔴 Gagal sinkron';
  } else if (count > 0) {
    btn.classList.add('pending');
    btn.textContent = `🟡 Antrean: ${count}`;
  } else {
    btn.textContent = '🟢 Tersinkron';
  }
  btn.title = lastSyncError ? `Sinkronisasi gagal: ${lastSyncError.message || lastSyncError}` : btn.textContent;
}

async function sendPayloadToSheet(payload) {
  const response = await fetch(WEBAPP_URL, {
    method: 'POST',
    mode: 'cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`Server mengembalikan HTTP ${response.status}`);
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error('Respons server bukan JSON yang valid');
  }
  if (result.status !== 'ok') {
    throw new Error(result.message || `Sinkronisasi ${payload.type} gagal`);
  }
  return result;
}

async function flushSyncQueue(silent = false) {
  if (flushPromise) return flushPromise;
  if (!navigator.onLine) {
    updateSyncBadge();
    return { syncedCount: 0, remaining: getSyncQueue().length, error: new Error('Perangkat sedang offline') };
  }

  const initialQueue = getSyncQueue();
  if (initialQueue.length === 0) {
    updateSyncBadge();
    return { syncedCount: 0, remaining: 0, error: null };
  }

  flushPromise = (async () => {
    isFlushingQueue = true;
    updateSyncBadge();
    let syncedCount = 0;
    let failure = null;

    while (navigator.onLine) {
      const currentQueue = getSyncQueue();
      if (!currentQueue.length) break;
      const current = currentQueue[0];
      try {
        await sendPayloadToSheet(current.payload);
        const latestQueue = getSyncQueue();
        const currentIndex = latestQueue.findIndex(item => item.id === current.id);
        if (currentIndex >= 0) {
          latestQueue.splice(currentIndex, 1);
          setSyncQueue(latestQueue);
        }
        syncedCount++;
      } catch (error) {
        failure = error;
        lastSyncError = error;
        console.warn('Flush antrean tertunda:', error);
        break;
      }
    }

    const remaining = getSyncQueue().length;
    if (!failure && remaining === 0) lastSyncError = null;
    if (!silent && syncedCount > 0) showToast(`✅ ${syncedCount} data antrean tersinkron`);
    return { syncedCount, remaining, error: failure };
  })();

  try {
    return await flushPromise;
  } finally {
    flushPromise = null;
    isFlushingQueue = false;
    updateSyncBadge();
  }
}

async function syncToSheet(payload) {
  try {
    enqueueSync(payload);
    if (!navigator.onLine) return { status: 'queued' };
    const result = await flushSyncQueue(true);
    if (result.error) return { status: 'queued', error: result.error };
    return result.remaining === 0 ? { status: 'ok' } : { status: 'queued' };
  } catch (error) {
    lastSyncError = error;
    updateSyncBadge();
    return { status: 'error', error };
  }
}

async function fetchAllFromSheet() {
  const response = await fetch(`${WEBAPP_URL}?type=get_all&ts=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Gagal mengambil data server (HTTP ${response.status})`);
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error('Respons get_all bukan JSON yang valid');
  }
  if (result.status !== 'ok') throw new Error(result.message || 'Server menolak permintaan get_all');
  const data = result.data;
  ['inventori', 'kulakan', 'pesanan', 'transaksi'].forEach(key => {
    if (!data || !Array.isArray(data[key])) throw new Error(`Respons server tidak berisi daftar ${key} yang valid`);
  });
  return data;
}

function transactionFingerprint(entry) {
  const date = String(entry.date || '').split(',').pop().trim().toLowerCase();
  const time = String(entry.time || '').replace(':', '.').trim();
  const items = (entry.items || []).map(item =>
    `${String(item.name || '').trim().toLowerCase()}:${Number(item.qty) || 0}:${Number(item.price) || 0}`
  ).sort().join('|');
  return [date, time, String(entry.customers || '').trim().toLowerCase(), Number(entry.finalTotal) || 0, Number(entry.diskon) || 0, items].join('~');
}

function mergeTransactionItems(localItems, serverItems) {
  return serverItems.map(serverItem => {
    const localItem = localItems.find(item =>
      (serverItem.id !== undefined && String(item.id) === String(serverItem.id)) ||
      (String(item.name || '').toLowerCase() === String(serverItem.name || '').toLowerCase() &&
        Number(item.qty) === Number(serverItem.qty) && Number(item.price) === Number(serverItem.price))
    );
    return { ...(localItem || {}), ...serverItem, id: serverItem.id === undefined && localItem ? localItem.id : serverItem.id };
  });
}

function mergeTransactions(localLog, serverLog) {
  const merged = (Array.isArray(localLog) ? localLog : []).map(entry => ({ ...entry }));
  const byTxId = new Map();
  const byFingerprint = new Map();
  const indexEntry = entry => {
    if (entry.txId) byTxId.set(String(entry.txId), entry);
    byFingerprint.set(transactionFingerprint(entry), entry);
  };
  merged.forEach(indexEntry);

  (Array.isArray(serverLog) ? serverLog : []).forEach(serverEntry => {
    const fingerprint = transactionFingerprint(serverEntry);
    const existing = (serverEntry.txId && byTxId.get(String(serverEntry.txId))) || byFingerprint.get(fingerprint);
    if (!existing) {
      const newEntry = { ...serverEntry, items: serverEntry.items || [], closed: Boolean(serverEntry.closed) };
      merged.push(newEntry);
      indexEntry(newEntry);
      return;
    }

    const localClosed = Boolean(existing.closed);
    const mergedEntry = {
      ...existing,
      ...serverEntry,
      items: mergeTransactionItems(existing.items || [], serverEntry.items || [])
    };
    if (serverEntry.legacy) mergedEntry.closed = localClosed;
    else if (typeof serverEntry.closed === 'boolean') mergedEntry.closed = serverEntry.closed;
    if (!serverEntry.txId) mergedEntry.txId = existing.txId || '';
    Object.assign(existing, mergedEntry);
    indexEntry(existing);
  });

  return merged.sort((a, b) => parseEntryDate(b).getTime() - parseEntryDate(a).getTime());
}

function renderAfterSync() {
  updatePlantList();
  refreshQuickItems();
  renderInventoryList();
  renderKulakan();
  updateMoreMenuBadges();
  renderPesanan();
  renderCart();
  renderTodayLog();
  renderRiwayatTable();
  updateDashboard();
}

function applyPulledData(data) {
  const pendingTypes = new Set(getSyncQueue().map(item => item.payload && item.payload.type));
  const localInventory = getInventory();
  const localKulakan = getKulakan();
  const localPesanan = getPesanan();

  if (pendingTypes.has('sync_inventori') || pendingTypes.has('transaksi')) {
    // Keep local stock while a server write that affects it is still pending.
  } else if (data.inventori.length) {
    localStorage.setItem(STORAGE.INV, JSON.stringify(data.inventori));
  } else if (localInventory.length && isAdmin()) {
    enqueueSync({ type: 'sync_inventori', actorRole: 'admin', items: localInventory });
  }

  if (pendingTypes.has('sync_kulakan')) {
    // Keep local changes queued for upload.
  } else if (data.kulakan.length) {
    localStorage.setItem(STORAGE.KULAKAN, JSON.stringify(data.kulakan));
  } else if (localKulakan.length) {
    enqueueSync({ type: 'sync_kulakan', items: localKulakan });
  }

  if (pendingTypes.has('sync_pesanan')) {
    // Keep local changes queued for upload.
  } else if (data.pesanan.length) {
    localStorage.setItem(STORAGE.PESANAN, JSON.stringify(data.pesanan));
  } else if (localPesanan.length) {
    enqueueSync({ type: 'sync_pesanan', items: localPesanan });
  }

  const mergedLog = mergeTransactions(getLog(), data.transaksi);
  localStorage.setItem(STORAGE.LOG, JSON.stringify(mergedLog));
  renderAfterSync();
  return {
    inventori: data.inventori.length,
    kulakan: data.kulakan.length,
    pesanan: data.pesanan.length,
    transaksi: data.transaksi.length
  };
}

async function syncAllData({ silent = false, force = false } = {}) {
  if (!isAuthenticated()) return { status: 'skipped', reason: 'Belum login' };
  if (!navigator.onLine) {
    updateSyncBadge();
    return { status: 'offline' };
  }
  if (fullSyncPromise) return fullSyncPromise;
  if (!force && Date.now() - lastSyncAttemptAt < 10000) return { status: 'throttled' };
  lastSyncAttemptAt = Date.now();

  fullSyncPromise = (async () => {
    isSyncing = true;
    lastSyncError = null;
    updateSyncBadge();

    const firstFlush = await flushSyncQueue(true);
    const data = await fetchAllFromSheet();
    const received = applyPulledData(data);
    const secondFlush = await flushSyncQueue(true);
    const flushError = firstFlush.error || secondFlush.error;
    const pending = getSyncQueue().length;
    if (flushError) lastSyncError = flushError;
    else if (pending === 0) lastSyncError = null;
    return {
      status: flushError ? 'partial' : pending ? 'queued' : 'ok',
      sent: firstFlush.syncedCount + secondFlush.syncedCount,
      pending,
      received,
      error: flushError
    };
  })();

  try {
    return await fullSyncPromise;
  } catch (error) {
    lastSyncError = error;
    throw error;
  } finally {
    fullSyncPromise = null;
    isSyncing = false;
    updateSyncBadge();
  }
}

function scheduleAutoSync(force = false) {
  if (!isAuthenticated() || !navigator.onLine) return;
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    syncAllData({ silent: true, force }).catch(error => {
      showToast(`Sinkronisasi otomatis gagal: ${error.message || error}`, true);
    });
  }, 250);
}

// ==================== RESTORE TIMPA PENUH (KHUSUS ADMIN) ====================
async function restoreAllData() {
  if (!isAdmin()) {
    showToast('Fitur restore khusus Admin', true);
    return;
  }
  if (!navigator.onLine) {
    showToast('Tidak ada koneksi internet untuk restore', true);
    return;
  }
  customConfirm('Ambil data terbaru dari Google Sheet dan timpa data lokal?', async (ok) => {
    if (!ok) return;
    showToast('Mengambil data dari Sheet...');
    try {
      const queued = await flushSyncQueue(true);
      if (queued.error) throw queued.error;
      if (queued.remaining) throw new Error(`${queued.remaining} data lokal masih menunggu sinkronisasi`);
      const data = await fetchAllFromSheet();
      localStorage.setItem(STORAGE.INV, JSON.stringify(data.inventori));
      localStorage.setItem(STORAGE.KULAKAN, JSON.stringify(data.kulakan));
      localStorage.setItem(STORAGE.PESANAN, JSON.stringify(data.pesanan));
      renderAfterSync();
      updateSyncBadge();
      showToast('✅ Inventori, kulakan, dan pesanan berhasil direstore');
    } catch (error) {
      showToast(`Restore gagal: ${error.message || error}`, true);
    }
  });
}

// ==================== STORAGE HELPERS ====================
function saveInventoryLocal(inv) {
  localStorage.setItem(STORAGE.INV, JSON.stringify(inv));
  refreshQuickItems();
  if (document.getElementById('inventoriPage').classList.contains('active')) renderInventoryList();
  updatePlantList();
  updateDashboard();
}

window.saveInventory = function(inv) {
  saveInventoryLocal(inv);
  return syncToSheet({ type: 'sync_inventori', actorRole: isAdmin() ? 'admin' : 'karyawan', items: inv });
};

window.saveKulakan = function(data) {
  localStorage.setItem(STORAGE.KULAKAN, JSON.stringify(data));
  syncToSheet({ type: 'sync_kulakan', items: data });
  renderKulakan();
};

window.savePesanan = function(data) {
  localStorage.setItem(STORAGE.PESANAN, JSON.stringify(data));
  syncToSheet({ type: 'sync_pesanan', items: data });
  renderPesanan();
  updateDashboard();
};

function getInventory() {
  return JSON.parse(localStorage.getItem(STORAGE.INV) || '[]');
}

function getLog() {
  return JSON.parse(localStorage.getItem(STORAGE.LOG) || '[]');
}

async function saveLogEntry(entry) {
  const log = getLog();
  log.unshift(entry);
  localStorage.setItem(STORAGE.LOG, JSON.stringify(log));
  return syncToSheet({ type: 'transaksi', ...entry });
}

function getKulakan() {
  return JSON.parse(localStorage.getItem(STORAGE.KULAKAN) || '[]');
}

function getPesanan() {
  return JSON.parse(localStorage.getItem(STORAGE.PESANAN) || '[]');
}

// ==================== FORMATTER & UTILITAS ====================
function formatRp(n) {
  return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
}

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg, isErr = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.background = isErr ? '#c0392b' : 'var(--primary)';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

function customConfirm(msg, cb) {
  const modal = document.getElementById('customModal');
  const yesBtn = document.getElementById('modalYes');
  const noBtn = document.getElementById('modalNo');
  document.getElementById('modalMessage').innerText = msg;
  modal.classList.add('show');

  const cleanup = () => {
    modal.classList.remove('show');
    yesBtn.removeEventListener('click', onYes);
    noBtn.removeEventListener('click', onNo);
  };
  const onYes = () => { cleanup(); cb(true); };
  const onNo = () => { cleanup(); cb(false); };

  yesBtn.addEventListener('click', onYes);
  noBtn.addEventListener('click', onNo);
}

function formatDateLong(d) {
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatTime(d) {
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function parseEntryDate(entry) {
  if (entry.isoDate) {
    const parsed = new Date(entry.isoDate);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  if (entry.date) {
    const datePart = (entry.date.split(',')[1] || entry.date).trim();
    const parts = datePart.split(/\s+/);
    if (parts.length >= 3) {
      const day = parseInt(parts[0], 10);
      const monthIdx = MONTHS_ID.findIndex(m => m.toLowerCase() === parts[1].toLowerCase());
      const year = parseInt(parts[2], 10);
      if (!isNaN(day) && monthIdx !== -1 && !isNaN(year)) {
        return new Date(year, monthIdx, day, 12, 0, 0);
      }
    }
  }
  return new Date();
}

function normalizeWaPhone(raw) {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.substring(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

// ==================== JAM ====================
function updateClock() {
  const now = new Date();
  document.getElementById('liveClockTime').textContent = now.toLocaleTimeString('id-ID');
  document.getElementById('liveClockDate').textContent = formatDateLong(now);
}
setInterval(updateClock, 1000);
updateClock();

// ==================== INVENTORI ====================
function renderInventoryList(filterText) {
  let inv = getInventory();
  if (filterText === undefined) {
    const searchInput = document.getElementById('inventorySearch');
    if (searchInput) filterText = searchInput.value;
  }
  if (filterText && filterText.trim() !== '') {
    const lower = filterText.trim().toLowerCase();
    inv = inv.filter(i => i.name.toLowerCase().includes(lower));
  }

  const adminAccess = isAdmin();
  const cont = document.getElementById('inventoryList');
  if (!cont) return;
  cont.innerHTML = inv.length ? inv.map(i => {
    const isLow = i.stock < 5;
    const actionsHtml = adminAccess
      ? `<div class="inv-actions">
          <button class="btn-small" onclick="openEditStockModal(${i.id})">✏️ Stok</button>
          <button class="btn-del" onclick="deletePlant(${i.id})" title="Hapus tanaman" aria-label="Hapus tanaman">🗑️</button>
        </div>`
      : `<div class="inv-actions"><span style="font-size:0.75rem; color:var(--text-secondary);">Hanya Lihat</span></div>`;
    return `
      <div class="inv-card">
        <div class="inv-info">
          <strong>${escapeHtml(i.name)}</strong> ${isLow ? '<span class="badge-red">Menipis</span>' : ''}
          <div class="stock-progress">
            <div class="stock-fill ${isLow ? 'low' : ''}" style="width:${Math.min(100, (i.stock / 50) * 100)}%"></div>
          </div>
          <div style="font-size:0.85rem; color:var(--text-secondary);">Stok: <strong>${i.stock}</strong> · ${formatRp(i.price)}</div>
        </div>
        ${actionsHtml}
      </div>`;
  }).join('') : '<div class="empty-state" style="grid-column:1/-1;">Tanaman tidak ditemukan</div>';
}

function openEditStockModal(id) {
  if (!isAdmin()) {
    showToast('Edit stok manual khusus Admin', true);
    return;
  }
  const item = getInventory().find(i => i.id === id);
  if (!item) {
    showToast('Tanaman tidak ditemukan', true);
    return;
  }
  window.currentEditId = id;
  document.getElementById('editStockName').textContent = item.name;
  const input = document.getElementById('editStockInput');
  input.value = item.stock;
  document.getElementById('editStockModal').classList.add('show');
  setTimeout(() => { input.focus(); input.select(); }, 120);
}

function closeEditStockModal() {
  document.getElementById('editStockModal').classList.remove('show');
  window.currentEditId = null;
}

function saveEditStock() {
  if (!isAdmin()) {
    showToast('Akses khusus Admin', true);
    return;
  }
  const newStock = parseInt(document.getElementById('editStockInput').value, 10);
  if (isNaN(newStock) || newStock < 0) {
    showToast('Stok harus angka 0 atau lebih', true);
    return;
  }
  const inv = getInventory();
  const item = inv.find(i => i.id === window.currentEditId);
  if (item) {
    item.stock = newStock;
    saveInventory(inv);
    closeEditStockModal();
    renderInventoryList();
    updateDashboard();
    showToast('Stok diperbarui');
  } else {
    showToast('Item tidak ditemukan', true);
    closeEditStockModal();
  }
}

function deletePlant(id) {
  if (!isAdmin()) {
    showToast('Hapus tanaman khusus Admin', true);
    return;
  }
  const item = getInventory().find(i => i.id === id);
  const label = item ? item.name : 'tanaman ini';
  customConfirm(`Hapus "${label}" dari inventori?`, (ok) => {
    if (!ok) return;
    const inv = getInventory().filter(i => i.id !== id);
    saveInventory(inv);
    renderInventoryList();
    updateDashboard();
    showToast('Tanaman dihapus');
  });
}

// ==================== KULAKAN ====================
function renderKulakan() {
  const all = getKulakan();
  updateMoreMenuBadges();
  const data = (window.kulakanFilterMode === 'belum') ? all.filter(k => !k.checked) : all;
  const el = document.getElementById('kulakanList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div class="empty-state">Daftar belanja kosong</div>';
    return;
  }
  const adminAccess = isAdmin();
  el.innerHTML = data.map(k => {
    const btnText = k.checked ? '✅ Sudah' : '⏳ Belum';
    const btnClass = k.checked ? 'btn-status-sudah' : 'btn-status-belum';
    return `
      <div class="kulakan-item">
        <div style="flex:1; min-width:0;">
          <strong>${escapeHtml(k.nama)}</strong><br>
          <span style="font-size:0.86rem;">${k.jumlah} ${escapeHtml(k.satuan)}</span>
          ${k.deskripsi ? `<br><small style="color:var(--text-secondary)">${escapeHtml(k.deskripsi)}</small>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.35rem; flex-shrink:0;">
          <button class="btn-small ${btnClass}" onclick="toggleKulakanStatus(${k.id})">${btnText}</button>
          ${adminAccess ? `<button class="btn-del" onclick="deleteKulakan(${k.id})" title="Hapus item" aria-label="Hapus item">🗑️</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

function updateMoreMenuBadges() {
  const pendingCount = getKulakan().filter(item => !item.checked).length;
  const dot = document.getElementById('moreMenuBadgeDot');
  const countBadge = document.getElementById('moreKulakanCountBadge');
  const menuButton = document.getElementById('moreMenuBtn');

  if (dot) dot.hidden = pendingCount === 0;
  if (countBadge) {
    countBadge.hidden = pendingCount === 0;
    countBadge.textContent = pendingCount > 0 ? String(pendingCount) : '';
  }
  if (menuButton) {
    menuButton.setAttribute(
      'aria-label',
      pendingCount > 0 ? `Lainnya, ${pendingCount} item kulakan belum dibeli` : 'Lainnya'
    );
  }
}

function toggleKulakanStatus(id) {
  const data = getKulakan();
  const item = data.find(k => k.id === id);
  if (item) {
    item.checked = !item.checked;
    saveKulakan(data);
    showToast(item.checked ? 'Ditandai sudah dibeli' : 'Kembali ke daftar belanja');
  }
}

function deleteKulakan(id) {
  if (!isAdmin()) {
    showToast('Hapus item kulakan khusus Admin', true);
    return;
  }
  customConfirm('Hapus item kulakan ini?', (ok) => {
    if (!ok) return;
    const data = getKulakan().filter(k => k.id !== id);
    saveKulakan(data);
    showToast('Item kulakan dihapus');
  });
}

function addKulakan() {
  const nama = document.getElementById('kulakanNama').value.trim();
  if (!nama) {
    showToast('Nama barang harus diisi', true);
    return;
  }
  const jumlah = Math.max(1, parseInt(document.getElementById('kulakanJumlah').value, 10) || 1);
  const data = getKulakan();
  data.unshift({
    id: Date.now(),
    nama,
    jumlah,
    satuan: document.getElementById('kulakanSatuan').value,
    deskripsi: document.getElementById('kulakanDeskripsi').value.trim(),
    checked: false
  });
  saveKulakan(data);
  document.getElementById('kulakanNama').value = '';
  document.getElementById('kulakanJumlah').value = '';
  document.getElementById('kulakanDeskripsi').value = '';
  document.getElementById('kulakanSatuan').value = 'Pcs';
  showToast('Item kulakan tersimpan');
}

// ==================== PESANAN ====================
function renderPesanan() {
  const all = getPesanan();
  const data = (window.filterMode === 'belum') ? all.filter(p => p.status === 'belum') : all;
  const el = document.getElementById('pesananList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div class="empty-state">Tidak ada pesanan</div>';
    return;
  }
  const adminAccess = isAdmin();
  el.innerHTML = data.map(p => {
    const isSelesai = p.status === 'sudah';
    const btnText = isSelesai ? '✅ Selesai' : '⏳ Belum';
    const btnClass = isSelesai ? 'btn-status-sudah' : 'btn-status-belum';
    return `
      <div class="pesanan-item">
        <div style="flex:1; min-width:0;">
          <strong>${escapeHtml(p.customer)}</strong><br>
          <span style="font-size:0.86rem;">${escapeHtml(p.tanaman)} ×${p.jumlah}</span><br>
          <small style="color:var(--text-secondary)">${p.tanggal ? formatDateLong(new Date(p.tanggal)) : 'Tanggal menyusul'}</small>
          ${p.deskripsi ? `<br><small style="color:var(--text-secondary)">${escapeHtml(p.deskripsi)}</small>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.35rem; flex-shrink:0;">
          <button class="btn-small ${btnClass}" onclick="togglePesananStatus(${p.id})">${btnText}</button>
          ${adminAccess ? `<button class="btn-del" onclick="deletePesanan(${p.id})" title="Hapus pesanan" aria-label="Hapus pesanan">🗑️</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

function togglePesananStatus(id) {
  const data = getPesanan();
  const p = data.find(item => item.id === id);
  if (!p) return;

  const akanSelesai = p.status === 'belum';
  p.status = akanSelesai ? 'sudah' : 'belum';
  p.selesaiAt = akanSelesai ? formatDateLong(new Date()) : '';
  savePesanan(data);

  if (akanSelesai) {
    const inv = getInventory();
    const match = inv.find(i => i.name.toLowerCase() === (p.tanaman || '').trim().toLowerCase());
    const qty = Math.max(1, parseInt(p.jumlah, 10) || 1);
    if (match && match.stock >= qty) {
      customConfirm(`Pesanan selesai! Kurangi stok "${match.name}" sebanyak ${qty} pcs di inventori?`, (ok) => {
        if (ok) {
          reduceStock(match.id, qty);
          updateDashboard();
          showToast(`Stok ${match.name} berkurang ${qty}`);
        }
      });
    } else {
      showToast('Pesanan ditandai selesai');
    }
  } else {
    showToast('Pesanan dikembalikan ke status belum');
  }
}

function deletePesanan(id) {
  if (!isAdmin()) {
    showToast('Hapus pesanan khusus Admin', true);
    return;
  }
  customConfirm('Hapus pesanan ini?', (ok) => {
    if (!ok) return;
    const data = getPesanan().filter(p => p.id !== id);
    savePesanan(data);
    showToast('Pesanan dihapus');
  });
}

function addPesanan() {
  const nama = document.getElementById('pesNama').value.trim();
  const tanaman = document.getElementById('pesTanaman').value.trim();
  if (!nama || !tanaman) {
    showToast('Nama & tanaman harus diisi', true);
    return;
  }
  const jumlah = Math.max(1, parseInt(document.getElementById('pesJumlah').value, 10) || 1);
  const data = getPesanan();
  data.unshift({
    id: Date.now(),
    customer: nama,
    tanaman,
    jumlah,
    tanggal: document.getElementById('pesTanggal').value,
    deskripsi: document.getElementById('pesDeskripsi').value.trim(),
    status: 'belum',
    createdAt: formatDateLong(new Date()),
    selesaiAt: ''
  });
  savePesanan(data);
  document.getElementById('pesNama').value = '';
  document.getElementById('pesTanaman').value = '';
  document.getElementById('pesJumlah').value = '';
  document.getElementById('pesTanggal').value = '';
  document.getElementById('pesDeskripsi').value = '';
  showToast('Pesanan ditambahkan');
}

// ==================== PENJUALAN (POS) ====================
let cart = [];
let selectedPlantId = null;

function refreshQuickItems() {
  const inv = getInventory();
  const container = document.getElementById('quickItemsContainer');
  if (!container) return;
  container.innerHTML = inv.slice(0, 8).map(i => `
    <div class="quick-item" onclick="quickAdd(${i.id})">
      ${escapeHtml(i.name)}<br><small>${formatRp(i.price)}</small>
    </div>`).join('');
}

function quickAdd(id) {
  const plant = getInventory().find(i => i.id === id);
  if (!plant) return;
  document.getElementById('plantSearch').value = plant.name;
  document.getElementById('itemPrice').value = plant.price;
  if (!document.getElementById('itemQty').value || parseInt(document.getElementById('itemQty').value, 10) <= 0) {
    document.getElementById('itemQty').value = 1;
  }
  selectedPlantId = plant.id;
  document.getElementById('addItemBtn').disabled = false;
  if (window.innerWidth >= 840) {
    document.getElementById('itemQty').focus();
    document.getElementById('itemQty').select();
  }
}

function updatePlantList() {
  const inv = getInventory();
  const dl = document.getElementById('plantList');
  if (dl) {
    dl.innerHTML = inv.map(i => `<option value="${escapeHtml(i.name)}">Stok: ${i.stock} | ${formatRp(i.price)}</option>`).join('');
  }
}

function addToCart() {
  const name = document.getElementById('plantSearch').value.trim();
  const qty = parseInt(document.getElementById('itemQty').value, 10);
  const price = parseInt(document.getElementById('itemPrice').value, 10);

  if (!name || !selectedPlantId || isNaN(qty) || qty <= 0 || isNaN(price) || price < 0) {
    showToast('Pilih tanaman dan jumlah > 0', true);
    return;
  }

  const inv = getInventory();
  const plant = inv.find(i => i.id === selectedPlantId);
  if (!plant) {
    showToast('Tanaman tidak ditemukan', true);
    return;
  }

  const existingIndex = cart.findIndex(item => item.id === selectedPlantId);
  const alreadyInCart = existingIndex !== -1 ? cart[existingIndex].qty : 0;

  if (alreadyInCart + qty > plant.stock) {
    showToast(`Stok ${name} tersisa ${plant.stock}`, true);
    return;
  }

  const customer = document.getElementById('customerName').value.trim();
  if (existingIndex !== -1) {
    cart[existingIndex].qty += qty;
    cart[existingIndex].total = cart[existingIndex].qty * cart[existingIndex].price;
    if (customer) cart[existingIndex].customer = customer;
  } else {
    cart.push({ id: selectedPlantId, name: plant.name, qty, price, total: qty * price, customer });
  }

  renderCart();
  document.getElementById('plantSearch').value = '';
  document.getElementById('itemQty').value = 1;
  document.getElementById('itemPrice').value = '';
  document.getElementById('addItemBtn').disabled = true;
  selectedPlantId = null;
  if (window.innerWidth >= 840) {
    document.getElementById('plantSearch').focus();
  }
  showToast('✓ Masuk keranjang');
}

function renderCart() {
  const cont = document.getElementById('cartItemsList');
  if (cart.length === 0) {
    cont.innerHTML = '<div class="empty-state">Keranjang kosong</div>';
    document.getElementById('cartSubtotal').innerText = 'Rp 0';
    updateCartTotal();
    return;
  }

  let subtotal = 0;
  cont.innerHTML = cart.map((it, idx) => {
    subtotal += it.total;
    return `
      <div class="cart-item">
        <div class="cart-item-info">
          <strong>${escapeHtml(it.name)}</strong>
          ${it.customer ? `<small style="color:var(--text-secondary); display:block;">👤 ${escapeHtml(it.customer)}</small>` : ''}
          <div style="font-size:0.86rem; margin-top:2px;">${formatRp(it.price)} × ${it.qty} = <strong style="color:var(--primary)">${formatRp(it.total)}</strong></div>
        </div>
        <div class="cart-item-controls">
          <button class="qty-btn" onclick="changeQty(${idx}, -1)" aria-label="Kurangi jumlah">−</button>
          <span class="qty-value">${it.qty}</span>
          <button class="qty-btn" onclick="changeQty(${idx}, 1)" aria-label="Tambah jumlah">+</button>
          <button class="btn-del" onclick="removeCartItem(${idx})" title="Hapus item" aria-label="Hapus item">🗑️</button>
        </div>
      </div>`;
  }).join('');

  document.getElementById('cartSubtotal').innerText = formatRp(subtotal);
  updateCartTotal();
}

function changeQty(idx, delta) {
  const newQty = cart[idx].qty + delta;
  if (newQty < 1) return;
  const plant = getInventory().find(i => i.id === cart[idx].id);
  if (plant && newQty > plant.stock) {
    showToast(`Stok tidak cukup (maks ${plant.stock})`, true);
    return;
  }
  cart[idx].qty = newQty;
  cart[idx].total = cart[idx].qty * cart[idx].price;
  renderCart();
}

function removeCartItem(idx) {
  customConfirm(`Hapus "${cart[idx].name}" dari keranjang?`, (ok) => {
    if (!ok) return;
    cart.splice(idx, 1);
    renderCart();
    showToast('Item dihapus');
  });
}

function updateCartTotal() {
  const sub = cart.reduce((s, i) => s + i.total, 0);
  const diskon = Math.max(0, parseFloat(document.getElementById('diskonInput').value) || 0);
  document.getElementById('cartTotal').innerText = formatRp(Math.max(0, sub - diskon));
}

function reduceStock(id, qty, { syncToServer = true } = {}) {
  const inv = getInventory();
  const idx = inv.findIndex(i => i.id === id);
  if (idx !== -1 && inv[idx].stock >= qty) {
    inv[idx].stock -= qty;
    if (syncToServer) window.saveInventory(inv);
    else saveInventoryLocal(inv);
    return true;
  }
  return false;
}

function sendWA() {
  if (cart.length === 0) {
    showToast('Keranjang kosong', true);
    return;
  }

  const rawPhone = document.getElementById('customerPhone').value.trim();
  const customerPhone = normalizeWaPhone(rawPhone);
  const targetLabel = customerPhone ? `pembeli (${customerPhone})` : 'WhatsApp rekap kios';

  customConfirm(`Simpan transaksi & kirim ke ${targetLabel}? Stok akan otomatis berkurang.`, async (ok) => {
    if (!ok) return;

    const inv = getInventory();
    for (const it of cart) {
      const plant = inv.find(p => p.id === it.id);
      if (!plant || plant.stock < it.qty) {
        showToast(`Stok ${it.name} tidak mencukupi`, true);
        return;
      }
    }

    for (const it of cart) {
      reduceStock(it.id, it.qty, { syncToServer: false });
    }

    const subtotal = cart.reduce((s, i) => s + i.total, 0);
    const diskon = Math.max(0, parseFloat(document.getElementById('diskonInput').value) || 0);
    const finalTotal = Math.max(0, subtotal - diskon);
    const paymentMethod = document.getElementById('paymentMethod').value;
    const d = new Date();
    const customerList = [...new Set(cart.filter(i => i.customer).map(i => i.customer))].join(', ');
    const session = getCurrentSession() || { name: 'Kasir', role: 'karyawan' };

    const entry = {
      type: 'transaksi',
      txId: createUniqueId('tx'),
      isoDate: d.toISOString(),
      date: formatDateLong(d),
      time: formatTime(d),
      petugas: session.name,
      role: session.role,
      items: cart.map(i => ({ ...i })),
      subtotal,
      diskon,
      finalTotal,
      paymentMethod,
      customers: customerList,
      closed: false
    };

    let syncResult;
    let syncError = null;
    try {
      syncResult = await saveLogEntry(entry);
      if (syncResult.status === 'ok') {
        await syncAllData({ silent: true, force: true });
      } else {
        syncError = syncResult.error || null;
      }
    } catch (error) {
      syncError = error;
      lastSyncError = error;
      updateSyncBadge();
    }

    const headerTitle = customerPhone ? '🌸 STRUK PEMBELIAN - TSAMARA FLORIST' : '🌸 REKAP PENJUALAN - TSAMARA FLORIST';
    let msg = `${headerTitle}\n📅 ${entry.date} · 🕐 ${entry.time}\n🧑‍💼 Petugas: ${session.name}\n`;
    if (customerList) msg += `👤 Pelanggan: ${customerList}\n`;
    msg += `💳 Pembayaran: ${paymentMethod}\n━━━━━━━━━━━━\n`;
    msg += cart.map(it => `• ${it.name} x${it.qty} = ${formatRp(it.total)}`).join('\n');
    msg += `\n━━━━━━━━━━━━\nSubtotal: ${formatRp(subtotal)}`;
    if (diskon > 0) msg += `\nDiskon: -${formatRp(diskon)}`;
    msg += `\n*Total: ${formatRp(finalTotal)}*`;
    if (customerPhone) msg += `\n\nTerima kasih telah berbelanja di Tsamara Florist! 🌱`;

    const targetPhone = customerPhone || STORE_WA_NUMBER;
    const waUrl = window.innerWidth >= 840
      ? `https://web.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(msg)}`
      : `whatsapp://send?phone=${targetPhone}&text=${encodeURIComponent(msg)}`;
    if (window.innerWidth >= 840) {
      window.open(waUrl, '_blank', 'noopener');
    } else {
      window.location.href = waUrl;
    }

    if (syncError) {
      showToast(`Transaksi tersimpan lokal, sinkronisasi gagal: ${syncError.message || syncError}`, true);
    } else if (!syncResult || syncResult.status !== 'ok') {
      showToast('Transaksi tersimpan lokal; sinkronisasi akan dicoba kembali saat online');
    } else {
      showToast('Transaksi tersimpan & stok berkurang');
    }
    cart = [];
    renderCart();
    document.getElementById('diskonInput').value = '';
    document.getElementById('customerName').value = '';
    document.getElementById('customerPhone').value = '';
    document.getElementById('paymentMethod').value = 'Tunai';
    renderTodayLog();
    updateDashboard();
  });
}

function renderTodayLog() {
  const log = getLog().filter(l => !l.closed);
  const cont = document.getElementById('todayLogList');
  if (!cont) return;
  cont.innerHTML = log.length ? log.map(entry => `
    <div class="today-item">
      <div class="row">
        <strong>${entry.time} ${entry.paymentMethod ? `(${escapeHtml(entry.paymentMethod)})` : ''}</strong>
        <strong style="color:var(--primary)">${formatRp(entry.finalTotal)}</strong>
      </div>
      <div class="items-list">
        ${entry.petugas ? `<div class="item-line">🧑‍💼 Petugas: ${escapeHtml(entry.petugas)}</div>` : ''}
        ${entry.customers ? `<div class="item-line" style="font-weight:600;">👤 ${escapeHtml(entry.customers)}</div>` : ''}
        ${entry.items.map(it => `<div class="item-line">${escapeHtml(it.name)} — ${it.qty} pcs × ${formatRp(it.price)} = ${formatRp(it.qty * it.price)}</div>`).join('')}
        ${entry.diskon ? `<div class="item-line" style="color:var(--danger);">✂️ Diskon: -${formatRp(entry.diskon)}</div>` : ''}
      </div>
    </div>`).join('') : '<div class="empty-state">Belum ada transaksi di sesi ini</div>';
}

// ==================== DASHBOARD & TUTUP KIOS ====================
let pengeluaranItems = [];
let opsiSisa = 'pulang';

function getPenghasilanHariIni() {
  return getLog()
    .filter(e => !e.closed)
    .reduce((s, e) => s + e.finalTotal, 0);
}

function updateDashboard() {
  const log = getLog();
  const sessionEntries = log.filter(e => !e.closed);
  const totalHarian = sessionEntries.reduce((s, e) => s + e.finalTotal, 0);

  document.getElementById('dashPendapatan').innerText = formatRp(totalHarian);
  document.getElementById('dashTransaksi').innerText = sessionEntries.length;

  const now = new Date();
  const bulanan = log.filter(e => {
    const d = parseEntryDate(e);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).reduce((s, e) => s + e.finalTotal, 0);

  document.getElementById('dashBulanan').innerText = formatRp(bulanan);
  document.getElementById('dashPesanan').innerText = getPesanan().filter(p => p.status === 'belum').length;

  const lowStock = getInventory().filter(i => i.stock < 5);
  const lowCard = document.getElementById('lowStockCard');
  if (lowStock.length) {
    lowCard.style.display = 'block';
    document.getElementById('lowStockList').innerHTML = lowStock.map(i => `
      <div class="flex-between">
        <span>${escapeHtml(i.name)} (stok: ${i.stock})</span>
        <span class="badge-red">⚠️</span>
      </div>`).join('');
  } else {
    lowCard.style.display = 'none';
  }

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const urgent = getPesanan().filter(p => p.status === 'belum' && p.tanggal && new Date(p.tanggal) <= endOfToday);
  const urgentCard = document.getElementById('urgentCard');
  if (urgent.length) {
    urgentCard.style.display = 'block';
    document.getElementById('urgentList').innerHTML = urgent.map(p => `
      <div class="flex-between">
        <span>👤 ${escapeHtml(p.customer)} - ${escapeHtml(p.tanaman)} (×${p.jumlah})</span>
        <span class="badge-red">🔴</span>
      </div>`).join('');
  } else {
    urgentCard.style.display = 'none';
  }

  const allClearCard = document.getElementById('allClearCard');
  if (allClearCard) {
    allClearCard.style.display = (lowStock.length === 0 && urgent.length === 0 && window.innerWidth >= 840) ? 'block' : 'none';
  }

  document.getElementById('penghasilanAuto').innerText = formatRp(totalHarian);
  hitungSisaKas();
}

function tambahPengeluaran() {
  pengeluaranItems.push({ id: Date.now(), nama: '', nominal: 0 });
  renderPengeluaran();
}

function hapusPengeluaran(id) {
  pengeluaranItems = pengeluaranItems.filter(p => p.id !== id);
  renderPengeluaran();
  hitungSisaKas();
}

function updatePengeluaran(id, field, val) {
  const item = pengeluaranItems.find(p => p.id === id);
  if (item) {
    if (field === 'nama') item.nama = val;
    else item.nominal = Math.max(0, parseFloat(val) || 0);
    hitungSisaKas();
  }
}

function renderPengeluaran() {
  const cont = document.getElementById('pengeluaranList');
  if (!cont) return;
  if (pengeluaranItems.length === 0) {
    cont.innerHTML = '<div class="empty-state" style="padding:1rem;">Belum ada pengeluaran</div>';
    return;
  }
  cont.innerHTML = pengeluaranItems.map(p => `
    <div class="pengeluaran-row">
      <input type="text" placeholder="Nama" value="${escapeHtml(p.nama)}" oninput="updatePengeluaran(${p.id}, 'nama', this.value)">
      <input type="number" inputmode="numeric" placeholder="Rp" min="0" value="${p.nominal || ''}" oninput="updatePengeluaran(${p.id}, 'nominal', this.value)">
      <button class="btn-del" onclick="hapusPengeluaran(${p.id})" aria-label="Hapus pengeluaran">✕</button>
    </div>`).join('');
}

function getTotalPengeluaran() {
  return pengeluaranItems.reduce((s, p) => s + (p.nominal || 0), 0);
}

function hitungSisaKas() {
  const modal = Math.max(0, parseFloat(document.getElementById('modalAwal').value) || 0);
  const penghasilan = getPenghasilanHariIni();
  const pengeluaran = getTotalPengeluaran();
  const sisa = modal + penghasilan - pengeluaran;
  document.getElementById('calcModal').innerHTML = `+ ${formatRp(modal)}`;
  document.getElementById('calcPenghasilan').innerHTML = `+ ${formatRp(penghasilan)}`;
  document.getElementById('calcPengeluaran').innerHTML = `− ${formatRp(pengeluaran)}`;
  document.getElementById('calcSisa').innerHTML = formatRp(sisa);
}

function pilihOpsiSisa(opsi) {
  opsiSisa = opsi;
  document.getElementById('opsiPulang').classList.toggle('active', opsi === 'pulang');
  document.getElementById('opsiKios').classList.toggle('active', opsi === 'kios');
}

function kirimLaporanTutupKios() {
  customConfirm('Kirim laporan tutup kios & reset sesi hari ini? Riwayat transaksi tetap tersimpan.', async (ok) => {
    if (!ok) return;

    const btn = document.getElementById('tutupKiosBtn');
    btn.disabled = true;

    const d = new Date();
    const modal = Math.max(0, parseFloat(document.getElementById('modalAwal').value) || 0);
    const penghasilan = getPenghasilanHariIni();
    const pengeluaran = getTotalPengeluaran();
    const sisa = modal + penghasilan - pengeluaran;
    const session = getCurrentSession() || { name: 'Kasir', role: 'karyawan' };

    const laporan = {
      type: 'tutup_kios',
      closeId: createUniqueId('close'),
      isoDate: d.toISOString(),
      date: formatDateLong(d),
      time: formatTime(d),
      petugas: session.name,
      role: session.role,
      modal,
      penghasilan,
      pengeluaran: pengeluaranItems.map(p => ({ ...p })),
      sisa,
      opsi: opsiSisa
    };

    const arsipTutup = JSON.parse(localStorage.getItem(STORAGE.TUTUP_KIOS) || '[]');
    arsipTutup.unshift(laporan);
    localStorage.setItem(STORAGE.TUTUP_KIOS, JSON.stringify(arsipTutup));
    let syncResult;
    try {
      syncResult = await syncToSheet(laporan);
    } catch (error) {
      syncResult = { status: 'error', error };
    }

    let detailPengeluaran = '';
    if (pengeluaranItems.length > 0) {
      detailPengeluaran = '\n' + pengeluaranItems
        .filter(p => p.nama || p.nominal)
        .map(p => `  • ${p.nama || 'Pengeluaran'}: ${formatRp(p.nominal)}`)
        .join('\n');
    }

    const msg = `🌸 LAPORAN TUTUP KIOS\n📅 ${laporan.date} · 🕐 ${laporan.time}\n🧑‍💼 Petugas: ${session.name}\n━━━━━━━━━━━━\n💼 Uang Saku : ${formatRp(modal)}\n💰 Penghasilan : ${formatRp(penghasilan)}\n📦 Pengeluaran : ${formatRp(pengeluaran)}${detailPengeluaran}\n━━━━━━━━━━━━\n🏦 Sisa Kas : ${formatRp(sisa)} (${opsiSisa === 'pulang' ? 'dibawa pulang' : 'ditinggal di kios'})\n\n_Tsamara Florist_`;

    const waUrl = window.innerWidth >= 840
      ? `https://web.whatsapp.com/send?phone=${STORE_WA_NUMBER}&text=${encodeURIComponent(msg)}`
      : `whatsapp://send?phone=${STORE_WA_NUMBER}&text=${encodeURIComponent(msg)}`;
    if (window.innerWidth >= 840) {
      window.open(waUrl, '_blank', 'noopener');
    } else {
      window.location.href = waUrl;
    }

    const updatedLog = getLog().map(e => (e.closed ? e : { ...e, closed: true }));
    localStorage.setItem(STORAGE.LOG, JSON.stringify(updatedLog));

    pengeluaranItems = [];
    opsiSisa = 'pulang';
    document.getElementById('modalAwal').value = '';
    pilihOpsiSisa('pulang');
    renderPengeluaran();
    updateDashboard();
    renderTodayLog();
    btn.disabled = false;
    if (syncResult.status === 'ok') {
      try {
        await syncAllData({ silent: true, force: true });
      } catch (error) {
        lastSyncError = error;
        updateSyncBadge();
        showToast(`Sesi direset, tetapi sinkronisasi gagal: ${error.message || error}`, true);
        return;
      }
      showToast('Laporan terkirim & sesi direset');
    } else {
      showToast('Sesi direset lokal; laporan menunggu sinkronisasi', true);
    }
  });
}

// ==================== RIWAYAT ====================
let currentPage = 1;
const rowsPerPage = 15;
let filteredData = [];

function renderRiwayatTable() {
  const log = getLog();
  const startVal = document.getElementById('filterStart').value;
  const endVal = document.getElementById('filterEnd').value;
  const search = document.getElementById('filterSearch').value.trim().toLowerCase();

  const startDate = startVal ? new Date(`${startVal}T00:00:00`) : null;
  const endDate = endVal ? new Date(`${endVal}T23:59:59`) : null;

  filteredData = log.filter(e => {
    const entryDate = parseEntryDate(e);
    if (startDate && entryDate < startDate) return false;
    if (endDate && entryDate > endDate) return false;
    if (search) {
      const matchCustomer = (e.customers || '').toLowerCase().includes(search);
      const matchPetugas = (e.petugas || '').toLowerCase().includes(search);
      const matchItem = (e.items || []).some(it => (it.name || '').toLowerCase().includes(search));
      if (!matchCustomer && !matchPetugas && !matchItem) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredData.length / rowsPerPage));
  if (currentPage > totalPages) currentPage = totalPages;
  const startIdx = (currentPage - 1) * rowsPerPage;
  const pageData = filteredData.slice(startIdx, startIdx + rowsPerPage);

  const tbody = document.getElementById('riwayatBody');
  if (pageData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Tidak ada transaksi ditemukan</td></tr>';
    document.getElementById('pagination').innerHTML = '';
    return;
  }

  tbody.innerHTML = pageData.map((e, i) => {
    const itemSummary = (e.items || []).map(it => `${it.name} ×${it.qty}`).join(', ');
    return `
      <tr>
        <td>${escapeHtml(e.date)}<br><small style="color:var(--text-secondary)">${escapeHtml(e.time || '')}</small></td>
        <td>${escapeHtml(e.customers || '-')}</td>
        <td class="desktop-col" style="color:var(--text-secondary); max-width:240px;">${escapeHtml(itemSummary || '-')}</td>
        <td class="desktop-col"><span style="color:var(--primary); font-weight:600;">${escapeHtml(e.paymentMethod || 'Tunai')}</span></td>
        <td class="col-total"><strong>${formatRp(e.finalTotal)}</strong></td>
        <td><button class="btn-small" onclick="showTransactionDetail(${startIdx + i})">Detail</button></td>
      </tr>`;
  }).join('');

  let pagHtml = '';
  if (totalPages > 1) {
    for (let i = 1; i <= totalPages; i++) {
      pagHtml += `<button class="btn-small ${i === currentPage ? 'btn-primary' : 'btn-outline'}" onclick="goToPage(${i})">${i}</button>`;
    }
  }
  document.getElementById('pagination').innerHTML = pagHtml;
}

function showTransactionDetail(filteredIndex) {
  const entry = filteredData[filteredIndex];
  if (!entry) return;
  const itemsHtml = (entry.items || []).map(it =>
    `<li>${escapeHtml(it.name)} — ${it.qty} × ${formatRp(it.price)} = <strong>${formatRp(it.total)}</strong></li>`
  ).join('');

  document.getElementById('detailContent').innerHTML = `
    <div><strong>Waktu:</strong> ${escapeHtml(entry.date)} ${escapeHtml(entry.time || '')}</div>
    <div><strong>Petugas:</strong> ${escapeHtml(entry.petugas || '-')}</div>
    <div><strong>Pelanggan:</strong> ${escapeHtml(entry.customers || '-')}</div>
    <div><strong>Pembayaran:</strong> ${escapeHtml(entry.paymentMethod || 'Tunai')}</div>
    <hr class="calc-divider">
    <ul style="padding-left:1.2rem; margin-bottom:10px;">${itemsHtml}</ul>
    <div>Subtotal: ${formatRp(entry.subtotal)}</div>
    ${entry.diskon > 0 ? `<div style="color:var(--danger);">Diskon: -${formatRp(entry.diskon)}</div>` : ''}
    <div style="font-size:1.05rem; margin-top:4px;"><strong>Total: ${formatRp(entry.finalTotal)}</strong></div>
  `;
  document.getElementById('detailModal').classList.add('show');
}

function goToPage(p) {
  currentPage = p;
  renderRiwayatTable();
}

// ==================== DARK MODE & NAVIGASI ====================
function initDarkMode() {
  const isDark = localStorage.getItem('darkMode') === 'true';
  applyThemeUI(isDark);
  document.getElementById('darkModeToggle').addEventListener('click', toggleTheme);
  document.getElementById('moreThemeToggle').addEventListener('click', toggleTheme);
}

function applyThemeUI(isDark) {
  document.body.classList.toggle('dark', isDark);
  localStorage.setItem('darkMode', String(isDark));

  const iconClass = isDark ? 'fa-moon' : 'fa-sun';
  [document.querySelector('#darkModeToggle i'), document.getElementById('moreThemeIcon')].forEach(icon => {
    icon.classList.toggle('fa-moon', iconClass === 'fa-moon');
    icon.classList.toggle('fa-sun', iconClass === 'fa-sun');
  });

  const label = document.getElementById('moreThemeLabel');
  label.textContent = isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';
}

function toggleTheme() {
  applyThemeUI(!document.body.classList.contains('dark'));
}

function openMoreMenu() {
  const session = getCurrentSession();
  const summary = document.getElementById('moreAccountSummary');
  if (session) {
    const roleLabel = session.role === 'admin' ? 'Admin' : 'Karyawan';
    summary.textContent = `${session.name} · ${roleLabel}`;
  } else {
    summary.textContent = 'Belum ada sesi aktif';
  }
  updateMoreMenuBadges();
  document.getElementById('moreMenuModal').classList.add('show');
}

function closeMoreMenu() {
  document.getElementById('moreMenuModal').classList.remove('show');
}

function updateNavIndicator(pageId) {
  if (window.innerWidth < 840) return;
  const activeBtn = document.querySelector(`.tab-btn[data-page="${pageId}"]`);
  const indicator = document.getElementById('navIndicator');
  if (!activeBtn || !indicator) return;
  const nav = document.getElementById('bottomNav');
  const navRect = nav.getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();

  indicator.style.top = `${btnRect.top - navRect.top + 8}px`;
  indicator.style.height = `${btnRect.height - 16}px`;
  indicator.style.left = '0px';
  indicator.style.width = '3.5px';
}

function setActiveFilter(containerSelector, activeBtn) {
  document.querySelectorAll(`${containerSelector} .filter-btn`).forEach(b => b.classList.remove('active'));
  activeBtn.classList.add('active');
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById(pageId + 'Page');
  if (page) page.classList.add('active');

  document.querySelectorAll('.tab-btn[data-page]').forEach(btn => btn.classList.remove('active'));
  const tabBtn = document.querySelector(`.tab-btn[data-page="${pageId}"]`);
  if (tabBtn) tabBtn.classList.add('active');
  const moreMenuBtn = document.getElementById('moreMenuBtn');
  if (moreMenuBtn) moreMenuBtn.classList.toggle('active', pageId === 'kulakan' || pageId === 'riwayat');
  updateNavIndicator(pageId);
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (pageId === 'penjualan') {
    renderTodayLog();
    updatePlantList();
    if (window.innerWidth >= 840) {
      setTimeout(() => document.getElementById('plantSearch').focus(), 80);
    }
  }
  if (pageId === 'inventori') {
    const searchInput = document.getElementById('inventorySearch');
    if (searchInput) searchInput.value = '';
    renderInventoryList();
  }
  if (pageId === 'riwayat') {
    currentPage = 1;
    renderRiwayatTable();
  }
  if (pageId === 'kulakan') renderKulakan();
  if (pageId === 'pesanan') renderPesanan();
  if (pageId === 'dashboard') updateDashboard();
}

// ==================== INIT & KEYBOARD SHORTCUTS ====================
document.addEventListener('DOMContentLoaded', () => {
  window.filterMode = 'belum';
  window.kulakanFilterMode = 'belum';

  initDarkMode();
  initAuth();
  updateSyncBadge();
  updatePlantList();
  refreshQuickItems();
  renderCart();
  updateDashboard();
  renderKulakan();
  updateMoreMenuBadges();
  renderPesanan();
  renderTodayLog();
  renderPengeluaran();
  updateNavIndicator('dashboard');

  window.addEventListener('online', () => {
    updateSyncBadge();
    scheduleAutoSync(true);
  });
  window.addEventListener('offline', updateSyncBadge);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleAutoSync();
  });
  document.getElementById('syncStatusBtn').addEventListener('click', async () => {
    if (!navigator.onLine) {
      showToast('Perangkat offline. Data otomatis dikirim saat online.', true);
      return;
    }
    const btn = document.getElementById('syncStatusBtn');
    btn.disabled = true;
    showToast('Menyinkronkan antrean dan mengambil data terbaru...');
    try {
      const result = await syncAllData({ force: true });
      if (result.status === 'partial') {
        throw result.error || new Error('Sebagian antrean gagal dikirim');
      }
      if (result.status === 'queued') {
        showToast(`${result.sent} antrean terkirim; ${result.pending} masih menunggu`, true);
      } else if (result.status === 'offline') {
        showToast('Perangkat offline. Data menunggu koneksi.', true);
      } else {
        const received = result.received || {};
        showToast(`Tersinkron: ${result.sent} antrean; ${received.inventori} stok, ${received.kulakan} kulakan, ${received.pesanan} pesanan, ${received.transaksi} transaksi ditarik`);
      }
    } catch (error) {
      showToast(`Sinkronisasi gagal: ${error.message || error}`, true);
    } finally {
      btn.disabled = false;
      updateSyncBadge();
    }
  });

  document.getElementById('addItemBtn').addEventListener('click', addToCart);
  document.getElementById('sendWABtn').addEventListener('click', sendWA);

  const plantSearchEl = document.getElementById('plantSearch');
  const itemQtyEl = document.getElementById('itemQty');

  plantSearchEl.addEventListener('input', function() {
    const val = this.value.trim();
    const match = getInventory().find(i => i.name.toLowerCase() === val.toLowerCase());
    if (match) {
      selectedPlantId = match.id;
      document.getElementById('itemPrice').value = match.price;
      if (!itemQtyEl.value || parseInt(itemQtyEl.value, 10) <= 0) {
        itemQtyEl.value = 1;
      }
      document.getElementById('addItemBtn').disabled = false;
    } else {
      selectedPlantId = null;
      document.getElementById('itemPrice').value = '';
      document.getElementById('addItemBtn').disabled = true;
    }
  });

  [plantSearchEl, itemQtyEl].forEach(el => {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && selectedPlantId) {
        e.preventDefault();
        addToCart();
      }
    });
  });

  document.getElementById('editStockInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEditStock();
    }
  });

  document.getElementById('applyFilterBtn').addEventListener('click', () => {
    currentPage = 1;
    renderRiwayatTable();
  });

  document.getElementById('addPlantBtn').addEventListener('click', () => {
    if (!isAdmin()) {
      showToast('Tambah tanaman khusus Admin', true);
      return;
    }
    const name = document.getElementById('newName').value.trim();
    const price = parseInt(document.getElementById('newPrice').value, 10);
    const stock = parseInt(document.getElementById('newStock').value, 10);
    if (!name || isNaN(price) || price < 0 || isNaN(stock) || stock < 0) {
      showToast('Nama, harga, dan stok harus valid', true);
      return;
    }
    const inv = getInventory();
    inv.push({ id: Date.now(), name, price, stock });
    saveInventory(inv);
    document.getElementById('newName').value = '';
    document.getElementById('newPrice').value = '';
    document.getElementById('newStock').value = '';
    renderInventoryList();
    updateDashboard();
    showToast('Tanaman ditambahkan');
  });

  document.querySelectorAll('.tab-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => showPage(btn.dataset.page));
  });

  document.getElementById('moreMenuBtn').addEventListener('click', openMoreMenu);
  document.getElementById('moreMenuCloseBtn').addEventListener('click', closeMoreMenu);
  document.getElementById('moreMenuCloseIcon').addEventListener('click', closeMoreMenu);
  document.getElementById('moreMenuModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeMoreMenu();
  });
  document.getElementById('moreKulakanBtn').addEventListener('click', () => {
    closeMoreMenu();
    showPage('kulakan');
  });
  document.getElementById('moreRiwayatBtn').addEventListener('click', () => {
    closeMoreMenu();
    showPage('riwayat');
  });
  document.getElementById('moreAccountBtn').addEventListener('click', () => {
    closeMoreMenu();
    openAccountModal();
  });
  document.getElementById('moreLogoutBtn').addEventListener('click', () => {
    closeMoreMenu();
    logoutUser();
  });

  document.getElementById('filterBelumBtn').addEventListener('click', function() {
    window.filterMode = 'belum';
    setActiveFilter('#pesananPage', this);
    renderPesanan();
  });
  document.getElementById('filterSemuaBtn').addEventListener('click', function() {
    window.filterMode = 'semua';
    setActiveFilter('#pesananPage', this);
    renderPesanan();
  });

  document.getElementById('filterKulakanBelumBtn').addEventListener('click', function() {
    window.kulakanFilterMode = 'belum';
    setActiveFilter('#kulakanPage', this);
    renderKulakan();
  });
  document.getElementById('filterKulakanSemuaBtn').addEventListener('click', function() {
    window.kulakanFilterMode = 'semua';
    setActiveFilter('#kulakanPage', this);
    renderKulakan();
  });

  document.getElementById('editStockSave').addEventListener('click', saveEditStock);
  document.getElementById('editStockCancel').addEventListener('click', closeEditStockModal);
  document.getElementById('detailCloseBtn').addEventListener('click', () => {
    document.getElementById('detailModal').classList.remove('show');
  });

  // Pintasan keyboard desktop: Alt + 1..6 pindah tab (hanya jika sudah login), Esc tutup modal
  document.addEventListener('keydown', (e) => {
    if (!isAuthenticated()) return;

    if (e.key === 'Escape') {
      closeMoreMenu();
      document.getElementById('customModal').classList.remove('show');
      closeEditStockModal();
      closeAccountModal();
      document.getElementById('detailModal').classList.remove('show');
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const pages = ['dashboard', 'penjualan', 'kulakan', 'pesanan', 'inventori', 'riwayat'];
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < pages.length) {
        e.preventDefault();
        showPage(pages[idx]);
      }
    }
  });
});

window.addEventListener('resize', () => {
  const activePage = document.querySelector('.page.active');
  if (activePage) {
    const pageId = activePage.id.replace('Page', '');
    updateNavIndicator(pageId);
    if (pageId === 'dashboard') updateDashboard();
  }
});
