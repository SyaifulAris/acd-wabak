/* ACD Wabak — antara muka aplikasi */
'use strict';
const APP_VERSION = '1.0.0';
const REPO = 'SyaifulAris/acd-wabak';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const pad = n => String(n).padStart(2, '0');
const today = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const nowHM = () => { const t = new Date(); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const lines = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
const main = $('#main');
const UNITS = ['CDC', 'Vektor', 'Perubatan', 'Kesihatan Persekitaran', 'Keselamatan & Kualiti Makanan', 'Makmal', 'Pendidikan Kesihatan', 'Lain-lain'];
const TREAT = ['Tiada', 'Pesakit Luar', 'Dimasukkan Wad', 'Meninggal Dunia'];
const SAMPLE_TYPES = ['Klinikal – Najis', 'Klinikal – Rectal swab', 'Klinikal – Muntah', 'Klinikal – Darah', 'Klinikal – Swab tekak/nasofarinks', 'Makanan – Sampel lebihan', 'Makanan – Bahan mentah', 'Air', 'Swab tangan pengendali makanan', 'Swab permukaan/peralatan', 'Ais', 'Lain-lain'];

let F = null;           // keadaan borang semasa
let editing = false;    // sedang dalam borang (elak render semula oleh sync)
const ui = { foodAll: false, respQ: '', respFilter: 'all', lapTab: 'env', repTab: 'spot', repText: {}, epiIv: 0, sitNo: null };
let deferredInstall = null;

/* ---------- utiliti UI ---------- */
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }
function modal(html, mount) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  if (mount) mount(m.firstElementChild, close);
  return close;
}
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
async function download(blob, name) {
  if (isNative()) { // APK Android: simpan ke cache & buka menu Kongsi (Drive, WhatsApp, Fail)
    try {
      const P = window.Capacitor.Plugins;
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
      const w = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
      await P.Share.share({ title: name, url: w.uri, dialogTitle: 'Simpan / kongsi ' + name });
      return;
    } catch (e) { if (!/cancel/i.test(e && e.message)) alert('Tidak dapat menyimpan fail dalam APK: ' + (e && e.message) + '\nGuna versi web untuk muat turun.'); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Disalin ke papan klip'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Disalin'); }
}
const opt = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + list.map(v => { const [val, lab] = Array.isArray(v) ? v : [v, v]; return `<option value="${esc(val)}"${String(val) === String(sel ?? '') ? ' selected' : ''}>${esc(lab)}</option>`; }).join('');
const fld = (label, inner, req) => `<label class="f"><span>${label}${req ? ' <em>*</em>' : ''}</span>${inner}</label>`;
const inp = (k, v, type = 'text', extra = '') => `<input type="${type}" data-f="${k}" value="${esc(v ?? '')}" ${extra}>`;
const ta = (k, v, extra = '') => `<textarea data-f="${k}" ${extra}>${esc(v ?? '')}</textarea>`;
const sel = (k, list, v, blank) => `<select data-f="${k}">${opt(list, v, blank)}</select>`;
const seg = (k, v, opts) => `<div class="seg" data-seg="${k}">${opts.map(([val, lab, cls]) => `<button type="button" data-v="${val}" class="${cls || ''}${v === val ? ' on' : ''}">${lab}</button>`).join('')}</div>`;
const fD = Report.fD, fDT = Report.fDT, pct = Report.pct, num = Report.num;

function obCtx(ob) {
  ob = ob || DB.current(); if (!ob) return null;
  return { ob, resps: DB.list('resp', ob.id), env: DB.get('env_' + ob.id), vec: DB.get('vec_' + ob.id), samples: DB.list('sample', ob.id), actions: DB.list('action', ob.id) };
}
function needOb() {
  return `<div class="card center"><p class="muted">Tiada wabak dipilih.</p><a class="btn p" href="#/wabak">Pilih / cipta wabak</a></div>`;
}

/* ---------- penghala ---------- */
function parseHash() { const h = location.hash.replace(/^#\/?/, ''); const [v, a, b] = h.split('/'); return { view: v || 'wabak', arg: a, arg2: b }; }
const VIEWS = {};
function render() {
  const r = parseHash();
  if (r.view.startsWith('join=')) return;
  editing = ['obedit', 'respedit'].includes(r.view);
  const fn = VIEWS[r.view] || VIEWS.wabak;
  const t = r.view === 'obedit' ? 'wabak' : r.view === 'respedit' ? 'resp' : r.view;
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === t));
  header();
  main.innerHTML = fn(r.arg, r.arg2);
  if (fn.after) fn.after(r.arg, r.arg2);
  if (!render._keepScroll) window.scrollTo(0, 0);
  render._keepScroll = false;
}
function rerender() { render._keepScroll = true; render(); }
function header() {
  const ob = DB.current();
  $('#obName').textContent = ob ? ob.d.name || 'Wabak tanpa nama' : 'Tiada wabak dipilih';
  pill(Sync.state);
}
function pill(st) {
  const p = $('#syncPill'); const n = Object.keys(DB.sync.dirty).length;
  p.className = 'pill ' + (DB.settings.syncUrl ? (navigator.onLine ? st.status : 'offline') : '');
  const lab = !DB.settings.syncUrl ? 'Peranti sahaja' : !navigator.onLine ? `Luar talian${n ? ' · ' + n : ''}` : st.status === 'busy' ? 'Menyegerak…' : st.status === 'error' ? 'Ralat sync' : n ? `${n} belum sync` : 'Disegerak';
  p.querySelector('span').textContent = lab;
}

/* ---------- PAPARAN: WABAK ---------- */
VIEWS.wabak = () => {
  const obs = DB.outbreaks(), cur = DB.current(), s = DB.settings;
  let h = `<h2 class="vt">Siasatan Wabak</h2>`;
  if (!s.userName) h += `<div class="alert info">Lengkapkan <b>profil anda</b> (nama, unit, PKD) di <a href="#/tetapan">Tetapan</a> supaya laporan memaparkan penyedia laporan.</div>`;
  if (!s.syncUrl) h += `<div class="alert warn">Data kini disimpan <b>dalam peranti ini sahaja</b>. Untuk kongsi data dengan pasukan di beberapa peranti, sambungkan pelayan di <a href="#/tetapan">Tetapan → Penyegerakan</a>.</div>`;
  if (cur) {
    const c = obCtx(cur), ctx = Stats.analyze(cur, c.resps);
    h += `<div class="card"><h3>${esc(cur.d.name)} <span class="sp"></span>${statusBadge(cur.d.status)}</h3>
      <div class="muted small">${esc(cur.d.place || '')}${cur.d.district ? ', ' + esc(cur.d.district) : ''} · ${esc(cur.d.disease || '')}</div>
      <div class="kpis" style="margin-top:12px">
        <div class="kpi"><b>${ctx.nResp}</b><span>Responden</span></div>
        <div class="kpi red"><b>${ctx.nCases}</b><span>Kes</span></div>
        <div class="kpi"><b>${pct(ctx.popTotal ? ctx.arPop : ctx.arResp)}</b><span>AR ${ctx.popTotal ? '(populasi)' : '(responden)'}</span></div>
        <div class="kpi amb"><b>${ctx.admitted}</b><span>Dimasukkan wad</span></div>
      </div>
      <div class="btns"><a class="btn p" href="#/respedit/new">+ Responden</a><a class="btn" href="#/obedit/${cur.id}">Edit maklumat wabak</a><a class="btn" href="#/analisis">Analisis</a><a class="btn" href="#/laporan">Laporan</a></div></div>`;
  }
  h += `<div class="card"><h3>Senarai wabak <span class="sp"></span><a class="btn p sm" href="#/obedit/new">+ Baharu</a></h3>`;
  if (!obs.length) h += `<p class="muted">Belum ada wabak. Cipta wabak baharu, guna templat Google Form, atau sertai wabak pasukan anda.</p>`;
  h += `<div class="list">` + obs.map(o => {
    const n = DB.list('resp', o.id), k = n.filter(r => Stats.isCase(r.d)).length;
    return `<div class="it" data-act="pickOb" data-id="${o.id}"><div class="m"><b>${esc(o.d.name || 'Tanpa nama')}</b><small>${esc(o.d.place || '')} · ${n.length} responden · ${k} kes · dikemaskini ${fDT(new Date(o.u))}</small></div>${o.id === s.currentOb ? '<span class="badge p">Dipilih</span>' : statusBadge(o.d.status)}</div>`;
  }).join('') + `</div>`;
  h += `<div class="btns"><button class="btn" data-act="tplSmss">Templat: Borang Keracunan Makanan SM Sains Segamat</button>${s.syncUrl ? '<button class="btn" data-act="serverList">Sertai wabak dari pelayan</button>' : ''}<button class="btn" data-act="training">Muat data latihan (simulasi)</button></div></div>`;
  h += `<div class="card"><h3>Cara guna ringkas</h3><ol class="steps small">
    <li><b>Wabak</b> – cipta wabak (lokasi, populasi berisiko, definisi kes, menu/pendedahan).</li>
    <li><b>Responden</b> – isi borang ACD setiap individu (atau import respons Google Form).</li>
    <li><b>Lapangan</b> – rekod penemuan persekitaran, vektor, sampel makmal & tindakan.</li>
    <li><b>Analisis</b> – AR, lengkung epidemik, gejala, RR makanan & tempoh inkubasi dikira automatik.</li>
    <li><b>Laporan</b> – jana SPOTREP, SITREP & laporan penuh; salin ke WhatsApp, cetak PDF atau Word.</li></ol></div>`;
  return h;
};
const statusBadge = s => `<span class="badge ${s === 'Tamat' ? 'grn' : s === 'Terkawal' ? 'amb' : 'red'}">${esc(s || 'Aktif')}</span>`;

