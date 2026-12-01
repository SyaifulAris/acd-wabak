/**
 * ACD Wabak — Pelayan penyegerakan (Google Apps Script)
 * ------------------------------------------------------
 * Menyimpan data semua peranti pasukan dalam Google Sheet ini (helaian ACD_DATA),
 * dan membolehkan app menarik respons Google Form yang dipautkan ke Sheet ini.
 *
 * CARA PASANG (sekali sahaja):
 *  1. Buka Google Sheet (cth: Sheet respons Google Form anda) → Sambungan → Apps Script.
 *  2. Padam semua kod, tampal fail ini. Tukar TEAM_KEY di bawah. Simpan (ikon disket).
 *  3. Deploy → New deployment → Select type: Web app
 *       Execute as: Me   |   Who has access: Anyone
 *     → Deploy → Authorize access → benarkan.
 *  4. Salin "Web app URL" (berakhir /exec) → tampal dalam app: Tetapan → Penyegerakan,
 *     bersama TEAM_KEY yang sama.
 *  Jika kod ini dikemas kini: Deploy → Manage deployments → Edit (pensel) → Version: New version → Deploy.
 *
 * KESELAMATAN: Data peribadi kekal dalam Google Drive milik akaun anda. Sesiapa yang mempunyai
 * URL + TEAM_KEY boleh membaca/menulis data — kongsi dalam pasukan sahaja dan tukar kunci jika bocor.
 */
