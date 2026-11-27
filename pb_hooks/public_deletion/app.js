(() => {
  'use strict';
  const element = (id) => document.getElementById(id);
  let session = null;
  let request = null;
  let deleted = false;
  let recovery = null;
  let generation = 0;
  const controllers = new Set();
  let busy = false;
  function message(text) { element('message').textContent = text; }
  function render() {
    element('login-form').hidden = !!session || deleted || !!recovery;
    element('recovery-panel').hidden = !recovery;
    element('recovery-email-form').hidden = !!recovery?.challengeId;
    element('recovery-code-form').hidden = !recovery?.challengeId || !!recovery?.grant;
    element('recovery-password-form').hidden = !recovery?.grant;
    element('account-panel').hidden = !session;
    element('deleted-panel').hidden = !deleted;
    element('account-email').textContent = session?.email || '';
    element('request-delete').hidden = !!request;
    element('request-status').textContent = request
      ? `Menunggu diproses. Nomor permintaan: ${request.id}. Diterima: ${new Date(request.requestedAt).toLocaleString('id-ID')}. Akun belum dihapus. Pemrosesan otomatis dalam satu menit saat layanan tersedia.` : '';
    document.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
    const remaining = Math.max(0, Math.ceil(((recovery?.resendAt || 0) - Date.now()) / 1000));
    element('resend-code').disabled = busy || remaining > 0;
    element('resend-code').textContent = remaining ? `Kirim ulang dalam ${remaining} detik` : 'Kirim ulang kode';
  }
  async function api(path, body, token) {
    if (location.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
      throw new Error('secure_transport_required');
    }
    const controller = new AbortController();
    const started = generation;
    controllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? {Authorization: token} : {}) },
        ...(body === undefined ? {} : {body: JSON.stringify(body)}),
        signal: controller.signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
      });
      if (started !== generation) throw new Error('stale_session');
      if (!response.ok) throw Object.assign(new Error('request_failed'), {status: response.status});
      const result = response.status === 204 ? null : await response.json();
      if (started !== generation) throw new Error('stale_session');
      return result;
    } catch (error) {
      if (started !== generation) throw new Error('stale_session');
      throw error;
    } finally { clearTimeout(timeout); controllers.delete(controller); }
  }
  async function run(action, context = 'status') {
    if (busy) return;
    busy = true;
    const started = generation;
    message('Menghubungi server…');
    render();
    try { await action(); }
    catch (error) {
      if (started !== generation) return;
      message(context === 'login' && (error.status === 400 || error.status === 401)
        ? 'Email atau kata sandi tidak sesuai. Periksa kembali isian Anda.'
        : error.status === 429 ? 'Terlalu banyak percobaan. Tunggu beberapa saat, lalu coba lagi.'
        : context === 'code' && error.status === 400 ? 'Kode salah atau sudah kedaluwarsa. Periksa kode atau minta kode baru.'
        : context === 'reset' && error.status === 400 ? 'Pemulihan tidak valid atau kedaluwarsa. Kembali ke login lalu minta kode baru.'
        : error.message === 'secure_transport_required' ? 'Halaman harus dibuka melalui HTTPS sebelum Anda memasukkan akun.'
        : error.message === 'session_expired' ? 'Sesi telah berakhir. Masuk lagi untuk memeriksa status permintaan.'
        : context === 'submit' ? 'Status pengiriman belum dapat dipastikan. Gunakan Periksa status sebelum mencoba mengirim ulang.'
        : 'Server belum dapat dijangkau. Periksa koneksi, lalu coba lagi.');
    } finally { if (started === generation) { busy = false; render(); } }
  }
  function readRequest(result) {
    const value = result?.request;
    if (value === null) return null;
    if (!value || !/^[a-z0-9]{15}$/.test(value.id) || value.status !== 'pending' ||
        !Number.isSafeInteger(value.requestedAt) || value.requestedAt < 1) throw new Error('invalid_response');
    return value;
  }
  async function accountRequest(body) {
    const current = session;
    try {
      return await api('/api/jadwalin/account/deletion-request', body, current.token);
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) throw error;
      const state = await api('/api/jadwalin/account/deletion-state', {owner: current.owner});
      if (state?.deleted === true) {
        deleted = true;
        session = null;
        request = null;
        message('Penghapusan telah selesai.');
        return null;
      }
      if (state?.deleted !== false) throw new Error('invalid_response');
      session = null;
      request = null;
      throw new Error('session_expired');
    }
  }
  async function refreshStatus() {
    const result = await accountRequest();
    if (deleted) return;
    request = readRequest(result);
    message(request ? 'Permintaan telah diterima server.' : 'Belum ada permintaan penghapusan.');
  }
  element('login-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const result = await api('/api/collections/users/auth-with-password', {
        identity: element('email').value.trim(), password: element('password').value,
      });
      if (typeof result.token !== 'string' || !result.token || !/^[a-z0-9]{15}$/.test(result.record?.id)) throw new Error('invalid_response');
      session = {token: result.token, owner: result.record.id, email: result.record.email};
      element('password').value = '';
      await refreshStatus();
    }, 'login');
  });
  element('request-delete').addEventListener('click', () => {
    if (!busy && session && !request) element('confirmation').showModal();
  });
  element('cancel-delete').addEventListener('click', () => element('confirmation').close());
  element('confirm-delete').addEventListener('click', () => {
    if (busy || !session || request || !element('confirmation').open) return;
    element('confirmation').close();
    run(async () => {
      const result = await accountRequest({});
      if (deleted) return;
      request = readRequest(result);
      if (!request) throw new Error('invalid_response');
      message('Permintaan telah diterima server.');
    }, 'submit');
  });
  element('refresh-status').addEventListener('click', () => run(refreshStatus));
  element('logout').addEventListener('click', () => {
    session = null;
    request = null;
    element('login-form').reset();
    message('Anda telah keluar dari halaman ini.');
    render();
  });
  function clearRecovery() {
    recovery = null;
    for (const id of ['recovery-email-form', 'recovery-code-form', 'recovery-password-form']) element(id).reset();
  }
  element('forgot-password').addEventListener('click', () => {
    element('recovery-email').value = element('email').value;
    element('password').value = '';
    recovery = {};
    message('Gunakan email yang terdaftar di Jadwalin.');
    render();
    element('recovery-email').focus();
  });
  element('back-login').addEventListener('click', () => {
    clearRecovery(); message('Masuk untuk melanjutkan penghapusan.'); render(); element('email').focus();
  });
  async function requestCode() {
    const email = recovery.email || element('recovery-email').value.trim().toLowerCase();
    const result = await api('/api/jadwalin/auth/request-code', {email, purpose:'passwordRecovery'});
    if (!/^[a-z0-9]{15}$/.test(result?.challengeId)) throw new Error('invalid_response');
    recovery = {email, challengeId:result.challengeId, resendAt:Date.now() + 60000};
    element('recovery-code').value = '';
    message('Jika email terdaftar, kode pemulihan akan dikirim.');
  }
  element('recovery-email-form').addEventListener('submit', (event) => { event.preventDefault(); run(requestCode, 'code'); });
  element('resend-code').addEventListener('click', () => { if (Date.now() >= recovery.resendAt) run(requestCode, 'code'); });
  element('recovery-code-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const result = await api('/api/jadwalin/auth/verify-code', {
        email:recovery.email, purpose:'passwordRecovery', challengeId:recovery.challengeId, code:element('recovery-code').value,
      });
      if (typeof result?.grant !== 'string' || result.grant.length !== 64 || result.challengeId !== recovery.challengeId) throw new Error('invalid_response');
      recovery.grant = result.grant;
      element('recovery-code').value = '';
      message('Kode terverifikasi. Tentukan kata sandi baru.');
    }, 'code');
  });
  element('recovery-password-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (element('new-password').value !== element('confirm-password').value) {
      message('Konfirmasi kata sandi belum sesuai.'); element('confirm-password').focus(); return;
    }
    run(async () => {
      await api('/api/jadwalin/auth/reset-password', {challengeId:recovery.challengeId, grant:recovery.grant,
        password:element('new-password').value, passwordConfirm:element('confirm-password').value});
      element('email').value = recovery.email;
      clearRecovery();
      message('Kata sandi diperbarui. Masuk untuk melanjutkan penghapusan.');
    }, 'reset');
  });
  setInterval(() => { if (recovery && !busy) render(); }, 1000);
  setInterval(() => { if (session && request && !document.hidden) run(refreshStatus); }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session) run(refreshStatus);
  });
  // A browser back/forward cache must not retain an authenticated deletion page.
  window.addEventListener('pagehide', () => {
    generation++;
    for (const controller of controllers) controller.abort();
    session = null;
    request = null;
    deleted = false;
    busy = false;
    clearRecovery();
    element('login-form').reset();
    element('confirmation').close();
    message('Masuk untuk melanjutkan penghapusan.');
    render();
  });
  render();
})();