/* ---------- PAPARAN: EDIT WABAK ---------- */
VIEWS.obedit = (id) => {
  const ob = id && id !== 'new' ? DB.get(id) : null;
  if (!F || F._for !== (id || 'new')) {
    F = ob ? clone(ob.d) : (VIEWS.obedit._preset ? VIEWS.obedit._preset : Templates.blank('food'));
    VIEWS.obedit._preset = null;
    F._for = id || 'new';
    F._mealsText = (F.meals || []).map(m => (m.items || []).map(i => i.name).join('\n'));
  }
  const food = F.kind === 'food';
  let h = `<h2 class="vt"><a href="#/wabak" class="btn sm">←</a> ${ob ? 'Edit wabak' : 'Wabak baharu'}</h2>`;
  h += `<div class="card"><h3>Maklumat asas</h3>
    ${fld('Nama wabak / kejadian', inp('name', F.name, 'text', 'placeholder="cth: Keracunan Makanan SM Sains Segamat"'), 1)}
    <div class="row">${fld('Jenis', `<select data-f="kind" data-act-change="kind">${opt(Object.entries(Templates.KINDS).map(([k, v]) => [k, v.label]), F.kind)}</select>`)}${fld('Penyakit / diagnosis', inp('disease', F.disease))}</div>
    ${fld('Lokasi / institusi', inp('place', F.place, 'text', 'placeholder="cth: SM Sains Segamat (Dewan Makan)"'), 1)}
    ${fld('Alamat', inp('address', F.address))}
    <div class="row">${fld('Daerah', inp('district', F.district))}${fld('Negeri', inp('state', F.state))}${fld('PKD', inp('pkd', F.pkd))}</div></div>`;
  h += `<div class="card"><h3>Notifikasi</h3>
    <div class="row">${fld('Tarikh terima maklumat', inp('notifDate', F.notifDate, 'date'))}${fld('Masa', inp('notifTime', F.notifTime, 'time'))}</div>
    <div class="row">${fld('Sumber maklumat', inp('notifSource', F.notifSource, 'text', 'placeholder="cth: Pengetua / Hospital / e-Notifikasi"'))}${fld('Diterima oleh', inp('notifBy', F.notifBy))}</div>
    <div class="row">${fld('Tempoh pendedahan – mula', inp('expStart', F.expStart, 'date'))}${fld('Tamat', inp('expEnd', F.expEnd, 'date'))}</div></div>`;
  h += `<div class="card"><h3>Populasi berisiko <span class="sp"></span><button class="btn sm" data-act="popAdd">+ Kumpulan</button></h3>
    <p class="muted small">Nama kumpulan yang sama dengan pilihan "Pekerjaan" (cth: PELAJAR, GURU) membolehkan AR dikira mengikut kumpulan.</p>
    <div id="pops">${popsHtml()}</div></div>`;
  h += `<div class="card"><h3>Definisi kes & borang</h3>
    ${fld('Definisi kes', ta('caseDef', F.caseDef))}
    ${fld('Senarai gejala (satu baris satu gejala)', `<textarea data-f="_symText">${esc(F._symText ?? (F.symptoms || []).join('\n'))}</textarea>`)}
    <div class="row">${fld('Pilihan pekerjaan (satu baris satu)', `<textarea data-f="_occText">${esc(F._occText ?? (F.occupations || []).join('\n'))}</textarea>`)}
    <div>${fld('Label kumpulan', inp('groupLabel', F.groupLabel, 'text', 'placeholder="Tingkatan / Kelas / Wad / Blok"'))}${fld('Pilihan kumpulan (satu baris satu)', `<textarea data-f="_grpText">${esc(F._grpText ?? (F.groups || []).join('\n'))}</textarea>`)}</div></div></div>`;
  h += `<div class="card"><h3>${food ? 'Menu makanan / minuman' : 'Senarai pendedahan'} <span class="sp"></span><button class="btn sm" data-act="mealAdd">+ ${food ? 'Hidangan' : 'Kumpulan'}</button></h3>
    <p class="muted small">${food ? 'Setiap hidangan: tarikh & masa hidang (untuk kiraan tempoh inkubasi) dan senarai item (satu baris satu item).' : 'Cth: aktiviti, kelas, asrama, majlis yang dihadiri. Satu baris satu item.'}</p>
    <div id="meals">${mealsHtml()}</div></div>`;
  h += `<div class="card"><h3>Pengurusan</h3>
    <div class="row">${fld('Tempoh inkubasi maksimum (jam)', inp('incubMax', F.incubMax, 'number', 'min="0" inputmode="numeric"'))}${fld('Status wabak', sel('status', ['Aktif', 'Terkawal', 'Tamat'], F.status))}</div>
    ${fld('Pasukan siasatan', inp('team', F.team, 'text', 'placeholder="cth: Unit CDC, Vektor, FSQ, Pegawai Perubatan"'))}
    ${fld('Isu & cadangan (SITREP)', ta('issues', F.issues))}
    ${fld('Cadangan (laporan penuh; kosongkan untuk cadangan lalai)', ta('recommendations', F.recommendations, 'placeholder="Satu baris satu cadangan"'))}
    ${fld('Kesimpulan (kosongkan untuk draf automatik)', ta('conclusion', F.conclusion))}</div>`;
  h += `<div class="btns" style="margin-bottom:20px"><button class="btn p" data-act="obSave">Simpan</button><a class="btn" href="#/wabak">Batal</a>${ob ? '<button class="btn d" data-act="obDelete">Padam wabak</button>' : ''}</div>`;
  return h;
};
function popsHtml() {
  return (F.populations || []).map((p, i) => `<div class="row" style="align-items:center;margin-bottom:6px"><input type="text" data-pop="${i}" data-pk="group" value="${esc(p.group)}" placeholder="Kumpulan" style="flex:2"><input type="number" data-pop="${i}" data-pk="n" value="${esc(p.n)}" placeholder="Bilangan" inputmode="numeric" style="flex:1"><button class="btn sm d" data-act="popDel" data-i="${i}" style="flex:none">✕</button></div>`).join('') +
    `<div class="muted small">Jumlah: <b id="popTot">${(F.populations || []).reduce((s, p) => s + (+p.n || 0), 0)}</b> orang</div>`;
}
function mealsHtml() {
  const food = F.kind === 'food';
  return (F.meals || []).map((m, i) => `<div class="meal"><div class="mh">#${i + 1} <span class="sp"></span><button class="btn sm" data-act="mealUp" data-i="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm d" data-act="mealDel" data-i="${i}">✕</button></div>
    <div style="padding:10px 12px"><div class="row"><label class="f"><span>${food ? 'Hidangan' : 'Kumpulan'}</span><input type="text" data-meal="${i}" data-mk="label" value="${esc(m.label)}" placeholder="${food ? 'Sarapan / Makan Tengahari' : 'Pendedahan'}"></label>
    <label class="f"><span>Tarikh</span><input type="date" data-meal="${i}" data-mk="date" value="${esc(m.date)}"></label><label class="f"><span>Masa</span><input type="time" data-meal="${i}" data-mk="time" value="${esc(m.time)}"></label></div>
    <label class="f"><span>Item (satu baris satu)</span><textarea data-meal="${i}" data-mk="_items" rows="${Math.max(3, (F._mealsText[i] || '').split('\n').length + 1)}">${esc(F._mealsText[i] || '')}</textarea></label></div></div>`).join('') || `<p class="muted">Tiada ${food ? 'hidangan' : 'pendedahan'} lagi.</p>`;
}
function collectOb() {
  $$('[data-pop]').forEach(el => { const p = F.populations[+el.dataset.pop]; if (p) p[el.dataset.pk] = el.value; });
  $$('[data-meal]').forEach(el => { const i = +el.dataset.meal; if (!F.meals[i]) return; if (el.dataset.mk === '_items') F._mealsText[i] = el.value; else F.meals[i][el.dataset.mk] = el.value; });
}
function finalizeMeals() {
  F.meals = F.meals.map((m, i) => {
    const names = lines(F._mealsText[i]); const old = m.items || [];
    const items = names.map((n, k) => {
      if (old.length === names.length && old[k]) return { id: old[k].id, name: n };
      const ex = old.find(o => o.name === n); return ex ? { id: ex.id, name: n } : { id: Templates.iid(), name: n };
    });
    return { id: m.id || Templates.mid(), label: m.label || `Hidangan ${i + 1}`, date: m.date || '', time: m.time || '', items };
  });
}