const TEAM_KEY = 'TUKAR-KUNCI-PASUKAN';     // <-- tukar kepada kunci pasukan anda (cth: CDC-SEGAMAT-2026)
const DATA_SHEET = 'ACD_DATA';
const HEAD = ['id', 'ob', 'type', 'u', 'rev', 'del', 'by', 'json'];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!p.action) return HtmlService.createHtmlOutput('<h3>ACD Wabak – pelayan aktif ✔</h3><p>Masukkan URL ini dalam app (Tetapan → Penyegerakan).</p>');
  return handle_(p);
}
function doPost(e) {
  let p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return out_({ ok: false, error: 'JSON tidak sah' }); }
  return handle_(p);
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(p) {
  try {
    if (TEAM_KEY && String(p.key || '') !== TEAM_KEY) return out_({ ok: false, error: 'Kunci pasukan tidak sah' });
    switch (p.action) {
      case 'ping': return out_({ ok: true, server: 'ACD Wabak', time: new Date().toISOString(), sheet: SpreadsheetApp.getActive().getName() });
      case 'list': return out_(list_());
      case 'pull': return out_(pull_(String(p.ob || ''), Number(p.since || 0)));
      case 'push': return out_(push_(p.records || []));
      case 'form': return out_(form_(p.sheet));
      default: return out_({ ok: false, error: 'Tindakan tidak dikenali: ' + p.action });
    }
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(DATA_SHEET);
  if (!sh) {
    sh = ss.insertSheet(DATA_SHEET);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:H').setNumberFormat('@'); // simpan sebagai teks
  }
  return sh;
}
function rows_(sh) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function list_() {
  const rows = rows_(sheet_());
  const counts = {};
  rows.forEach(r => { if (r[2] === 'resp' && !Number(r[5])) counts[r[1]] = (counts[r[1]] || 0) + 1; });
  const obs = rows.filter(r => r[2] === 'outbreak' && !Number(r[5])).map(r => {
    const o = JSON.parse(r[7]);
    return { id: o.id, name: o.d && o.d.name, place: o.d && o.d.place, u: o.u, nResp: counts[o.id] || 0 };
  });
  return { ok: true, outbreaks: obs };
}

function pull_(ob, since) {
  return withLock_(() => {
    const rows = rows_(sheet_());
    let maxRev = since;
    const recs = [];
    rows.forEach(r => {
      const rev = Number(r[4]) || 0;
      if (rev > maxRev) maxRev = rev;
      if (String(r[1]) === ob && rev > since) recs.push(JSON.parse(r[7]));
    });
    return { ok: true, records: recs, rev: maxRev };
  });
}

function push_(records) {
  return withLock_(() => {
    const sh = sheet_();
    const rows = rows_(sh);
    const idx = {};
    rows.forEach((r, i) => { idx[r[0]] = i; });
    const props = PropertiesService.getScriptProperties();
    let rev = Number(props.getProperty('rev') || 0);
    rows.forEach(r => { const v = Number(r[4]) || 0; if (v > rev) rev = v; });
    const accepted = [], newer = [];
    records.forEach(rec => {
      if (!rec || !rec.id || !rec.ob || !rec.type) return;
      const i = idx[rec.id];
      if (i !== undefined && Number(rows[i][3]) > Number(rec.u)) { newer.push(JSON.parse(rows[i][7])); return; }
      rev++;
      const json = JSON.stringify(rec);
      if (json.length > 49000) throw new Error('Rekod terlalu besar: ' + rec.id);
      const row = [String(rec.id), String(rec.ob), String(rec.type), String(Number(rec.u) || 0), String(rev), rec.del ? '1' : '0', String(rec.by || '').replace(/^[=+\-@]/, "'$&"), json];
      if (i !== undefined) rows[i] = row; else { idx[rec.id] = rows.length; rows.push(row); }
      accepted.push(rec.id);
    });
    if (rows.length) sh.getRange(2, 1, rows.length, HEAD.length).setValues(rows);
    props.setProperty('rev', String(rev));
    return { ok: true, accepted: accepted, newer: newer, rev: rev };
  });
}

/** Pulangkan respons Google Form (helaian "Form Responses 1" / "Respons Borang 1") */
function form_(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = name ? ss.getSheetByName(name) : null;
  if (!sh) sh = ss.getSheets().find(s => /form responses|respons borang|responses|jawapan|respons/i.test(s.getName()) && s.getName() !== DATA_SHEET);
  if (!sh) return { ok: false, error: 'Tiada helaian respons Google Form dalam Spreadsheet ini. Pautkan Google Form ke Spreadsheet ini (Form → Respons → Pautkan ke Helaian).' };
  const v = sh.getDataRange().getDisplayValues();
  return { ok: true, sheet: sh.getName(), headers: v[0] || [], rows: v.slice(1).filter(r => r.some(c => c !== '')) };
}

/* ---------- Menu dalam Google Sheet ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('ACD Wabak')
    .addItem('Jana Line Listing (helaian LINE_LISTING)', 'buildLineListing')
    .addToUi();
}
function buildLineListing() {
  const all = rows_(sheet_());
  const obs = {};
  all.filter(r => r[2] === 'outbreak').forEach(r => { const o = JSON.parse(r[7]); obs[o.id] = o; });
  const head = ['Wabak', 'ID', 'Nama', 'No KP', 'Umur', 'Jantina', 'Pekerjaan', 'Kumpulan', 'Kes', 'Tarikh onset', 'Masa onset', 'Gejala terawal', 'Gejala', 'Rawatan', 'Fasiliti', 'Direkod oleh', 'Dikemaskini'];
  const out = [head];
  all.filter(r => r[2] === 'resp' && !Number(r[5])).forEach(r => {
    const rec = JSON.parse(r[7]), d = rec.d || {}, o = obs[rec.ob];
    out.push([o && o.d ? o.d.name : rec.ob, rec.id, d.name || '', d.ic || '', d.age || '', d.sex || '', d.occ || '', d.group || '', d.ill || '',
      d.onsetDate || '', d.onsetTime || '', d.firstSym || '', (d.syms || []).join(', '), d.treat || '', d.facility || '', rec.cby || rec.by || '', new Date(Number(rec.u))]);
  });
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('LINE_LISTING');
  if (sh) sh.clear(); else sh = ss.insertSheet('LINE_LISTING');
  sh.getRange(1, 1, out.length, head.length).setValues(out);
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
  sh.setFrozenRows(1);
}
