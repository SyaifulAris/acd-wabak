/* ACD Wabak — storan tempatan (offline-first) */
'use strict';
const DB = (() => {
  const K_SET = 'acd.settings', K_REC = 'acd.records', K_SYNC = 'acd.sync';
  const load = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  const save = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { alert('Storan peranti penuh atau disekat: ' + e.message + '\nSila eksport backup dan padam wabak lama.'); return false; }
  };
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });

  const settings = Object.assign({
    userName: '', position: '', unit: 'CDC', pkd: '', phone: '',
    syncUrl: '', teamKey: '', autoSync: true, currentOb: null, deviceId: null
  }, load(K_SET, {}));
  if (!settings.deviceId) { settings.deviceId = 'dev-' + uid().slice(0, 8); save(K_SET, settings); }

  let records = load(K_REC, {});
  const sync = Object.assign({ lastRev: {}, dirty: {}, lastSync: null, lastError: null }, load(K_SYNC, {}));
  const listeners = [];
  let batching = 0;

  function persist() { if (batching) return; save(K_REC, records); save(K_SYNC, sync); }
  function saveSettings() { save(K_SET, settings); }
  function emit(src) { if (batching) return; listeners.forEach(fn => { try { fn(src); } catch (e) { console.error(e); } }); }

  function put(type, ob, d, id) {
    const prev = id ? records[id] : null;
    const rid = id || (type.slice(0, 2) + '_' + uid());
    const rec = {
      id: rid, type, ob: ob || rid,
      u: Math.max(Date.now(), prev ? prev.u + 1 : 0),
      by: settings.userName || '', unit: settings.unit || '', dev: settings.deviceId,
      c: prev ? (prev.c || prev.u) : Date.now(), cby: prev ? (prev.cby || prev.by) : (settings.userName || ''),
      del: 0, d
    };
    records[rid] = rec; sync.dirty[rid] = 1; persist(); emit('local');
    return rec;
  }
  function remove(id) {
    const r = records[id]; if (!r) return;
    r.del = 1; r.u = Math.max(Date.now(), r.u + 1); r.dev = settings.deviceId; r.by = settings.userName || r.by;
    sync.dirty[id] = 1; persist(); emit('local');
  }
  /** Gabung rekod dari pelayan / import. Last-write-wins mengikut u. */
  function merge(list, opts = {}) {
    let n = 0;
    (list || []).forEach(rec => {
      if (!rec || !rec.id) return;
      const local = records[rec.id];
      if (local && sync.dirty[rec.id] && local.u > rec.u) return; // perubahan tempatan lebih baharu
      if (!local || rec.u >= local.u || opts.force) {
        records[rec.id] = rec; n++;
        if (local && sync.dirty[rec.id] && rec.u >= local.u) delete sync.dirty[rec.id];
        if (opts.markDirty) sync.dirty[rec.id] = 1;
      }
    });
    if (n) { persist(); emit(opts.src || 'merge'); }
    return n;
  }
  function purgeOutbreak(ob) {
    Object.keys(records).forEach(id => { if (records[id].ob === ob) { delete records[id]; delete sync.dirty[id]; } });
    delete sync.lastRev[ob];
    if (settings.currentOb === ob) { settings.currentOb = null; saveSettings(); }
    persist(); emit('local');
  }
  /** Jalankan banyak operasi tulis sekali gus (simpan & render sekali sahaja) */
  function batch(fn) {
    batching++;
    try { return fn(); } finally { batching--; if (!batching) { persist(); emit('local'); } }
  }
  const get = id => records[id] && !records[id].del ? records[id] : null;
  const list = (type, ob) => Object.values(records).filter(r => r.type === type && !r.del && (ob === undefined || r.ob === ob));
  const outbreaks = () => list('outbreak').sort((a, b) => b.u - a.u);
  const current = () => settings.currentOb ? get(settings.currentOb) : null;
  const dirtyList = () => Object.keys(sync.dirty).map(id => records[id]).filter(Boolean);

  return {
    uid, settings, sync, saveSettings, persist, batch, put, remove, merge, purgeOutbreak,
    get, list, outbreaks, current, dirtyList, on: fn => listeners.push(fn), emit,
    get all() { return records; }
  };
})();