/* ---------- PAPARAN: RESPONDEN ---------- */
VIEWS.resp = () => {
  const ob = DB.current(); if (!ob) return needOb();
  let rs = DB.list('resp', ob.id);
  const total = rs.length, cases = rs.filter(r => Stats.isCase(r.d)).length;
  const q = ui.respQ.toLowerCase();
  if (ui.respFilter === 'case') rs = rs.filter(r => Stats.isCase(r.d));
  if (ui.respFilter === 'non') rs = rs.filter(r => r.d.ill === 'N');
  if (ui.respFilter === 'mine') rs = rs.filter(r => r.dev === DB.settings.deviceId || r.cby === DB.settings.userName);
  if (q) rs = rs.filter(r => [r.d.name, r.d.ic, r.d.group, r.d.occ, r.d.phone].join(' ').toLowerCase().includes(q));
  rs.sort((a, b) => (b.c || b.u) - (a.c || a.u));
  let h = `<h2 class="vt">Responden <span class="sp"></span><span class="badge">${total}</span><span class="badge red">${cases} kes</span></h2>`;
  h += `<div class="card" style="padding:10px"><input type="search" id="respQ" placeholder="Cari nama / No. KP / kelas…" value="${esc(ui.respQ)}">
    <div class="subtabs" style="margin:10px 0 0">${[['all', 'Semua'], ['case', 'Kes'], ['non', 'Bukan kes'], ['mine', 'Rekod saya']].map(([k, l]) => `<button data-act="respFilter" data-k="${k}" class="${ui.respFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
  h += `<div class="card list" style="padding:4px 12px">` + (rs.slice(0, 400).map(r => {
    const d = r.d, k = Stats.isCase(d);
    return `<div class="it" data-act="respOpen" data-id="${r.id}"><div class="m"><b>${esc(d.name || '(tiada nama)')}</b><small>${esc([d.age ? d.age + ' thn' : '', d.sex, d.occ, d.group ? (ob.d.groupLabel || '') + ' ' + d.group : ''].filter(Boolean).join(' · '))}${k && d.onsetDate ? ' · onset ' + fD(d.onsetDate) + ' ' + (d.onsetTime || '') : ''}<br>oleh ${esc(r.cby || r.by || '-')}${r.unit ? ' (' + esc(r.unit) + ')' : ''}${d.src === 'gform' ? ' · Google Form' : ''}${DB.sync.dirty[r.id] ? ' · <b style="color:#d97706">belum sync</b>' : ''}</small></div>${k ? `<span class="badge red">KES</span>` : d.ill === 'N' ? '<span class="badge">Tidak</span>' : '<span class="badge amb">?</span>'}</div>`;
  }).join('') || '<p class="muted center">Tiada rekod.</p>') + (rs.length > 400 ? `<p class="muted center small">Memaparkan 400 daripada ${rs.length}. Guna carian.</p>` : '') + `</div>`;
  h += `<button class="fab" data-act="respNew" aria-label="Tambah responden">+</button>`;
  return h;
};
VIEWS.resp.after = () => {
  const q = $('#respQ'); if (!q) return;
  q.addEventListener('input', () => { ui.respQ = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#respQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); });
};

/* ---------- PAPARAN: BORANG RESPONDEN (ACD) ---------- */
VIEWS.respedit = (id) => {
  const ob = DB.current(); if (!ob) return needOb();
  const rec = id && id !== 'new' ? DB.get(id) : null;
  if (!F || F._for !== (id || 'new')) {
    F = rec ? clone(rec.d) : { name: '', ic: '', age: '', sex: '', occ: '', marital: '', group: '', phone: '', ill: '', onsetDate: '', onsetTime: '', firstSym: '', syms: [], symOther: '', treat: '', facility: '', exp: {}, otherFood: {}, note: '', complaint: '' };
    F.exp = F.exp || {}; F.otherFood = F.otherFood || {}; F.syms = F.syms || [];
    F._for = id || 'new';
  }
  const d = ob.d, food = d.kind === 'food';
  const occs = (d.occupations || []).slice(); if (F.occ && !occs.includes(F.occ)) occs.push(F.occ);
  const grps = (d.groups || []).slice(); if (F.group && !grps.includes(F.group)) grps.push(F.group);
  let h = `<h2 class="vt"><a href="#/resp" class="btn sm">←</a> ${rec ? 'Edit responden' : 'Responden baharu'}</h2>`;
  if (rec) h += `<p class="muted small" style="margin:-4px 2px 10px">Direkod oleh ${esc(rec.cby || rec.by || '-')} · dikemaskini ${fDT(new Date(rec.u))} oleh ${esc(rec.by || '-')}</p>`;
  h += `<div class="card"><h3>1. Demografi</h3>
    ${fld('Nama', inp('name', F.name, 'text', 'autocomplete="off"'), 1)}
    <div class="row">${fld('No. KP / Pasport', inp('ic', F.ic, 'text', 'placeholder="000000-00-0000" inputmode="numeric"'))}${fld('Umur (tahun)', inp('age', F.age, 'number', 'min="0" max="120" inputmode="numeric"'))}</div>
    <div class="row">${fld('Jantina', seg('sex', F.sex, [['L', 'Lelaki'], ['P', 'Perempuan']]))}${fld('No. telefon', inp('phone', F.phone, 'tel'))}</div>
    <div class="row">${fld('Pekerjaan', sel('occ', occs.concat(['Lain-lain']), F.occ, '— pilih —'))}${fld('Status perkahwinan', sel('marital', ['BERKAHWIN', 'BUJANG'], F.marital, '—'))}${fld(esc(d.groupLabel || 'Kumpulan'), sel('group', grps, F.group, '—'))}</div>
    <div id="occOtherBox" class="${F.occ === 'Lain-lain' ? '' : 'hide'}">${fld('Nyatakan pekerjaan', `<input type="text" id="occOther" value="">`)}</div></div>`;
  h += `<div class="card"><h3>2. Status sakit & gejala</h3>
    ${fld(food ? 'Ada mengalami keracunan makanan / bergejala?' : 'Ada mengalami gejala?', seg('ill', F.ill, [['Y', 'YA', 'y'], ['N', 'TIDAK', 'n']]), 1)}
    <div id="illBox" class="${F.ill === 'Y' ? '' : 'hide'}">
      <div class="row">${fld('Tarikh mula sakit (onset)', inp('onsetDate', F.onsetDate, 'date'), 1)}${fld('Masa mula sakit', inp('onsetTime', F.onsetTime, 'time'), 1)}</div>
      ${fld('Gejala terawal / pertama (pilih SATU)', `<div class="chips" data-chips1="firstSym">${(d.symptoms || []).map(s => `<button type="button" class="chip${F.firstSym === s ? ' on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>`)}
      ${fld('Gejala lain (boleh pilih lebih dari satu)', `<div class="chips" data-chips="syms">${(d.symptoms || []).map(s => `<button type="button" class="chip${F.syms.includes(s) ? ' on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>`)}
      ${fld('Gejala lain-lain (tulis)', inp('symOther', F.symOther))}
      <div class="row">${fld('Rawatan', sel('treat', TREAT, F.treat, '—'))}${fld('Fasiliti rawatan', inp('facility', F.facility, 'text', 'placeholder="Klinik / Hospital"'))}</div>
      <label class="f ${F.treat === 'Dimasukkan Wad' ? '' : 'hide'}" id="dischBox"><span><input type="checkbox" id="disch" ${F.discharged ? 'checked' : ''}> Sudah discaj dari wad</span></label>
    </div></div>`;
  const nItems = (d.meals || []).reduce((s, m) => s + m.items.length, 0);
  if (nItems) {
    const ans = Object.keys(F.exp).filter(k => F.exp[k]).length;
    h += `<div class="card"><h3>3. ${food ? 'Makanan / minuman yang diambil' : 'Pendedahan'} <span class="sp"></span><span class="badge p" id="expCount">${ans}/${nItems}</span></h3>
      <p class="muted small">Tandakan YA / TIDAK bagi setiap item. Tekan sekali lagi untuk kosongkan.</p>` +
      d.meals.map(m => `<div class="meal"><div class="mh">${esc(m.label)}${m.date ? ' · ' + fD(m.date) : ''}${m.time ? ' ' + esc(m.time) : ''}<span class="sp"></span><button type="button" class="btn sm" data-act="mealAll" data-m="${m.id}" data-v="Y">Semua Ya</button><button type="button" class="btn sm" data-act="mealAll" data-m="${m.id}" data-v="N">Semua Tidak</button></div>` +
        m.items.map(it => `<div class="fi"><span>${esc(it.name)}</span>${seg('exp:' + it.id, F.exp[it.id], [['Y', 'Ya', 'y'], ['N', 'Tidak', 'n']])}</div>`).join('') +
        (food ? `<div class="fi"><input type="text" data-other="${m.id}" value="${esc(F.otherFood[m.id] || '')}" placeholder="Makanan selain dewan makan (jika ada)"></div>` : '') + `</div>`).join('') + `</div>`;
  }
  h += `<div class="card"><h3>4. Catatan & aduan</h3>
    ${fld('Catatan (makanan/minuman lain yang disyaki)', ta('note', F.note))}
    ${fld('Aduan: makanan disyaki / keadaan premis / pengendali', ta('complaint', F.complaint, 'placeholder="Jika tiada, isi NIL"'))}</div>`;
  h += `<div class="btns" style="margin-bottom:24px"><button class="btn p" data-act="respSave">Simpan</button><button class="btn p" data-act="respSave" data-next="1">Simpan & baharu</button><a class="btn" href="#/resp">Batal</a>${rec ? '<button class="btn d" data-act="respDelete">Padam</button>' : ''}</div>`;
  return h;
};

/* ---------- PAPARAN: LAPANGAN ---------- */
VIEWS.lapangan = () => {
  const ob = DB.current(); if (!ob) return needOb();
  const c = obCtx(ob);
  const tabs = [['env', 'Persekitaran / FSQ'], ['vec', 'Vektor'], ['sample', `Sampel (${c.samples.length})`], ['action', `Tindakan (${c.actions.length})`]];
  let h = `<h2 class="vt">Siasatan lapangan</h2><div class="subtabs">${tabs.map(([k, l]) => `<button data-act="lapTab" data-k="${k}" class="${ui.lapTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (ui.lapTab === 'env') {
    F = clone(c.env ? c.env.d : {}) || {}; F._for = 'env';
    h += `<div class="card"><h3>Pemeriksaan premis / kesihatan persekitaran</h3>
      ${fld('Nama premis', inp('premise', F.premise))}
      <div class="row">${fld('Jenis premis', sel('premiseType', ['Kantin/Dewan makan institusi', 'Dapur asrama', 'Restoran/kedai makan', 'Katering', 'Gerai', 'Kilang makanan', 'Rumah (majlis)', 'Lain-lain'], F.premiseType, '—'))}${fld('Tarikh pemeriksaan', inp('inspDate', F.inspDate, 'date'))}</div>
      <div class="row">${fld('Pemeriksa', inp('inspector', F.inspector))}${fld('Gred / markah', inp('grade', F.grade, 'text', 'placeholder="cth: C (68%)"'))}</div>
      <div class="row">${fld('Bil. pengendali makanan', inp('handlers', F.handlers, 'number', 'min="0"'))}${fld('Sudah suntikan anti-tifoid', inp('handlersTyphoid', F.handlersTyphoid, 'number', 'min="0"'))}${fld('Hadir kursus pengendali', inp('handlersCourse', F.handlersCourse, 'number', 'min="0"'))}</div>
      ${fld('Bekalan air', inp('water', F.water))}
      ${fld('Penemuan utama', ta('findings', F.findings, 'rows="5"'))}
      ${fld('Tindakan undang-undang', sel('legal', ['Tiada', 'Arahan penutupan premis di bawah Seksyen 11 Akta Makanan 1983', 'Notis pembaikan / pembersihan', 'Kompaun', 'Lain-lain'], F.legal, '—'))}
      <div class="btns"><button class="btn p" data-act="envSave" data-type="env">Simpan</button></div>
      ${c.env ? `<p class="muted small">Dikemaskini ${fDT(new Date(c.env.u))} oleh ${esc(c.env.by)}</p>` : ''}</div>`;
  } else if (ui.lapTab === 'vec') {
    F = clone(c.vec ? c.vec.d : {}) || {}; F._for = 'vec';
    h += `<div class="card"><h3>Siasatan & kawalan vektor</h3>
      <div class="row">${fld('Tarikh', inp('date', F.date, 'date'))}${fld('Aktiviti', inp('activity', F.activity, 'text', 'placeholder="cth: Pemeriksaan lalat/lipas/tikus; Pemusnahan tempat pembiakan Aedes"'))}</div>
      ${fld('Penemuan', ta('findings', F.findings, 'rows="4"'))}
      ${fld('Indeks / bacaan (jika berkaitan)', inp('index', F.index, 'text', 'placeholder="cth: BI 12, HI 8%, CI 5%"'))}
      ${fld('Kawalan yang dijalankan', ta('control', F.control))}
      <div class="btns"><button class="btn p" data-act="envSave" data-type="vec">Simpan</button></div>
      ${c.vec ? `<p class="muted small">Dikemaskini ${fDT(new Date(c.vec.u))} oleh ${esc(c.vec.by)}</p>` : ''}</div>`;
  } else if (ui.lapTab === 'sample') {
    h += `<div class="card"><h3>Persampelan & keputusan makmal <span class="sp"></span><button class="btn p sm" data-act="sampleEdit">+ Sampel</button></h3><div class="list">` +
      (c.samples.sort((a, b) => (a.d.date || '').localeCompare(b.d.date || '')).map(s => `<div class="it" data-act="sampleEdit" data-id="${s.id}"><div class="m"><b>${esc(s.d.type)}</b><small>${esc(s.d.desc || '')} · ${s.d.qty || '-'} sampel · ${fD(s.d.date)} · ${esc(s.d.lab || '')}</small></div><span class="badge ${/positif/i.test(s.d.result) ? 'red' : /negatif/i.test(s.d.result) ? 'grn' : 'amb'}">${esc(s.d.result || 'Menunggu')}</span></div>`).join('') || '<p class="muted">Tiada sampel.</p>') + `</div></div>`;
  } else {
    const acts = c.actions.sort((a, b) => ((b.d.date || '') + (b.d.time || '')).localeCompare((a.d.date || '') + (a.d.time || '')));
    h += `<div class="card"><h3>Tindakan kawalan & pencegahan <span class="sp"></span><button class="btn p sm" data-act="actionEdit">+ Tindakan</button></h3><div class="list">` +
      (acts.map(a => `<div class="it" data-act="actionEdit" data-id="${a.id}"><div class="m"><b>${esc(a.d.text)}</b><small>${fD(a.d.date)} ${esc(a.d.time || '')} · ${esc(a.d.unit || '')} · ${esc(a.by)}</small></div></div>`).join('') || '<p class="muted">Tiada tindakan direkod.</p>') + `</div></div>`;
  }
  return h;
};

/* ---------- PAPARAN: ANALISIS ---------- */
VIEWS.analisis = () => {
  const ob = DB.current(); if (!ob) return needOb();
  const c = obCtx(ob), ctx = Stats.analyze(ob, c.resps, { interval: ui.epiIv });
  const d = ob.d, food = d.kind === 'food';
  let h = `<h2 class="vt">Analisis</h2>`;
  if (!ctx.nResp) return h + `<div class="card center muted">Belum ada data responden.</div>`;
  h += `<div class="kpis">
    <div class="kpi"><b>${ctx.nResp}</b><span>Responden${ctx.popTotal ? ` / ${ctx.popTotal} berisiko` : ''}</span></div>
    <div class="kpi red"><b>${ctx.nCases}</b><span>Kes (L ${ctx.male} · P ${ctx.female})</span></div>
    <div class="kpi"><b>${pct(ctx.arResp)}</b><span>AR responden</span></div>
    <div class="kpi"><b>${pct(ctx.arPop)}</b><span>AR populasi berisiko</span></div>
    <div class="kpi amb"><b>${ctx.admitted}</b><span>Wad (${ctx.stillWard} masih)</span></div>
    <div class="kpi"><b>${ctx.deaths}</b><span>Kematian</span></div></div>`;
  h += `<div class="card"><h3>Lengkung epidemik <span class="sp"></span><select id="epiIv" style="width:auto;min-height:34px;padding:4px 8px">${opt([[0, 'Auto'], [1, '1 jam'], [2, '2 jam'], [3, '3 jam'], [6, '6 jam'], [12, '12 jam'], [24, '1 hari'], [168, '1 minggu']], ui.epiIv)}</select></h3>
    <div class="chartbox">${Charts.epi(ctx.epi, ctx.epiInterval, { marker: ctx.incubMealTime, markerLabel: ctx.suspect ? ctx.suspect.item.name.slice(0, 22) : '' })}</div>
    <p class="small muted">Onset pertama ${fDT(ctx.firstOnset)} · terkini ${fDT(ctx.lastOnset)}${ctx.peak ? ` · puncak ${fDT(ctx.peak.t)} (${ctx.peak.n} kes)` : ''}${ctx.noOnset ? ` · ${ctx.noOnset} kes tiada onset` : ''}${ctx.endDate ? `<br>Jangkaan tarikh wabak boleh diisytihar tamat (tiada kes baharu): <b>${fDT(ctx.endDate)}</b>` : ''}</p></div>`;
  h += `<div class="card"><h3>Gejala (n=${ctx.nCases} kes)</h3><div class="chartbox">${Charts.hbar(ctx.symptoms.map(s => ({ label: s.name, v: s.pct * 100, text: `${s.n} (${pct(s.pct, 0)})` })), { max: 100, width: 480 })}</div>
    ${ctx.firstSym.length ? `<p class="small">Gejala terawal paling kerap: <b>${esc(ctx.firstSym[0].name)}</b> (${pct(ctx.firstSym[0].pct, 0)})</p>` : ''}</div>`;
  const brT = (title, rows, usePop) => rows.length ? `<div class="card"><h3>${title}</h3><div class="scroll"><table class="tbl"><thead><tr><th>Kategori</th><th class="n">Resp.</th><th class="n">Kes</th><th class="n">AR</th>${usePop ? '<th class="n">Populasi</th><th class="n">AR pop.</th>' : ''}</tr></thead><tbody>${rows.map(g => `<tr><td>${esc(g.label)}</td><td class="n">${g.n}</td><td class="n">${g.cases}</td><td class="n">${pct(g.ar)}</td>${usePop ? `<td class="n">${g.pop ?? '-'}</td><td class="n">${g.arPop !== undefined ? pct(g.arPop) : '-'}</td>` : ''}</tr>`).join('')}</tbody></table></div></div>` : '';
  const usePop = ctx.pops.some(p => +p.n);
  h += brT('Kadar serangan mengikut jantina', ctx.bySex, usePop) + brT('Mengikut kumpulan umur', ctx.byAge) + brT('Mengikut pekerjaan / kumpulan', ctx.byOcc, usePop) + (ctx.byGroup.length > 1 ? brT('Mengikut ' + esc(d.groupLabel || 'kumpulan'), ctx.byGroup) : '');
  if (ctx.foods.length) {
    h += `<div class="card"><h3>AR spesifik ${food ? 'makanan' : 'pendedahan'} & risiko relatif</h3>
      ${ctx.sigFoods.length ? `<div class="alert err"><b>Signifikan (p&lt;0.05):</b> ${ctx.sigFoods.slice(0, 5).map(f => `${esc(f.item.name)} <span class="small">(${esc(Report.mealLabel(f.meal))}, RR ${num(f.rr, 2)})</span>`).join('; ')}</div>` : `<div class="alert info">Tiada ${food ? 'makanan' : 'pendedahan'} signifikan setakat ini.</div>`}
      ${fld(`${food ? 'Makanan' : 'Pendedahan'} disyaki (untuk tempoh inkubasi & laporan)`, `<select id="suspectSel">${opt(ctx.foods.map(f => [f.item.id, `${f.item.name} — ${Report.mealLabel(f.meal)} (RR ${f.rr ? num(f.rr, 2) : '-'})`]), d.suspectItem || '', 'Automatik (RR tertinggi yang signifikan)')}</select>`)}
      <div class="scroll"><table class="tbl"><thead><tr><th>${food ? 'Makanan' : 'Pendedahan'}</th><th class="n">Terdedah<br>kes/jum</th><th class="n">AR</th><th class="n">Tidak<br>kes/jum</th><th class="n">AR</th><th class="n">RR (95% CI)</th><th class="n">p</th><th class="n">% kes<br>terdedah</th></tr></thead><tbody>` +
      ctx.foods.filter(f => f.n1 || f.n0).slice(0, ui.foodAll ? 9999 : 15).map(f => `<tr class="${f.sig ? 'sig' : ''}"><td>${esc(f.item.name)}<br><span class="small muted">${esc(Report.mealLabel(f.meal))}</span></td><td class="n">${f.a}/${f.n1}</td><td class="n">${pct(f.ar1)}</td><td class="n">${f.c}/${f.n0}</td><td class="n">${pct(f.ar0)}</td><td class="n">${f.rr ? `${num(f.rr, 2)}${f.adj ? '*' : ''}<br><span class="small">(${num(f.lo, 2)}–${num(f.hi, 2)})</span>` : '-'}</td><td class="n">${Report.pv(f.p)}</td><td class="n">${pct(f.pctCases, 0)}</td></tr>`).join('') +
      `</tbody></table></div>${ctx.foods.length > 15 ? `<div class="btns"><button class="btn sm" data-act="foodAll">${ui.foodAll ? 'Papar 15 teratas sahaja' : `Papar semua (${ctx.foods.length} item)`}</button></div>` : ''}<p class="small muted">RR = risiko relatif (kohort); CI kaedah log; p = ujian tepat Fisher dua hujung. *Pembetulan Haldane (+0.5) bagi sel kosong.</p></div>`;
  }
  if (ctx.suspect) {
    h += `<div class="card"><h3>Tempoh inkubasi</h3>`;
    if (ctx.incub.n) h += `<p>Dari <b>${esc(Report.mealLabel(ctx.incubMeal))}</b> (${esc(ctx.suspect.item.name)}) ke onset, n=${ctx.incub.n}:</p><div class="kpis"><div class="kpi"><b>${num(ctx.incub.median)}</b><span>Median (jam)</span></div><div class="kpi"><b>${num(ctx.incub.min)}–${num(ctx.incub.max)}</b><span>Julat (jam)</span></div><div class="kpi"><b>${num(ctx.incub.q1)}–${num(ctx.incub.q3)}</b><span>IQR (jam)</span></div><div class="kpi"><b>${num(ctx.incub.mean)}</b><span>Min (jam)</span></div></div>${ctx.incub.neg ? `<p class="small muted">${ctx.incub.neg} kes onset sebelum hidangan dikecualikan.</p>` : ''}${food ? `<div class="alert info small"><b>Petunjuk agen (perlu pengesahan makmal):</b> ${esc(Stats.agentHint(ctx))}</div>` : ''}`;
    else h += `<p class="muted">Masukkan tarikh & masa hidangan "${esc(ctx.suspect.meal.label)}" di Edit Wabak untuk mengira tempoh inkubasi.</p>`;
    h += `</div>`;
  }
  return h;
};
VIEWS.analisis.after = () => {
  const e = $('#epiIv'); if (e) e.onchange = () => { ui.epiIv = +e.value; rerender(); };
  const s = $('#suspectSel'); if (s) s.onchange = () => { const ob = DB.current(); const d = clone(ob.d); d.suspectItem = s.value || ''; DB.put('outbreak', ob.id, d, ob.id); rerender(); };
};

/* ---------- PAPARAN: LAPORAN ---------- */
VIEWS.laporan = () => {
  const ob = DB.current(); if (!ob) return needOb();
  const c = obCtx(ob);
  const tabs = [['spot', 'SPOTREP'], ['sit', 'SITREP'], ['full', 'Laporan penuh'], ['data', 'Data & eksport']];
  let h = `<h2 class="vt">Laporan</h2><div class="subtabs">${tabs.map(([k, l]) => `<button data-act="repTab" data-k="${k}" class="${ui.repTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (!DB.settings.userName) h += `<div class="alert info small">Isi nama & jawatan di <a href="#/tetapan">Tetapan</a> untuk bahagian "Disediakan oleh".</div>`;
  const ctx = Stats.analyze(ob, c.resps);
  if (ui.repTab === 'spot' || ui.repTab === 'sit') {
    const sits = ob.d.sitreps || [];
    if (ui.repTab === 'sit' && !ui.sitNo) ui.sitNo = (sits.reduce((m, s) => Math.max(m, s.no), 0) || 0) + 1;
    const key = ob.id + ui.repTab + (ui.repTab === 'sit' ? ui.sitNo : '');
    if (!ui.repText[key]) ui.repText[key] = ui.repTab === 'spot' ? Report.spotrep(ctx, c) : Report.sitrep(ctx, c, ui.sitNo);
    h += `<div class="card">`;
    if (ui.repTab === 'sit') h += `<div class="row" style="align-items:flex-end">${fld('SITREP Bil.', `<input type="number" id="sitNo" min="1" value="${ui.sitNo}">`)}<div style="flex:3"><p class="small muted">${sits.length ? 'Direkod: ' + sits.map(s => `Bil. ${s.no} (${fDT(new Date(s.t))}, ${s.cases} kes)`).join('; ') : 'Belum ada SITREP direkod.'}</p></div></div>`;
    h += `<textarea class="rep" id="repText">${esc(ui.repText[key])}</textarea>
      <div class="btns"><button class="btn p" data-act="repCopy">Salin</button><button class="btn" data-act="repWa">WhatsApp</button><button class="btn" data-act="repShare">Kongsi</button><button class="btn" data-act="repTxt">Muat turun .txt</button><button class="btn" data-act="repRegen">Jana semula</button>${ui.repTab === 'sit' ? '<button class="btn" data-act="sitLog">Rekod SITREP ini</button>' : ''}</div>
      <p class="small muted">Teks boleh diedit sebelum disalin. Format *tebal* dipaparkan dengan betul dalam WhatsApp.</p></div>`;
  } else if (ui.repTab === 'full') {
    const rep = Report.full(ctx, c); VIEWS.laporan._rep = rep;
    h += `<div class="btns" style="margin:0 0 10px"><button class="btn p" data-act="repPrint">Cetak / Simpan PDF</button><button class="btn" data-act="repWord">Muat turun Word</button></div><div class="report-wrap">${rep.html}</div>`;
  } else {
    h += `<div class="card"><h3>Eksport data</h3><div class="btns"><button class="btn p" data-act="csvLL">Line listing (CSV / Excel)</button><button class="btn" data-act="jsonOb">Backup wabak ini (JSON)</button></div>
      <p class="small muted">CSV mengandungi data peribadi (nama, No. KP). Kendalikan mengikut Akta Perlindungan Data Peribadi 2010 & garis panduan KKM.</p></div>`;
  }
  return h;
};
VIEWS.laporan.after = () => {
  const t = $('#repText'); if (t) t.addEventListener('input', () => { const ob = DB.current(); ui.repText[ob.id + ui.repTab + (ui.repTab === 'sit' ? ui.sitNo : '')] = t.value; });
  const n = $('#sitNo'); if (n) n.onchange = () => { ui.sitNo = Math.max(1, +n.value || 1); rerender(); };
};

/* ---------- PAPARAN: TETAPAN ---------- */
VIEWS.tetapan = () => {
  const s = DB.settings, ob = DB.current(), n = Object.keys(DB.sync.dirty).length;
  F = { userName: s.userName, position: s.position, unit: s.unit, pkd: s.pkd, phone: s.phone, syncUrl: s.syncUrl, teamKey: s.teamKey, _for: 'set' };
  let h = `<h2 class="vt">Tetapan</h2>`;
  h += `<div class="card"><h3>Profil pegawai</h3>
    <div class="row">${fld('Nama', inp('userName', s.userName), 1)}${fld('Jawatan', inp('position', s.position, 'text', 'placeholder="cth: Pegawai Perubatan / PPKP / PKA"'))}</div>
    <div class="row">${fld('Unit / pasukan', sel('unit', UNITS, s.unit))}${fld('PKD / Jabatan', inp('pkd', s.pkd, 'text', 'placeholder="cth: PKD Segamat"'))}${fld('No. telefon', inp('phone', s.phone, 'tel'))}</div>
    <div class="btns"><button class="btn p" data-act="setSave">Simpan profil</button></div></div>`;
  h += `<div class="card"><h3>Penyegerakan berbilang peranti</h3>
    <p class="small muted">Data pasukan disimpan dalam Google Sheet milik PKD anda melalui Google Apps Script. Semua peranti dengan URL & kunci yang sama akan berkongsi data secara automatik.</p>
    ${fld('URL Web App (Apps Script)', inp('syncUrl', s.syncUrl, 'url', 'placeholder="https://script.google.com/macros/s/…/exec"'))}
    ${fld('Kunci pasukan', inp('teamKey', s.teamKey, 'text', 'autocomplete="off"'))}
    <label class="f"><span><input type="checkbox" id="autoSync" ${s.autoSync ? 'checked' : ''}> Sync automatik (setiap 30 saat & selepas simpan)</span></label>
    <div class="btns"><button class="btn p" data-act="syncSave">Simpan & uji</button><button class="btn" data-act="syncNow">Sync sekarang</button>${s.syncUrl ? '<button class="btn" data-act="serverList">Senarai wabak di pelayan</button>' : ''}</div>
    <p class="small">Status: <b>${esc(Sync.state.msg || Sync.state.status)}</b> · Belum sync: <b>${n}</b> · Terakhir: ${DB.sync.lastSync ? fDT(new Date(DB.sync.lastSync)) : '-'}${DB.sync.lastError ? `<br><span style="color:#dc2626">${esc(DB.sync.lastError)}</span>` : ''}</p>
    <details><summary><b>Panduan sediakan pelayan (sekali sahaja, ±5 minit)</b></summary><ol class="steps small">
      <li>Buka Google Form anda → tab <b>Respons</b> → <b>Pautkan ke Helaian</b> (Link to Sheets). <i>(Atau cipta Google Sheet kosong baharu.)</i></li>
      <li>Dalam Google Sheet itu: <b>Sambungan (Extensions) → Apps Script</b>.</li>
      <li>Padam kod sedia ada, tampal kod <b>Code.gs</b> (butang di bawah). Tukar <code>TEAM_KEY</code> kepada kunci pasukan anda. Simpan.</li>
      <li><b>Deploy → New deployment</b> → jenis <b>Web app</b> → Execute as: <b>Me</b> → Who has access: <b>Anyone</b> → Deploy → benarkan akses (Authorize).</li>
      <li>Salin <b>Web app URL</b> (berakhir <code>/exec</code>) dan tampal di atas bersama kunci pasukan → <b>Simpan & uji</b>.</li>
      <li>Kongsi ke peranti lain menggunakan kod QR / pautan di bawah.</li></ol>
      <div class="btns"><button class="btn" data-act="copyGs">Salin Code.gs</button><a class="btn" href="apps-script/Code.gs" target="_blank" rel="noopener">Lihat Code.gs</a></div></details></div>`;
  if (ob && s.syncUrl) h += `<div class="card"><h3>Kongsi wabak ke peranti lain</h3><p class="small muted">Imbas kod QR dengan kamera telefon pasukan, atau hantar pautan. Pautan mengandungi kunci pasukan — kongsi dalam pasukan sahaja.</p><div class="qr" id="qrBox"></div><div class="btns"><button class="btn" data-act="joinCopy">Salin pautan</button><button class="btn" data-act="joinWa">Hantar WhatsApp</button></div></div>`;
  h += `<div class="card"><h3>Import respons Google Form</h3>
    <p class="small muted">Lajur dipadankan automatik (Nama, No. KP, Umur, Jantina, Pekerjaan, Tingkatan, Sakit, Onset, Gejala, menu Ya/Tidak). Rekod yang sudah diimport tidak akan berulang.</p>
    ${ob ? `<div class="btns">${s.syncUrl ? '<button class="btn p" data-act="importServer">Tarik terus dari Google Sheet</button>' : ''}<label class="btn">Pilih fail CSV<input type="file" id="csvFile" accept=".csv,text/csv" hidden></label></div><p class="small muted">CSV: Google Sheet respons → Fail → Muat turun → CSV. Import ke wabak: <b>${esc(ob.d.name)}</b></p>` : '<p class="muted">Pilih wabak dahulu.</p>'}</div>`;
  h += `<div class="card"><h3>Pasang app di telefon</h3>
    ${deferredInstall ? '<div class="btns"><button class="btn p" data-act="install">Pasang app sekarang</button></div>' : ''}
    <ul class="small"><li><b>Android (Chrome):</b> menu ⋮ → <b>Pasang aplikasi / Tambah ke skrin utama</b>. Atau muat turun <a href="https://github.com/${REPO}/releases/latest/download/acd-wabak.apk">fail APK</a>.</li>
    <li><b>iPhone/iPad (Safari):</b> butang Kongsi ⬆ → <b>Tambah ke Skrin Utama</b>.</li>
    <li>App berfungsi <b>tanpa internet</b>; data akan disegerak apabila talian pulih.</li></ul></div>`;
  h += `<div class="card"><h3>Data peranti</h3><div class="btns">
    <button class="btn" data-act="backupAll">Backup semua (JSON)</button><label class="btn">Pulih backup<input type="file" id="restoreFile" accept=".json,application/json" hidden></label>
    ${ob ? '<button class="btn d" data-act="purgeOb">Buang wabak semasa dari peranti</button>' : ''}</div>
    <p class="small muted">Peranti: ${esc(s.deviceId)} · Versi ${APP_VERSION} · <a href="https://github.com/${REPO}" target="_blank" rel="noopener">GitHub</a></p></div>`;
  return h;
};
VIEWS.tetapan.after = () => {
  const ob = DB.current(), box = $('#qrBox');
  if (box && ob) { try { const q = qrcode(0, 'M'); q.addData(Sync.joinLink(ob)); q.make(); box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { box.textContent = 'Pautan terlalu panjang untuk QR — guna butang salin pautan.'; } }
  const f = $('#csvFile'); if (f) f.onchange = async () => { const file = f.files[0]; if (!file) return; try { doImport(Importer.parseCSV(await file.text())); } catch (e) { alert(e.message); } f.value = ''; };
  const r = $('#restoreFile'); if (r) r.onchange = async () => { const file = r.files[0]; if (!file) return; try { const j = JSON.parse(await file.text()); const recs = j.records || j; const n = DB.merge(Array.isArray(recs) ? recs : Object.values(recs), { markDirty: true, src: 'local' }); toast(`${n} rekod dipulihkan`); rerender(); } catch (e) { alert('Fail backup tidak sah: ' + e.message); } r.value = ''; };
};
function doImport(rows) {
  const ob = DB.current(); if (!ob) return;
  const res = Importer.importRows(ob, rows);
  alert(`Import selesai.\nRekod baharu: ${res.added}\nSudah wujud (dilangkau): ${res.skipped}\nLajur makanan dikesan: ${res.foodCols}${res.rebuilt ? '\nMenu dibina semula daripada fail — semak label & masa hidangan di Edit Wabak.' : ''}${res.unmapped.length ? '\nLajur tidak dipadankan: ' + res.unmapped.slice(0, 6).join(' | ') : ''}`);
  location.hash = '#/resp';
}

/* ---------- TINDAKAN (event delegation) ---------- */
const ACT = {
  pickOb: el => { DB.settings.currentOb = el.dataset.id; DB.saveSettings(); ui.repText = {}; ui.sitNo = null; rerender(); },
  tplSmss: () => { F = null; VIEWS.obedit._preset = Templates.smss(); location.hash = '#/obedit/new'; },
  training: () => { if (!confirm('Muat data latihan (320 responden simulasi) sebagai wabak baharu "LATIHAN"?')) return; const ob = Templates.training(); DB.settings.currentOb = ob.id; DB.saveSettings(); ui.repText = {}; ui.sitNo = null; toast('Data latihan dimuatkan'); location.hash = '#/analisis'; },
  popAdd: () => { collectOb(); F.populations.push({ group: '', n: '' }); $('#pops').innerHTML = popsHtml(); },
  popDel: el => { collectOb(); F.populations.splice(+el.dataset.i, 1); $('#pops').innerHTML = popsHtml(); },
  mealAdd: () => { collectOb(); const last = F.meals[F.meals.length - 1]; F.meals.push({ id: Templates.mid(), label: '', date: last ? last.date : F.expStart || '', time: '', items: [] }); F._mealsText.push(''); $('#meals').innerHTML = mealsHtml(); },
  mealDel: el => { collectOb(); const i = +el.dataset.i; if ((F._mealsText[i] || '').trim() && !confirm('Padam hidangan ini? Data pendedahan responden bagi item ini akan diabaikan.')) return; F.meals.splice(i, 1); F._mealsText.splice(i, 1); $('#meals').innerHTML = mealsHtml(); },
  mealUp: el => { collectOb(); const i = +el.dataset.i; if (i < 1) return; [F.meals[i - 1], F.meals[i]] = [F.meals[i], F.meals[i - 1]]; [F._mealsText[i - 1], F._mealsText[i]] = [F._mealsText[i], F._mealsText[i - 1]]; $('#meals').innerHTML = mealsHtml(); },
  obSave: () => {
    collectOb();
    if (!String(F.name || '').trim()) { alert('Sila isi nama wabak.'); return; }
    F.symptoms = lines(F._symText ?? (F.symptoms || []).join('\n'));
    F.occupations = lines(F._occText ?? (F.occupations || []).join('\n'));
    F.groups = lines(F._grpText ?? (F.groups || []).join('\n'));
    F.populations = (F.populations || []).filter(p => String(p.group).trim() || p.n).map(p => ({ group: String(p.group).trim(), n: p.n === '' ? '' : +p.n }));
    finalizeMeals();
    const id = F._for === 'new' ? null : F._for;
    const d = clone(F); ['_for', '_mealsText', '_symText', '_occText', '_grpText'].forEach(k => delete d[k]);
    d.incubMax = d.incubMax === '' ? '' : +d.incubMax;
    const rec = DB.put('outbreak', null, d, id || undefined);
    if (!id) { DB.settings.currentOb = rec.id; DB.saveSettings(); ui.sitNo = null; }
    F = null; ui.repText = {}; toast('Wabak disimpan'); location.hash = '#/wabak';
  },
  obDelete: () => {
    const id = F._for; const ob = DB.get(id); if (!ob) return;
    if (!confirm(`Padam wabak "${ob.d.name}" untuk SEMUA peranti pasukan?\nTindakan ini tidak boleh dibatalkan.`)) return;
    DB.batch(() => { Object.values(DB.all).filter(r => r.ob === id && !r.del).forEach(r => DB.remove(r.id)); });
    if (DB.settings.currentOb === id) { DB.settings.currentOb = null; DB.saveSettings(); }
    F = null; location.hash = '#/wabak';
  },
  respFilter: el => { ui.respFilter = el.dataset.k; rerender(); },
  respOpen: el => { F = null; location.hash = '#/respedit/' + el.dataset.id; },
  respNew: () => { F = null; location.hash = '#/respedit/new'; },
  mealAll: el => {
    const ob = DB.current(); const m = ob.d.meals.find(x => x.id === el.dataset.m); if (!m) return;
    m.items.forEach(it => { F.exp[it.id] = el.dataset.v; const s = $(`[data-seg="exp:${it.id}"]`); if (s) $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); });
    expCount();
  },
  respSave: el => {
    if (!String(F.name || '').trim() && !String(F.ic || '').trim()) { alert('Sila isi nama atau No. KP.'); return; }
    if (!F.ill) { alert('Sila pilih status sakit (YA / TIDAK).'); return; }
    if (F.ill === 'Y' && !F.onsetDate && !confirm('Tarikh onset belum diisi. Simpan juga?')) return;
    const oo = $('#occOther'); if (F.occ === 'Lain-lain' && oo && oo.value.trim()) F.occ = oo.value.trim().toUpperCase();
    const ds = $('#disch'); if (ds) F.discharged = ds.checked;
    $$('[data-other]').forEach(i => { const v = i.value.trim(); if (v) F.otherFood[i.dataset.other] = v; else delete F.otherFood[i.dataset.other]; });
    if (F.ill !== 'Y') { F.onsetDate = ''; F.onsetTime = ''; F.firstSym = ''; F.syms = []; }
    const ob = DB.current(), id = F._for === 'new' ? undefined : F._for;
    const d = clone(F); delete d._for; if (!d.src) d.src = 'manual';
    DB.put('resp', ob.id, d, id);
    toast('Responden disimpan');
    if (el.dataset.next) { F = null; if (location.hash === '#/respedit/new') rerender(); else location.hash = '#/respedit/new'; }
    else { F = null; location.hash = '#/resp'; }
  },
  respDelete: () => { if (!confirm('Padam responden ini?')) return; DB.remove(F._for); F = null; location.hash = '#/resp'; },
  lapTab: el => { ui.lapTab = el.dataset.k; rerender(); },
  envSave: el => { const ob = DB.current(); const d = clone(F); delete d._for; DB.put(el.dataset.type, ob.id, d, el.dataset.type + '_' + ob.id); toast('Disimpan'); rerender(); },
  sampleEdit: el => {
    const ob = DB.current(), rec = el.dataset.id ? DB.get(el.dataset.id) : null;
    const s = rec ? clone(rec.d) : { type: '', desc: '', qty: '', date: today(), lab: '', result: 'Menunggu', note: '' };
    modal(`<h3>${rec ? 'Edit' : 'Tambah'} sampel</h3>
      ${fld('Jenis sampel', `<select id="s_type">${opt(SAMPLE_TYPES, s.type, '— pilih —')}</select>`)}
      ${fld('Keterangan', `<input type="text" id="s_desc" value="${esc(s.desc)}" placeholder="cth: Ayam masak lemak, kes bergejala">`)}
      <div class="row">${fld('Bilangan', `<input type="number" id="s_qty" value="${esc(s.qty)}" min="0">`)}${fld('Tarikh diambil', `<input type="date" id="s_date" value="${esc(s.date)}">`)}</div>
      ${fld('Makmal', `<input type="text" id="s_lab" value="${esc(s.lab)}" placeholder="cth: MKAK, Makmal Hospital, Makmal Keselamatan Makanan">`)}
      ${fld('Keputusan', `<input type="text" id="s_res" value="${esc(s.result)}" list="resList"><datalist id="resList"><option>Menunggu</option><option>Negatif</option><option>Positif – Salmonella spp.</option><option>Positif – Staphylococcus aureus</option><option>Positif – Bacillus cereus</option><option>Positif – Clostridium perfringens</option><option>Positif – E. coli</option><option>Positif – Norovirus</option><option>Positif – Vibrio parahaemolyticus</option></datalist>`)}
      ${fld('Catatan', `<input type="text" id="s_note" value="${esc(s.note)}">`)}
      <div class="btns"><button class="btn p" id="s_save">Simpan</button><button class="btn" data-close>Batal</button>${rec ? '<button class="btn d" id="s_del">Padam</button>' : ''}</div>`, (box, close) => {
      $('#s_save', box).onclick = () => { const v = k => $('#s_' + k, box).value; DB.put('sample', ob.id, { type: v('type'), desc: v('desc'), qty: v('qty'), date: v('date'), lab: v('lab'), result: v('res'), note: v('note') }, rec ? rec.id : undefined); close(); rerender(); };
      const del = $('#s_del', box); if (del) del.onclick = () => { if (confirm('Padam sampel?')) { DB.remove(rec.id); close(); rerender(); } };
    });
  },
  actionEdit: el => {
    const ob = DB.current(), rec = el.dataset.id ? DB.get(el.dataset.id) : null;
    const a = rec ? clone(rec.d) : { date: today(), time: nowHM(), unit: DB.settings.unit, text: '' };
    modal(`<h3>${rec ? 'Edit' : 'Tambah'} tindakan</h3>
      <div class="row">${fld('Tarikh', `<input type="date" id="a_date" value="${esc(a.date)}">`)}${fld('Masa', `<input type="time" id="a_time" value="${esc(a.time)}">`)}</div>
      ${fld('Unit', `<select id="a_unit">${opt(UNITS, a.unit)}</select>`)}
      ${fld('Tindakan', `<textarea id="a_text" rows="4" placeholder="cth: Pendidikan kesihatan kepada pengendali makanan">${esc(a.text)}</textarea>`)}
      <div class="btns"><button class="btn p" id="a_save">Simpan</button><button class="btn" data-close>Batal</button>${rec ? '<button class="btn d" id="a_del">Padam</button>' : ''}</div>`, (box, close) => {
      $('#a_save', box).onclick = () => { const v = k => $('#a_' + k, box).value; if (!v('text').trim()) { alert('Isi tindakan.'); return; } DB.put('action', ob.id, { date: v('date'), time: v('time'), unit: v('unit'), text: v('text').trim() }, rec ? rec.id : undefined); close(); rerender(); };
      const del = $('#a_del', box); if (del) del.onclick = () => { if (confirm('Padam tindakan?')) { DB.remove(rec.id); close(); rerender(); } };
    });
  },
  foodAll: () => { ui.foodAll = !ui.foodAll; rerender(); },
  repTab: el => { ui.repTab = el.dataset.k; rerender(); },
  repCopy: () => copyText($('#repText').value),
  repWa: () => window.open('https://wa.me/?text=' + encodeURIComponent($('#repText').value), '_blank'),
  repShare: async () => { const t = $('#repText').value; if (navigator.share) { try { await navigator.share({ title: ui.repTab === 'spot' ? 'SPOTREP' : 'SITREP', text: t }); } catch (e) { } } else copyText(t); },
  repTxt: () => { const ob = DB.current(); download(new Blob([$('#repText').value], { type: 'text/plain;charset=utf-8' }), `${ui.repTab === 'spot' ? 'SPOTREP' : 'SITREP_' + ui.sitNo}_${slug(ob.d.name)}_${today()}.txt`); },
  repRegen: () => { const ob = DB.current(); delete ui.repText[ob.id + ui.repTab + (ui.repTab === 'sit' ? ui.sitNo : '')]; rerender(); toast('Laporan dijana semula dengan data terkini'); },
  sitLog: () => {
    const ob = DB.current(), c = obCtx(ob), ctx = Stats.analyze(ob, c.resps), d = clone(ob.d);
    d.sitreps = (d.sitreps || []).filter(s => s.no !== ui.sitNo).concat([{ no: ui.sitNo, t: Date.now(), cases: ctx.nCases, by: DB.settings.userName }]).sort((a, b) => a.no - b.no);
    DB.put('outbreak', ob.id, d, ob.id); toast(`SITREP Bil. ${ui.sitNo} direkod`); ui.sitNo = null; rerender();
  },
  repPrint: () => { if (isNative()) { alert('Cetak/PDF tidak disokong dalam APK. Guna "Muat turun Word" atau buka versi web di pelayar.'); return; } const pa = $('#printArea'); pa.innerHTML = VIEWS.laporan._rep.html; document.body.classList.add('printing'); setTimeout(() => { window.print(); }, 50); },
  repWord: async () => { const ob = DB.current(); toast('Menyediakan fail Word…'); const blob = await Report.toWord(VIEWS.laporan._rep); download(blob, `Laporan_${slug(ob.d.name)}_${today()}.doc`); },
  csvLL: () => { const ob = DB.current(); download(new Blob([Report.lineListingCSV(ob, DB.list('resp', ob.id))], { type: 'text/csv;charset=utf-8' }), `LineListing_${slug(ob.d.name)}_${today()}.csv`); },
  jsonOb: () => { const ob = DB.current(); const recs = Object.values(DB.all).filter(r => r.ob === ob.id); download(new Blob([JSON.stringify({ app: 'acd-wabak', v: APP_VERSION, exported: new Date().toISOString(), records: recs })], { type: 'application/json' }), `Backup_${slug(ob.d.name)}_${today()}.json`); },
  backupAll: () => download(new Blob([JSON.stringify({ app: 'acd-wabak', v: APP_VERSION, exported: new Date().toISOString(), records: Object.values(DB.all) })], { type: 'application/json' }), `ACD_Wabak_backup_${today()}.json`),
  purgeOb: () => { const ob = DB.current(); if (!confirm(`Buang "${ob.d.name}" dari peranti ini sahaja?${Object.keys(DB.sync.dirty).length ? '\nAMARAN: ada rekod belum disegerak dan akan hilang.' : ''}\n(Data di pelayan tidak terjejas.)`)) return; DB.purgeOutbreak(ob.id); location.hash = '#/wabak'; },
  setSave: () => { ['userName', 'position', 'unit', 'pkd', 'phone'].forEach(k => DB.settings[k] = String(F[k] ?? '').trim()); DB.saveSettings(); toast('Profil disimpan'); },
  syncSave: async () => {
    const url = String(F.syncUrl || '').trim(), key = String(F.teamKey || '').trim();
    DB.settings.syncUrl = url; DB.settings.teamKey = key; DB.settings.autoSync = $('#autoSync').checked; DB.saveSettings();
    if (!url) { toast('Sync dimatikan'); rerender(); return; }
    try { const r = await Sync.api('ping'); toast('Berjaya disambung: ' + (r.sheet || 'pelayan')); await Sync.run(); }
    catch (e) { alert('Gagal: ' + e.message); }
    rerender();
  },
  syncNow: async () => { await Sync.run(); rerender(); toast(Sync.state.msg || 'Selesai'); },
  serverList: async () => {
    try {
      const r = await Sync.api('list');
      const obs = r.outbreaks || [];
      modal(`<h3>Wabak di pelayan</h3><div class="list">${obs.map(o => `<div class="it" data-join="${esc(o.id)}"><div class="m"><b>${esc(o.name || o.id)}</b><small>${esc(o.place || '')} · ${o.nResp} responden</small></div>${DB.get(o.id) ? '<span class="badge p">Disertai</span>' : '<span class="badge">Sertai</span>'}</div>`).join('') || '<p class="muted">Tiada wabak di pelayan.</p>'}</div><div class="btns"><button class="btn" data-close>Tutup</button></div>`, (box, close) => {
        $$('[data-join]', box).forEach(it => it.onclick = async () => { close(); await joinOb(it.dataset.join); });
      });
    } catch (e) { alert(e.message); }
  },
  joinCopy: () => copyText(Sync.joinLink(DB.current())),
  joinWa: () => { const ob = DB.current(); window.open('https://wa.me/?text=' + encodeURIComponent(`Sertai siasatan "${ob.d.name}" dalam app ACD Wabak:\n${Sync.joinLink(ob)}`), '_blank'); },
  importServer: async () => { try { toast('Menarik respons Google Form…'); const r = await Sync.api('form'); doImport([r.headers, ...r.rows]); } catch (e) { alert(e.message); } },
  copyGs: async () => { try { const t = await (await fetch('apps-script/Code.gs')).text(); copyText(t); } catch (e) { alert('Tidak dapat memuat Code.gs: ' + e.message); } },
  install: async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; rerender(); }
};
const slug = s => String(s || 'wabak').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
async function joinOb(id) {
  toast('Memuat turun data wabak…');
  await Sync.run({ ob: id });
  if (DB.get(id)) { DB.settings.currentOb = id; DB.saveSettings(); ui.repText = {}; ui.sitNo = null; toast('Berjaya menyertai wabak'); location.hash = '#/wabak'; rerender(); }
  else alert('Wabak tidak dijumpai di pelayan. ' + (DB.sync.lastError || ''));
}
function expCount() { const ob = DB.current(); const n = (ob.d.meals || []).reduce((s, m) => s + m.items.length, 0); const a = Object.keys(F.exp).filter(k => F.exp[k]).length; const e = $('#expCount'); if (e) e.textContent = `${a}/${n}`; }

main.addEventListener('click', e => {
  const segBtn = e.target.closest('[data-seg] button');
  if (segBtn && F) {
    const box = segBtn.parentElement, k = box.dataset.seg, v = segBtn.dataset.v;
    const cur = k.startsWith('exp:') ? F.exp[k.slice(4)] : F[k];
    const nv = cur === v ? '' : v;
    if (k.startsWith('exp:')) { if (nv) F.exp[k.slice(4)] = nv; else delete F.exp[k.slice(4)]; expCount(); } else F[k] = nv;
    $$('button', box).forEach(b => b.classList.toggle('on', b.dataset.v === nv));
    if (k === 'ill') $('#illBox').classList.toggle('hide', nv !== 'Y');
    return;
  }
  const chip = e.target.closest('[data-chips] .chip, [data-chips1] .chip');
  if (chip && F) {
    const box = chip.parentElement, v = chip.dataset.v;
    if (box.dataset.chips1) { const k = box.dataset.chips1; F[k] = F[k] === v ? '' : v; $$('.chip', box).forEach(c => c.classList.toggle('on', c.dataset.v === F[k])); }
    else { const k = box.dataset.chips; F[k] = F[k] || []; const i = F[k].indexOf(v); if (i >= 0) F[k].splice(i, 1); else F[k].push(v); chip.classList.toggle('on', i < 0); }
    return;
  }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a, e); }
});
main.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.f && F) F[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; if (el.dataset && el.dataset.pop !== undefined) { collectOb(); const t = $('#popTot'); if (t) t.textContent = F.populations.reduce((s, p) => s + (+p.n || 0), 0); } });
main.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !F) return;
  if (el.dataset.f) F[el.dataset.f] = el.value;
  if (el.dataset.f === 'occ') { const b = $('#occOtherBox'); if (b) b.classList.toggle('hide', el.value !== 'Lain-lain'); }
  if (el.dataset.f === 'treat') { const b = $('#dischBox'); if (b) b.classList.toggle('hide', el.value !== 'Dimasukkan Wad'); }
  if (el.dataset.actChange === 'kind') {
    const k = Templates.KINDS[el.value];
    if (k && confirm(`Guna tetapan lalai "${k.label}" (gejala, definisi kes, tempoh inkubasi)?`)) {
      collectOb(); F.disease = k.disease; F.symptoms = k.symptoms.slice(); F.caseDef = k.caseDef; F.incubMax = k.incubMax; delete F._symText; rerender();
    }
  }
});
$('#syncPill').addEventListener('click', () => { if (!DB.settings.syncUrl) { location.hash = '#/tetapan'; return; } Sync.run().then(() => { if (!isEditingView()) rerender(); }); });
window.addEventListener('afterprint', () => document.body.classList.remove('printing'));
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
window.addEventListener('hashchange', () => { if (!editing) F = null; else { const r = parseHash(); if (!['obedit', 'respedit'].includes(r.view)) F = null; } render(); });
Sync.on(st => pill(st));
function isEditingView() {
  const v = parseHash().view;
  if (editing || v === 'tetapan' || (v === 'lapangan' && ['env', 'vec'].includes(ui.lapTab))) return true;
  const a = document.activeElement; return !!(a && main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName));
}
DB.on(src => { header(); if ((src === 'sync' || src === 'merge') && !isEditingView()) rerender(); });

/* ---------- mula ---------- */
(async function boot() {
  const j = Sync.parseJoin(location.hash);
  if (j) {
    history.replaceState(null, '', location.pathname + '#/wabak');
    if (confirm(`Sertai siasatan wabak${j.n ? ' "' + j.n + '"' : ''} dan sambung ke pelayan pasukan?`)) {
      DB.settings.syncUrl = j.s; DB.settings.teamKey = j.k; DB.settings.autoSync = true; DB.saveSettings();
      render(); Sync.start();
      if (j.o) await joinOb(j.o);
      if (!DB.settings.userName) { toast('Sila isi profil anda di Tetapan', 3500); }
      return;
    }
  }
  if (!location.hash) location.replace('#/wabak');
  render();
  Sync.start();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => { const nw = reg.installing; nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baharu tersedia — tutup & buka semula app', 5000); }); });
    }).catch(() => { });
  }
})();
