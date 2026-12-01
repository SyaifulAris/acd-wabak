/* ACD Wabak — penjana SPOTREP, SITREP dan Laporan Siasatan */
'use strict';
const Report = (() => {
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  const fD = s => { if (!s) return '-'; const [y, m, d] = String(s).split('-'); return d ? `${d}/${m}/${y}` : s; };
  const fDT = t => t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}, ${pad(t.getHours())}:${pad(t.getMinutes())}` : '-';
  const fDay = t => t ? `${HARI[t.getDay()]}, ${fDT(t)}` : '-';
  const pct = (x, dp = 1) => (x === null || x === undefined || !isFinite(x)) ? '-' : (x * 100).toFixed(dp) + '%';
  const num = (x, dp = 1) => (x === null || x === undefined || !isFinite(x)) ? '-' : (+x).toFixed(dp);
  const pv = p => p === null || p === undefined ? '-' : p < 0.001 ? '<0.001' : p.toFixed(3);
  const up = s => String(s || '').toUpperCase();
  const isFood = ctx => (ctx.d.kind || 'food') === 'food';
  const expWord = ctx => isFood(ctx) ? 'Makanan/minuman' : 'Pendedahan';
  const mealLabel = m => m ? `${m.label}${m.date ? ' ' + fD(m.date) : ''}${m.time ? ' (' + m.time + ')' : ''}` : '';
  const popText = ctx => ctx.popTotal ? `${ctx.popTotal} orang` + (ctx.pops.length > 1 ? ' (' + ctx.pops.filter(p => +p.n).map(p => `${p.group} ${p.n}`).join(', ') + ')' : '') : 'Belum dimaklumkan';
  const rrText = f => f && f.rr ? `RR ${num(f.rr, 2)}${f.adj ? '*' : ''} (95% CI ${num(f.lo, 2)}–${num(f.hi, 2)}), ${f.p < 0.001 ? 'p<0.001' : 'p=' + pv(f.p)}` : '-';
  const title = ctx => `KEJADIAN ${up(ctx.d.disease || 'WABAK')} DI ${up(ctx.d.place)}${ctx.d.district ? ', ' + up(ctx.d.district) : ''}${ctx.d.state ? ', ' + up(ctx.d.state) : ''}`;
  const sortActs = acts => acts.slice().sort((a, b) => ((a.d.date || '') + (a.d.time || '')).localeCompare((b.d.date || '') + (b.d.time || '')));
  const signer = () => {
    const s = DB.settings;
    return [`Disediakan oleh: ${s.userName || '……………………'}${s.position ? ', ' + s.position : ''}`, `${s.unit ? 'Unit ' + s.unit : ''}${s.pkd ? (s.unit ? ', ' : '') + s.pkd : ''}`, s.phone ? 'Tel: ' + s.phone : ''].filter(Boolean);
  };

  function background(ctx) {
    const d = ctx.d;
    const t = d.notifDate ? `Pada ${fD(d.notifDate)}${d.notifTime ? ' jam ' + d.notifTime : ''}` : 'Pada tarikh notifikasi';
    let s = `${t}, ${d.pkd || 'Pejabat Kesihatan Daerah'} telah menerima maklumat${d.notifSource ? ' daripada ' + d.notifSource : ''} berkenaan kejadian disyaki ${String(d.disease || 'wabak').toLowerCase()} di ${d.place || '-'}${d.district ? ', ' + d.district : ''}.`;
    if (d.expStart) s += ` Tempoh pendedahan yang disiasat ialah ${fD(d.expStart)}${d.expEnd && d.expEnd !== d.expStart ? ' hingga ' + fD(d.expEnd) : ''}.`;
    s += ctx.popTotal ? ` Seramai ${popText(ctx)} dianggarkan berisiko.` : '';
    s += ` Siasatan epidemiologi dan pengesanan kes aktif (ACD) telah dijalankan${d.team ? ' oleh ' + d.team : ''}.`;
    return s;
  }

  function spotrep(ctx, extra) {
    const d = ctx.d, L = [];
    L.push(`*SPOTREP*`, `*${title(ctx)}*`, '');
    L.push(`1. *Tarikh/masa maklumat diterima:* ${fD(d.notifDate)}${d.notifTime ? ', ' + d.notifTime : ''}`);
    L.push(`2. *Sumber maklumat:* ${d.notifSource || '-'}`);
    L.push(`3. *Lokasi kejadian:* ${d.place || '-'}${d.address ? ', ' + d.address : ''}${d.district ? ', ' + d.district : ''}${d.state ? ', ' + d.state : ''}`);
    L.push(`4. *Tempoh pendedahan:* ${d.expStart ? fD(d.expStart) + (d.expEnd && d.expEnd !== d.expStart ? ' – ' + fD(d.expEnd) : '') : '-'}`);
    L.push(`5. *Onset kes pertama:* ${fDT(ctx.firstOnset)}`);
    L.push(`   *Onset kes terkini:* ${fDT(ctx.lastOnset)}`);
    L.push(`6. *Populasi berisiko:* ${popText(ctx)}`);
    L.push(`7. *Bilangan disiasat (ACD):* ${ctx.nResp} orang`);
    L.push(`8. *Bilangan kes:* ${ctx.nCases} orang (L: ${ctx.male}, P: ${ctx.female})`);
    L.push(`   • Pesakit luar: ${ctx.outpatient}`, `   • Dimasukkan wad: ${ctx.admitted}`, `   • Kematian: ${ctx.deaths}`);
    L.push(`9. *Kadar serangan (AR):* ${ctx.popTotal ? pct(ctx.arPop) + ` (${ctx.nCases}/${ctx.popTotal}) populasi berisiko; ` : ''}${pct(ctx.arResp)} (${ctx.nCases}/${ctx.nResp}) dalam kalangan responden`);
    L.push(`10. *Gejala utama:* ${ctx.symptoms.slice(0, 5).map(s => `${s.name} (${pct(s.pct, 0)})`).join(', ') || '-'}`);
    const sus = ctx.suspect;
    L.push(`11. *${expWord(ctx)} disyaki (analisis awal):* ${sus ? `${sus.item.name} – ${mealLabel(sus.meal)}; AR terdedah ${pct(sus.ar1)} vs tidak terdedah ${pct(sus.ar0)}; ${rrText(sus)}` : 'Belum dikenal pasti'}`);
    if (ctx.incub.n) L.push(`12. *Tempoh inkubasi:* median ${num(ctx.incub.median)} jam (julat ${num(ctx.incub.min)}–${num(ctx.incub.max)} jam)`);
    const acts = sortActs(extra.actions);
    L.push(`${ctx.incub.n ? 13 : 12}. *Tindakan yang telah diambil:*`);
    if (acts.length) acts.forEach(a => L.push(`   • ${fD(a.d.date)}${a.d.time ? ' ' + a.d.time : ''} – ${a.d.text}${a.d.unit ? ' (' + a.d.unit + ')' : ''}`));
    else L.push('   • Siasatan dan ACD sedang dijalankan');
    L.push(`${ctx.incub.n ? 14 : 13}. *Status:* ${d.status === 'Aktif' ? 'Siasatan sedang dijalankan (wabak aktif)' : d.status || '-'}`);
    L.push('', ...signer(), `Tarikh/masa laporan: ${fDT(new Date())}`);
    return L.join('\n');
  }

  function sitrep(ctx, extra, no) {
    const d = ctx.d, L = [], now = new Date();
    const prev = (d.sitreps || []).filter(s => s.no < no).sort((a, b) => b.no - a.no)[0];
    L.push(`*SITREP BIL. ${no}*`, `*${title(ctx)}*`, `Sehingga: ${fDay(now)}`, '');
    L.push('*A. LATAR BELAKANG*', background(ctx), '');
    L.push('*B. SITUASI TERKINI*');
    L.push(`1. Jumlah kes kumulatif: *${ctx.nCases}*${prev ? ` (kes baharu sejak SITREP Bil. ${prev.no}: ${Math.max(0, ctx.nCases - prev.cases)})` : ''}; kes dengan onset dalam 24 jam lepas: ${ctx.new24}`);
    L.push(`2. Bilangan responden disiasat (ACD): ${ctx.nResp}${ctx.popTotal ? ` daripada ${ctx.popTotal} berisiko (liputan ${pct(ctx.nResp / ctx.popTotal)})` : ''}`);
    L.push(`3. Kadar serangan (AR): ${ctx.popTotal ? `${pct(ctx.arPop)} (populasi berisiko); ` : ''}${pct(ctx.arResp)} (responden)`);
    const grp = ctx.byOcc.filter(g => g.cases).map(g => `${g.label} ${g.cases}/${g.pop || g.n} (${pct(g.arPop ?? g.ar)})`);
    if (grp.length) L.push(`4. AR mengikut kumpulan: ${grp.join('; ')}`);
    L.push(`5. Jantina kes: Lelaki ${ctx.male}, Perempuan ${ctx.female}`);
    L.push(`6. Status rawatan: Pesakit luar ${ctx.outpatient}; Dimasukkan wad ${ctx.admitted}${ctx.admitted ? ` (masih di wad: ${ctx.stillWard})` : ''}; Kematian ${ctx.deaths}`);
    L.push(`7. Onset kes pertama: ${fDT(ctx.firstOnset)}; kes terkini: ${fDT(ctx.lastOnset)}${ctx.peak ? `; puncak: ${fDT(ctx.peak.t)} (${ctx.peak.n} kes)` : ''}`);
    L.push('');
    L.push('*C. PENEMUAN EPIDEMIOLOGI*');
    L.push(`1. Gejala: ${ctx.symptoms.map(s => `${s.name} ${pct(s.pct, 0)}`).join(', ') || '-'}`);
    if (ctx.firstSym.length) L.push(`2. Gejala terawal paling kerap: ${ctx.firstSym[0].name} (${pct(ctx.firstSym[0].pct, 0)})`);
    if (ctx.incub.n) L.push(`3. Tempoh inkubasi (dari ${mealLabel(ctx.incubMeal)}): median ${num(ctx.incub.median)} jam, julat ${num(ctx.incub.min)}–${num(ctx.incub.max)} jam (n=${ctx.incub.n})`);
    if (ctx.sigFoods.length) {
      L.push(`4. ${expWord(ctx)} yang menunjukkan perkaitan signifikan:`);
      ctx.sigFoods.slice(0, 5).forEach(f => L.push(`   • ${f.item.name} (${mealLabel(f.meal)}) – AR ${pct(f.ar1)} vs ${pct(f.ar0)}; ${rrText(f)}; ${pct(f.pctCases, 0)} kes mengambilnya`));
    } else L.push(`4. Tiada ${expWord(ctx).toLowerCase()} yang menunjukkan perkaitan signifikan setakat ini.`);
    if (isFood(ctx) && ctx.incub.n) L.push(`5. Petunjuk agen (perlu pengesahan makmal): ${Stats.agentHint(ctx)}`);
    L.push('');
    const env = extra.env && extra.env.d;
    L.push('*D. PENEMUAN PERSEKITARAN / KESELAMATAN MAKANAN*');
    if (env && (env.premise || env.findings)) {
      L.push(`1. Premis: ${env.premise || '-'}${env.premiseType ? ' (' + env.premiseType + ')' : ''}; diperiksa ${fD(env.inspDate)}${env.inspector ? ' oleh ' + env.inspector : ''}`);
      if (env.grade) L.push(`2. Gred/markah pemeriksaan: ${env.grade}`);
      if (env.handlers) L.push(`3. Pengendali makanan: ${env.handlers} orang; suntikan anti-tifoid ${env.handlersTyphoid || 0}/${env.handlers}; kursus pengendali makanan ${env.handlersCourse || 0}/${env.handlers}`);
      if (env.findings) L.push(`4. Penemuan: ${env.findings}`);
      if (env.water) L.push(`5. Bekalan air: ${env.water}`);
      if (env.legal) L.push(`6. Tindakan undang-undang: ${env.legal}`);
    } else L.push('Pemeriksaan sedang/akan dijalankan.');
    const vec = extra.vec && extra.vec.d;
    if (vec && (vec.findings || vec.activity)) {
      L.push('', '*E. PENEMUAN VEKTOR*');
      L.push(`${fD(vec.date)} – ${vec.activity || ''}`);
      if (vec.findings) L.push(`Penemuan: ${vec.findings}`);
      if (vec.index) L.push(`Indeks: ${vec.index}`);
      if (vec.control) L.push(`Kawalan: ${vec.control}`);
    }
    L.push('', '*F. PERSAMPELAN & KEPUTUSAN MAKMAL*');
    if (extra.samples.length) extra.samples.forEach((s, i) => L.push(`${i + 1}. ${s.d.type}${s.d.desc ? ' – ' + s.d.desc : ''}: ${s.d.qty || '-'} sampel (${fD(s.d.date)}${s.d.lab ? ', ' + s.d.lab : ''}) → *${s.d.result || 'Menunggu'}*`));
    else L.push('Tiada sampel direkodkan.');
    L.push('', '*G. TINDAKAN KAWALAN & PENCEGAHAN*');
    const acts = sortActs(extra.actions);
    if (acts.length) acts.forEach((a, i) => L.push(`${i + 1}. ${fD(a.d.date)}${a.d.time ? ' ' + a.d.time : ''} – ${a.d.text}${a.d.unit ? ' (' + a.d.unit + ')' : ''}`));
    else L.push('-');
    if (d.issues) L.push('', '*H. ISU & CADANGAN*', d.issues);
    L.push('', '*I. STATUS WABAK*');
    L.push(`${d.status || 'Aktif'}.${ctx.endDate ? ` Wabak boleh diisytiharkan tamat sekiranya tiada kes baharu sehingga ${fDT(ctx.endDate)} (2 × tempoh inkubasi maksimum ${ctx.incubMaxUsed} jam selepas onset kes terakhir).` : ''}`);
    L.push('', ...signer(), `Tarikh/masa laporan: ${fDT(now)}`);
    return L.join('\n');
  }

  /* ---------- Laporan penuh (HTML) ---------- */
  function table(head, rows, cls = '') {
    return `<table class="rt ${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${(r.cells || r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const brRows = (rows, usePop) => rows.map(g => [esc(g.label), g.n, g.cases, pct(g.ar), ...(usePop ? [g.pop ?? '-', g.arPop !== undefined ? pct(g.arPop) : '-'] : [])]);

  function full(ctx, extra) {
    const d = ctx.d, food = isFood(ctx);
    const charts = {
      epi: Charts.epi(ctx.epi, ctx.epiInterval, { marker: ctx.incubMealTime, markerLabel: ctx.suspect ? ctx.suspect.item.name.slice(0, 22) : '' }),
      sym: Charts.hbar(ctx.symptoms.map(s => ({ label: s.name, v: s.pct * 100, text: `${s.n} (${pct(s.pct, 0)})` })), { max: 100 })
    };
    let h = `<div class="report">`;
    h += `<div class="rp-head"><div class="rp-org">${esc(d.pkd || '')}${d.state ? ' · ' + esc(d.state) : ''}</div><h1>LAPORAN SIASATAN<br>${esc(title(ctx))}</h1><div class="rp-meta">Tarikh laporan: ${fDT(new Date())}</div></div>`;
    h += `<h2>1. Pengenalan</h2><p>${esc(background(ctx))}</p>`;
    h += `<h2>2. Objektif</h2><ol><li>Mengesahkan kejadian wabak dan diagnosis.</li><li>Menentukan magnitud dan taburan kes mengikut masa, tempat dan orang.</li><li>Mengenal pasti sumber, punca dan faktor risiko${food ? ' (makanan/minuman disyaki)' : ''}.</li><li>Mencadangkan langkah kawalan dan pencegahan.</li></ol>`;
    h += `<h2>3. Metodologi</h2><ul><li><b>Reka bentuk:</b> Kajian kohort retrospektif dalam kalangan populasi berisiko.</li><li><b>Definisi kes:</b> ${esc(d.caseDef || '-')}</li><li><b>Pengumpulan data:</b> Pengesanan kes aktif (ACD) menggunakan borang soal selidik berstruktur (temu bual / Google Form) merangkumi demografi, gejala, tarikh & masa onset dan ${food ? 'menu makanan/minuman yang diambil' : 'pendedahan'}.</li><li><b>Analisis:</b> Kadar serangan (AR), risiko relatif (RR) dengan selang keyakinan 95% (kaedah log), ujian tepat Fisher dua hujung (signifikan p&lt;0.05). Tempoh inkubasi dikira dari masa ${food ? 'hidangan' : 'pendedahan'} disyaki hingga onset.</li></ul>`;
    h += `<h2>4. Keputusan</h2><h3>4.1 Ringkasan kes</h3>`;
    h += `<p>Seramai <b>${ctx.nResp}</b> responden telah disiasat${ctx.popTotal ? ` daripada ${ctx.popTotal} orang berisiko` : ''}. <b>${ctx.nCases}</b> orang memenuhi definisi kes (Lelaki ${ctx.male}, Perempuan ${ctx.female}), memberikan AR keseluruhan <b>${ctx.popTotal ? pct(ctx.arPop) + '</b> (populasi berisiko) dan <b>' : ''}${pct(ctx.arResp)}</b> (responden). ${ctx.outpatient} kes dirawat sebagai pesakit luar, ${ctx.admitted} dimasukkan ke wad dan ${ctx.deaths} kematian.</p>`;
    const usePop = ctx.pops.some(p => +p.n);
    const ph = ['Kategori', 'Responden', 'Kes', 'AR (responden)', ...(usePop ? ['Populasi', 'AR (populasi)'] : [])];
    h += `<h3>4.2 Taburan kes mengikut orang</h3>`;
    h += `<p class="cap">Jadual 1: Taburan kes mengikut jantina</p>` + table(ph, brRows(ctx.bySex, usePop));
    h += `<p class="cap">Jadual 2: Taburan kes mengikut kumpulan umur (tahun)</p>` + table(ph.slice(0, 4), brRows(ctx.byAge, false));
    if (ctx.byOcc.length) h += `<p class="cap">Jadual 3: Taburan kes mengikut pekerjaan/kumpulan</p>` + table(ph, brRows(ctx.byOcc, usePop));
    if (ctx.byGroup.length > 1) h += `<p class="cap">Jadual 4: Taburan kes mengikut ${esc(d.groupLabel || 'kumpulan')}</p>` + table(ph.slice(0, 4), brRows(ctx.byGroup, false));
    h += `<h3>4.3 Gejala</h3><div class="chart">${charts.sym}</div>`;
    if (ctx.firstSym.length) h += `<p>Gejala terawal paling kerap ialah <b>${esc(ctx.firstSym[0].name)}</b> (${pct(ctx.firstSym[0].pct, 0)} kes).</p>`;
    h += `<h3>4.4 Taburan kes mengikut masa (lengkung epidemik)</h3><div class="chart">${charts.epi}</div>`;
    h += `<p>Onset kes pertama ${fDT(ctx.firstOnset)} dan kes terkini ${fDT(ctx.lastOnset)}${ctx.peak ? `, dengan puncak pada ${fDT(ctx.peak.t)} (${ctx.peak.n} kes)` : ''}.${ctx.noOnset ? ` ${ctx.noOnset} kes tiada maklumat onset.` : ''}</p>`;
    if (ctx.incub.n) h += `<h3>4.5 Tempoh inkubasi</h3><p>Berdasarkan ${esc(mealLabel(ctx.incubMeal))} (${esc(ctx.suspect.item.name)}), tempoh inkubasi median ialah <b>${num(ctx.incub.median)} jam</b> (IQR ${num(ctx.incub.q1)}–${num(ctx.incub.q3)}; julat ${num(ctx.incub.min)}–${num(ctx.incub.max)} jam; n=${ctx.incub.n}).</p>`;
    if (ctx.foods.length) {
      h += `<h3>4.6 Analisis ${food ? 'makanan/minuman' : 'pendedahan'} (AR spesifik)</h3><p class="cap">Jadual 5: Kadar serangan spesifik ${food ? 'makanan' : 'pendedahan'} (disusun mengikut RR)</p>`;
      h += table([food ? 'Hidangan' : 'Kumpulan', food ? 'Makanan/Minuman' : 'Pendedahan', 'Terdedah: Kes/Jum', 'AR', 'Tidak terdedah: Kes/Jum', 'AR', 'RR (95% CI)', 'p', '% kes terdedah'],
        ctx.foods.filter(f => f.n1 || f.n0).map(f => ({ cls: f.sig ? 'sig' : '', cells: [esc(mealLabel(f.meal)), esc(f.item.name), `${f.a}/${f.n1}`, pct(f.ar1), `${f.c}/${f.n0}`, pct(f.ar0), f.rr ? `${num(f.rr, 2)}${f.adj ? '*' : ''} (${num(f.lo, 2)}–${num(f.hi, 2)})` : '-', pv(f.p), pct(f.pctCases, 0)] })), 'small');
      h += `<p class="note">Baris berwarna: perkaitan signifikan (RR&gt;1, 95% CI tidak merangkumi 1, p&lt;0.05). *Pembetulan Haldane (+0.5) kerana terdapat sel kosong.</p>`;
    }
    const env = extra.env && extra.env.d;
    h += `<h2>5. Penemuan Persekitaran / Keselamatan Makanan</h2>`;
    if (env && (env.premise || env.findings)) {
      h += table(['Perkara', 'Penemuan'], [['Premis', esc(env.premise || '-') + (env.premiseType ? ` (${esc(env.premiseType)})` : '')], ['Tarikh pemeriksaan', fD(env.inspDate) + (env.inspector ? ' – ' + esc(env.inspector) : '')], ['Gred/markah', esc(env.grade || '-')], ['Pengendali makanan', env.handlers ? `${env.handlers} orang; anti-tifoid ${env.handlersTyphoid || 0}; kursus ${env.handlersCourse || 0}` : '-'], ['Bekalan air', esc(env.water || '-')], ['Penemuan', esc(env.findings || '-')], ['Tindakan undang-undang', esc(env.legal || '-')]]);
    } else h += `<p>Belum direkodkan.</p>`;
    const vec = extra.vec && extra.vec.d;
    let sec = 6;
    if (vec && (vec.findings || vec.activity)) {
      h += `<h2>${sec++}. Penemuan Vektor</h2>` + table(['Perkara', 'Keterangan'], [['Tarikh', fD(vec.date)], ['Aktiviti', esc(vec.activity || '-')], ['Penemuan', esc(vec.findings || '-')], ['Indeks', esc(vec.index || '-')], ['Kawalan', esc(vec.control || '-')]]);
    }
    h += `<h2>${sec++}. Persampelan & Keputusan Makmal</h2>`;
    h += extra.samples.length ? table(['Jenis', 'Keterangan', 'Bil.', 'Tarikh', 'Makmal', 'Keputusan'], extra.samples.map(s => [esc(s.d.type), esc(s.d.desc), s.d.qty || '-', fD(s.d.date), esc(s.d.lab), `<b>${esc(s.d.result || 'Menunggu')}</b>`])) : '<p>Tiada sampel direkodkan.</p>';
    h += `<h2>${sec++}. Tindakan Kawalan & Pencegahan</h2>`;
    const acts = sortActs(extra.actions);
    h += acts.length ? table(['Tarikh/Masa', 'Unit', 'Tindakan'], acts.map(a => [fD(a.d.date) + (a.d.time ? ' ' + a.d.time : ''), esc(a.d.unit), esc(a.d.text)])) : '<p>-</p>';
    h += `<h2>${sec++}. Perbincangan & Kesimpulan</h2><p>${esc(d.conclusion || autoConclusion(ctx))}</p>`;
    if (food && ctx.incub.n) h += `<p class="note"><b>Petunjuk agen (perlu pengesahan makmal):</b> ${esc(Stats.agentHint(ctx))}</p>`;
    h += `<h2>${sec++}. Cadangan</h2>${listify(d.recommendations || defaultRecs(ctx))}`;
    h += `<h2>${sec++}. Status Wabak</h2><p>${esc(d.status || 'Aktif')}.${ctx.endDate ? ` Wabak boleh diisytiharkan tamat sekiranya tiada kes baharu sehingga ${fDT(ctx.endDate)}.` : ''}</p>`;
    h += `<div class="sign">${signer().map(esc).join('<br>')}</div>`;
    h += `<h2 class="pb">Lampiran: Senarai Kes (Line Listing, tanpa nama)</h2>`;
    const ll = ctx.cases.slice().sort((a, b) => (Stats.onsetOf(a.d) || 0) - (Stats.onsetOf(b.d) || 0));
    h += table(['Bil', 'Umur', 'Jantina', 'Pekerjaan', esc(d.groupLabel || 'Kumpulan'), 'Onset', 'Gejala terawal', 'Gejala', 'Rawatan'],
      ll.map((r, i) => [i + 1, esc(r.d.age), r.d.sex || '-', esc(r.d.occ), esc(r.d.group), r.d.onsetDate ? fD(r.d.onsetDate) + ' ' + (r.d.onsetTime || '') : '-', esc(r.d.firstSym), esc((r.d.syms || []).join(', ')), esc(r.d.treat || '-')]), 'small');
    return { html: h + '</div>', charts };
  }

  function autoConclusion(ctx) {
    const food = isFood(ctx);
    let s = `Siasatan mengesahkan kejadian ${String(ctx.d.disease || 'wabak').toLowerCase()} di ${ctx.d.place || '-'} melibatkan ${ctx.nCases} kes dengan kadar serangan ${ctx.popTotal ? pct(ctx.arPop) + ' (populasi berisiko)' : pct(ctx.arResp) + ' (responden)'}.`;
    if (ctx.suspect && ctx.suspect.sig) s += ` Analisis kohort menunjukkan ${food ? 'pengambilan' : 'pendedahan kepada'} ${ctx.suspect.item.name} semasa ${mealLabel(ctx.suspect.meal)} mempunyai perkaitan signifikan dengan penyakit (${rrText(ctx.suspect)}), dan ${pct(ctx.suspect.pctCases, 0)} kes ${food ? 'telah mengambil makanan tersebut' : 'terdedah'}.`;
    else s += ` Tiada ${expWord(ctx).toLowerCase()} yang menunjukkan perkaitan signifikan secara statistik setakat ini.`;
    if (ctx.incub.n) s += ` Tempoh inkubasi median ${num(ctx.incub.median)} jam.`;
    s += ' Keputusan makmal diperlukan untuk mengesahkan agen penyebab.';
    return s;
  }
  function defaultRecs(ctx) {
    if (isFood(ctx)) return [
      'Semua pengendali makanan wajib menerima suntikan anti-tifoid dan menghadiri Kursus Latihan Pengendali Makanan yang diiktiraf KKM.',
      'Memastikan makanan dimasak sepenuhnya dan dihidang segera; elakkan menyimpan makanan masak pada suhu bilik untuk tempoh yang lama.',
      'Menyediakan dan menyelenggara peti sejuk serta termometer makanan; asingkan bahan mentah dan makanan masak.',
      'Meningkatkan kebersihan premis, peralatan dan amalan kebersihan diri pengendali (basuh tangan, apron, penutup kepala, kuku pendek).',
      'Kawalan vektor (lalat, lipas, tikus) dan pengurusan sisa yang berterusan di kawasan dapur.',
      'Pengurusan institusi melaporkan segera sebarang kes baharu kepada PKD; pemantauan kes diteruskan sehingga wabak diisytiharkan tamat.'
    ].join('\n');
    return [
      'Meneruskan pengesanan kes aktif dan pemantauan kontak sehingga tempoh 2 kali inkubasi maksimum tanpa kes baharu.',
      'Pengasingan kes bergejala dan rawatan segera di fasiliti kesihatan.',
      'Pembersihan dan disinfeksi kawasan berisiko; galakkan amalan kebersihan tangan dan etika batuk.',
      'Pendidikan kesihatan kepada populasi berisiko dan pihak pengurusan.'
    ].join('\n');
  }
  const listify = t => `<ol>${String(t).split(/\n+/).map(x => x.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;

  const CSS = `body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#111;line-height:1.45}h1{font-size:15pt;text-align:center;margin:6pt 0}h2{font-size:12.5pt;margin:14pt 0 4pt;border-bottom:1px solid #0f766e;color:#0f766e}h3{font-size:11.5pt;margin:10pt 0 4pt}.rp-head{text-align:center;margin-bottom:10pt}.rp-org,.rp-meta{font-size:10pt;color:#444}table.rt{border-collapse:collapse;width:100%;margin:4pt 0 8pt}table.rt th,table.rt td{border:1px solid #999;padding:3pt 5pt;font-size:10pt;text-align:left;vertical-align:top}table.rt th{background:#e6f2f1}table.small th,table.small td{font-size:8.5pt}tr.sig td{background:#fde2e2;font-weight:bold}.cap{font-weight:bold;font-size:10pt;margin:8pt 0 2pt}.note{font-size:9pt;color:#444}.sign{margin-top:18pt}.chart{margin:6pt 0;overflow-x:auto}.chart svg{max-width:100%;height:auto}`;

  /** Muat turun sebagai Word (.doc MHTML, imej carta terbenam) */
  async function toWord(rep, fname) {
    let html = rep.html;
    const parts = [];
    for (const [k, svg] of Object.entries(rep.charts)) {
      if (!svg.startsWith('<svg')) continue;
      const png = await Charts.toPng(svg, 2);
      if (!png) continue;
      const loc = `file:///C:/acd_${k}.png`;
      const w = Math.min(640, png.w);
      html = html.replace(svg, `<img src="${loc}" width="${w}" height="${Math.round(png.h * w / png.w)}">`);
      parts.push({ loc, data: png.data.split(',')[1] });
    }
    const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Laporan</title><style>${CSS}@page{size:A4;margin:2cm}</style></head><body>${html}</body></html>`;
    const B = '----=_ACD_WABAK_' + Date.now();
    const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/.{76}/g, '$&\r\n');
    let m = `MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${B}"; type="text/html"\r\n\r\n--${B}\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///C:/laporan.htm\r\n\r\n${b64(doc)}\r\n`;
    parts.forEach(p => { m += `--${B}\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\nContent-Location: ${p.loc}\r\n\r\n${p.data.replace(/.{76}/g, '$&\r\n')}\r\n`; });
    m += `--${B}--\r\n`;
    return new Blob([m], { type: 'application/msword' });
  }

  function lineListingCSV(ob, resps) {
    const d = ob.d, items = (d.meals || []).flatMap(m => m.items.map(it => ({ m, it })));
    const head = ['ID', 'Nama', 'No KP', 'Umur', 'Jantina', 'Pekerjaan', 'Status Perkahwinan', d.groupLabel || 'Kumpulan', 'No Tel', 'Kes (Y/N)', 'Tarikh onset', 'Masa onset', 'Gejala terawal', 'Gejala', 'Gejala lain', 'Rawatan', 'Fasiliti', 'Catatan', 'Aduan', 'Sumber', 'Direkod oleh', 'Unit',
      ...items.map(x => `${x.m.label} ${fD(x.m.date)} | ${x.it.name}`)];
    const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = resps.map(r => {
      const x = r.d;
      return [r.id, x.name, x.ic, x.age, x.sex, x.occ, x.marital, x.group, x.phone, x.ill, x.onsetDate, x.onsetTime, x.firstSym, (x.syms || []).join('; '), x.symOther, x.treat, x.facility, x.note, x.complaint, x.src || 'manual', r.cby || r.by, r.unit,
        ...items.map(y => ({ Y: 'Ya', N: 'Tidak' }[(x.exp || {})[y.it.id]] || ''))];
    });
    return '\uFEFF' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  }

  return { spotrep, sitrep, full, toWord, lineListingCSV, CSS, fD, fDT, pct, num, pv, mealLabel, title, rrText };
})();
