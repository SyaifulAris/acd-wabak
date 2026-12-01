/* ACD Wabak — penyegerakan berbilang peranti melalui Google Apps Script (Google Sheet) */
'use strict';
const Sync = (() => {
  let busy = false, timer = null, debounce = null;
  const state = { online: navigator.onLine, status: 'idle', msg: '' };
  const listeners = [];
  const emit = () => listeners.forEach(fn => { try { fn(state); } catch (e) { } });
  const set = (status, msg) => { state.status = status; state.msg = msg || ''; emit(); };

  async function api(action, payload = {}, url, key) {
    url = (url || DB.settings.syncUrl || '').trim();
    if (!url) throw new Error('URL pelayan (Apps Script) belum ditetapkan di Tetapan.');
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 45000);
    try {
      // text/plain mengelakkan CORS preflight; Apps Script membaca e.postData.contents
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action, key: key ?? DB.settings.teamKey }, payload)), signal: ctrl.signal, redirect: 'follow' });
      const txt = await res.text();
      let j; try { j = JSON.parse(txt); } catch (e) { throw new Error(txt.includes('<html') ? 'Pelayan memulangkan halaman HTML — pastikan Web App di-deploy dengan akses "Anyone" dan URL berakhir /exec.' : 'Respons pelayan tidak sah.'); }
      if (!j.ok) throw new Error(j.error || 'Ralat pelayan');
      return j;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Tamat masa sambungan ke pelayan.');
      if (e instanceof TypeError) throw new Error('Tidak dapat menghubungi pelayan (semak internet / URL).');
      throw e;
    } finally { clearTimeout(to); }
  }

  async function run(opts = {}) {
    if (busy) return; if (!DB.settings.syncUrl) { set('off'); return; }
    if (!navigator.onLine) { set('offline', 'Luar talian'); return; }
    busy = true; set('busy', 'Menyegerak…');
    try {
      // 1) push perubahan tempatan
      const dirty = DB.dirtyList();
      for (let i = 0; i < dirty.length; i += 150) {
        const batch = dirty.slice(i, i + 150);
        const r = await api('push', { records: batch });
        (r.accepted || []).forEach(id => { const rec = DB.all[id]; if (rec && batch.find(b => b.id === id && b.u === rec.u)) delete DB.sync.dirty[id]; });
        if (r.newer && r.newer.length) { r.newer.forEach(x => delete DB.sync.dirty[x.id]); DB.merge(r.newer, { src: 'sync', force: true }); }
        DB.persist();
      }
      // 2) pull setiap wabak yang disertai
      const obs = new Set(DB.outbreaks().map(o => o.id)); if (opts.ob) obs.add(opts.ob);
      let got = 0;
      for (const ob of obs) {
        const r = await api('pull', { ob, since: DB.sync.lastRev[ob] || 0 });
        got += DB.merge(r.records, { src: 'sync' });
        DB.sync.lastRev[ob] = r.rev || DB.sync.lastRev[ob] || 0;
      }
      DB.sync.lastSync = Date.now(); DB.sync.lastError = null; DB.persist();
      set('ok', got ? `${got} rekod diterima` : 'Terkini');
    } catch (e) {
      DB.sync.lastError = e.message; DB.persist(); set('error', e.message);
    } finally { busy = false; }
  }

  function soon() { clearTimeout(debounce); debounce = setTimeout(() => run(), 2500); }
  function start() {
    clearInterval(timer);
    timer = setInterval(() => { if (DB.settings.autoSync && document.visibilityState === 'visible') run(); }, 30000);
    window.addEventListener('online', () => { state.online = true; run(); });
    window.addEventListener('offline', () => { state.online = false; set('offline', 'Luar talian'); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && DB.settings.autoSync) run(); });
    DB.on(src => { if (src === 'local' && DB.settings.autoSync) soon(); });
    if (DB.settings.syncUrl) run(); else set('off');
  }

  /** Pautan sertai: #join=<base64url JSON> */
  const b64e = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  function joinLink(ob) {
    const local = !location.hostname || location.hostname === 'localhost' || location.protocol === 'capacitor:';
    const base = local ? 'https://syaifularis.github.io/acd-wabak/' : location.href.split('#')[0].split('?')[0];
    return base + '#join=' + b64e(JSON.stringify({ s: DB.settings.syncUrl, k: DB.settings.teamKey, o: ob ? ob.id : '', n: ob ? ob.d.name : '' }));
  }
  function parseJoin(hash) {
    const m = (hash || '').match(/join=([A-Za-z0-9_-]+)/); if (!m) return null;
    try { return JSON.parse(b64d(m[1])); } catch (e) { return null; }
  }
  return { api, run, soon, start, state, on: fn => listeners.push(fn), joinLink, parseJoin };
})();
