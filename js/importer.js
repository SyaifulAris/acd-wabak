/* ACD Wabak — import respons Google Form (CSV atau terus dari Sheet melalui Apps Script) */
'use strict';
const Importer = (() => {
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (ch !== '\r') f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }
  const pad = n => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  function parseDate(s) {
    s = String(s || '').trim(); if (!s) return ''; let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return ymd(m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) {
      let d = +m[1], mo = +m[2], y = +m[3]; if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      return ymd(y, mo, d);
    }
    const t = Date.parse(s); if (!isNaN(t)) { const x = new Date(t); return ymd(x.getFullYear(), x.getMonth() + 1, x.getDate()); }
    return '';
  }
  function parseTime(s) {
    s = String(s || '').trim();
    const m = s.match(/(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(AM|PM|PG|PTG|PAGI|PETANG|MALAM|TGH)?/i); if (!m) return '';
    let h = +m[1]; const mi = +m[2]; const ap = (m[3] || '').toUpperCase();
    if (/PM|PTG|PETANG|MALAM/.test(ap) && h < 12) h += 12;
    if (/AM|PG|PAGI/.test(ap) && h === 12) h = 0;
    if (/TGH/.test(ap) && h < 11) h += 12;
    return (h < 24 && mi < 60) ? `${pad(h)}:${pad(mi)}` : '';
  }
  const yn = v => { const s = String(v || '').trim().toUpperCase(); if (/^(YA|YES|Y)$/.test(s)) return 'Y'; if (/^(TIDAK|TAK|NO|N)$/.test(s)) return 'N'; return ''; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const cleanItem = s => String(s).replace(/^\s*\d+\s*[.)]\s*/, '').replace(/\s+/g, ' ').trim();

  /** Kenal pasti peranan setiap lajur */
  function mapHeaders(headers, rows) {
    const H = headers.map(h => String(h || '').trim());
    const role = H.map(() => null);
    const find = (re, from = 0) => H.findIndex((h, i) => i >= from && role[i] === null && re.test(h));
    const setR = (re, r) => { const i = find(re); if (i >= 0) role[i] = r; return i; };
    setR(/^(timestamp|cap masa|tarikh dan masa|masa cap)/i, 'ts');
    setR(/^nama(\s|$)(?!.*pekerjaan)/i, 'name');
    setR(/(no\.?\s*k\/?p|kad pengenalan|passport|mykad|no\.? ic)/i, 'ic');
    setR(/^umur/i, 'age');
    setR(/jantina|sex|gender/i, 'sex');
    setR(/pekerjaan|occupation/i, 'occ');
    setR(/perkahwinan/i, 'marital');
    setR(/^(tingkatan|kelas|tahun|darjah)/i, 'group');
    setR(/(mengalami|bergejala|ada sakit|jatuh sakit)/i, 'ill');
    setR(/(tarikh).*(mula|onset)/i, 'onsetDate');
    setR(/(masa).*(mula|onset)/i, 'onsetTime');
    setR(/(terawal|pertama)/i, 'firstSym');
    setR(/(simptom|gejala).*(lain)|(lain).*(simptom|gejala)|^simptom|^gejala/i, 'syms');
    setR(/no\.? ?(tel|telefon|hp)/i, 'phone');
    H.forEach((h, i) => { if (role[i] === null && /^aduan/i.test(h)) role[i] = 'complaint'; });
    H.forEach((h, i) => { if (role[i] === null && /^catatan/i.test(h)) role[i] = 'note'; });
    H.forEach((h, i) => { if (role[i] === null && /(selain dewan makan|makanan lain|luar dewan)/i.test(h)) role[i] = 'other'; });
    // lajur makanan: nilai kebanyakannya Ya/Tidak
    H.forEach((h, i) => {
      if (role[i] !== null) return;
      const vals = rows.map(r => String(r[i] || '').trim()).filter(Boolean);
      if (vals.length && vals.filter(v => yn(v)).length / vals.length >= .8) role[i] = 'food';
    });
    // kumpulan hidangan: dipisahkan oleh lajur "MAKANAN SELAIN DEWAN MAKAN"
    const groups = []; let cur = { items: [], otherCol: null };
    role.forEach((r, i) => {
      if (r === 'food') cur.items.push(i);
      else if (r === 'other') { cur.otherCol = i; if (cur.items.length) { groups.push(cur); cur = { items: [], otherCol: null }; } }
    });
    if (cur.items.length) groups.push(cur);
    return { H, role, groups };
  }

  /** rows: tatasusunan baris (termasuk header di baris 0) */
  function importRows(ob, all) {
    if (!all || all.length < 2) throw new Error('Tiada data respons.');
    const headers = all[0], rows = all.slice(1);
    const { H, role, groups } = mapHeaders(headers, rows);
    const d = JSON.parse(JSON.stringify(ob.d));
    const foodCols = groups.flatMap(g => g.items);
    const curItems = (d.meals || []).flatMap(m => m.items.map(it => ({ m, it })));
    let rebuilt = false;
    if (foodCols.length && curItems.length !== foodCols.length) {
      if (curItems.length && !confirm(`Menu dalam app (${curItems.length} item) tidak sepadan dengan fail (${foodCols.length} item).\nBina semula menu daripada fail? (Label & masa hidangan dikekalkan jika bilangan hidangan sama)`)) throw new Error('Import dibatalkan.');
      const old = d.meals || [];
      d.meals = groups.map((g, gi) => ({
        id: (old[gi] && old[gi].id) || Templates.mid(),
        label: (old.length === groups.length && old[gi].label) || `Hidangan ${gi + 1}`,
        date: (old.length === groups.length && old[gi].date) || '', time: (old.length === groups.length && old[gi].time) || '',
        items: g.items.map(ci => ({ id: Templates.iid(), name: cleanItem(H[ci]) }))
      }));
      rebuilt = true;
    }
    const items = d.meals.flatMap(m => m.items);
    const colItem = {}; foodCols.forEach((ci, k) => { if (items[k]) colItem[ci] = items[k].id; });
    const colMealOther = {}; groups.forEach((g, gi) => { if (g.otherCol !== null && d.meals[gi]) colMealOther[g.otherCol] = d.meals[gi].id; });
    const symList = d.symptoms || [];
    const matchSym = s => { const n = Stats.norm(s); return symList.find(x => Stats.norm(x) === n) || symList.find(x => n && (Stats.norm(x).includes(n) || n.includes(Stats.norm(x)))); };
    const occList = d.occupations || [];
    const newOcc = new Set(), newGroups = new Set();
    const idx = r => role.indexOf(r);
    let added = 0, skipped = 0;
    const recs = [];
    rows.forEach(r => {
      const g = k => { const i = idx(k); return i >= 0 ? String(r[i] || '').trim() : ''; };
      const key = (g('ts') || '') + '|' + g('ic') + '|' + g('name');
      const id = 're_gf_' + hash(ob.id + key);
      if (DB.get(id)) { skipped++; return; }
      const sexRaw = g('sex').toUpperCase();
      const resp = {
        name: g('name'), ic: g('ic'), age: g('age').replace(/[^\d.]/g, ''), sex: /^L|^M/.test(sexRaw) ? 'L' : /^P|^F/.test(sexRaw) ? 'P' : '',
        occ: g('occ').toUpperCase(), marital: g('marital').toUpperCase(), group: g('group'), phone: g('phone'),
        ill: yn(g('ill')), syms: [], exp: {}, otherFood: {}, note: g('note'), complaint: g('complaint'), src: 'gform', srcTs: g('ts')
      };
      if (resp.occ && !occList.map(o => o.toUpperCase()).includes(resp.occ)) newOcc.add(resp.occ);
      if (resp.group && !(d.groups || []).includes(resp.group)) newGroups.add(resp.group);
      if (resp.ill === 'Y') {
        resp.onsetDate = parseDate(g('onsetDate')); resp.onsetTime = parseTime(g('onsetTime'));
        resp.firstSym = matchSym(g('firstSym')) || g('firstSym');
        const other = [];
        g('syms').split(/,\s*|;\s*/).map(s => s.trim()).filter(Boolean).forEach(s => { const m = matchSym(s); if (m) { if (!resp.syms.includes(m)) resp.syms.push(m); } else other.push(s); });
        if (other.length) resp.symOther = other.join(', ');
      }
      Object.keys(colItem).forEach(ci => { const v = yn(r[ci]); if (v) resp.exp[colItem[ci]] = v; });
      Object.keys(colMealOther).forEach(ci => { const v = String(r[ci] || '').trim(); if (v && !/^(nil|tiada|-|no|none)$/i.test(v)) resp.otherFood[colMealOther[ci]] = v; });
      recs.push({ id, resp }); added++;
    });
    if (newOcc.size) d.occupations = occList.concat([...newOcc]);
    if (newGroups.size) d.groups = (d.groups || []).concat([...newGroups].sort());
    DB.batch(() => {
      if (rebuilt || newOcc.size || newGroups.size) DB.put('outbreak', ob.id, d, ob.id);
      recs.forEach(x => DB.put('resp', ob.id, x.resp, x.id));
    });
    return { added, skipped, rebuilt, foodCols: foodCols.length, unmapped: H.filter((h, i) => role[i] === null && h) };
  }
  return { parseCSV, importRows, parseDate, parseTime, mapHeaders };
})();
