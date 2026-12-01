/* ACD Wabak — analisis epidemiologi */
'use strict';
const Stats = (() => {
  const lf = [0];
  const logFact = n => { for (let i = lf.length; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i); return lf[n]; };

  /** Ujian tepat Fisher dua hujung untuk jadual 2x2 */
  function fisher(a, b, c, d) {
    const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
    if (!n) return 1;
    const base = logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n);
    const lp = x => base - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x);
    const pObs = lp(a), lo = Math.max(0, c1 - r2), hi = Math.min(r1, c1);
    let p = 0;
    for (let x = lo; x <= hi; x++) { const l = lp(x); if (l <= pObs + 1e-7) p += Math.exp(l); }
    return Math.min(1, p);
  }

  /** Risiko relatif (kohort). a=terdedah sakit, b=terdedah tidak sakit, c=tidak terdedah sakit, d=tidak terdedah tidak sakit */
  function rr(a, b, c, d) {
    const n1 = a + b, n0 = c + d;
    const out = { a, b, c, d, n1, n0, ar1: n1 ? a / n1 : null, ar0: n0 ? c / n0 : null, rr: null, lo: null, hi: null, p: null, adj: false };
    if (!n1 || !n0) return out;
    let A = a, B = b, C = c, D = d;
    if (!a || !b || !c || !d) { A += .5; B += .5; C += .5; D += .5; out.adj = true; }
    const r = (A / (A + B)) / (C / (C + D));
    const se = Math.sqrt(1 / A - 1 / (A + B) + 1 / C - 1 / (C + D));
    out.rr = r; out.lo = Math.exp(Math.log(r) - 1.96 * se); out.hi = Math.exp(Math.log(r) + 1.96 * se);
    out.p = fisher(a, b, c, d);
    return out;
  }

  function quantile(sorted, q) {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function summary(arr) {
    const s = arr.filter(x => isFinite(x)).sort((x, y) => x - y);
    if (!s.length) return { n: 0 };
    return { n: s.length, min: s[0], max: s[s.length - 1], median: quantile(s, .5), q1: quantile(s, .25), q3: quantile(s, .75), mean: s.reduce((p, x) => p + x, 0) / s.length };
  }

  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const onsetOf = d => {
    if (!d || !d.onsetDate) return null;
    const t = new Date(d.onsetDate + 'T' + (d.onsetTime || '00:00') + ':00');
    return isNaN(t) ? null : t;
  };
  const mealTime = m => {
    if (!m || !m.date) return null;
    const t = new Date(m.date + 'T' + (m.time || '12:00') + ':00');
    return isNaN(t) ? null : t;
  };
  const isCase = d => d && d.ill === 'Y';
  const AGE_BANDS = [[0, 4], [5, 9], [10, 14], [15, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 200]];
  const ageBand = a => {
    const n = parseFloat(a); if (!isFinite(n)) return 'Tidak dinyatakan';
    const b = AGE_BANDS.find(([lo, hi]) => n >= lo && n <= hi);
    return b ? (b[1] >= 200 ? b[0] + '+' : b[0] + '–' + b[1]) : 'Tidak dinyatakan';
  };
  const SEX = { L: 'Lelaki', P: 'Perempuan' };

  function breakdown(resps, keyFn, order, pops) {
    const m = new Map();
    (order || []).forEach(k => m.set(k, { label: k, n: 0, cases: 0 }));
    resps.forEach(r => {
      const k = keyFn(r.d) || 'Tidak dinyatakan';
      if (!m.has(k)) m.set(k, { label: k, n: 0, cases: 0 });
      const o = m.get(k); o.n++; if (isCase(r.d)) o.cases++;
    });
    return [...m.values()].filter(o => o.n > 0).map(o => {
      o.ar = o.n ? o.cases / o.n : null;
      if (pops) {
        const p = pops.find(x => norm(x.group) === norm(o.label));
        if (p && +p.n > 0) { o.pop = +p.n; o.arPop = o.cases / o.pop; }
      }
      return o;
    });
  }

  /** Bin lengkung epidemik */
  function autoInterval(onsets) {
    if (onsets.length < 2) return 6;
    const span = (onsets[onsets.length - 1] - onsets[0]) / 3.6e6;
    if (span <= 24) return 1; if (span <= 72) return 3; if (span <= 168) return 6; if (span <= 24 * 30) return 24; return 168;
  }
  function epiBins(onsets, intervalH) {
    const s = onsets.slice().sort((a, b) => a - b);
    if (!s.length) return { bins: [], interval: intervalH || 6 };
    const iv = intervalH || autoInterval(s);
    const ms = iv * 3.6e6;
    const first = new Date(s[0]);
    let start;
    if (iv >= 24) { start = new Date(first.getFullYear(), first.getMonth(), first.getDate()); }
    else { start = new Date(first.getFullYear(), first.getMonth(), first.getDate(), Math.floor(first.getHours() / iv) * iv); }
    start = new Date(start.getTime() - ms); // satu bin kosong sebelum
    const bins = [];
    const endT = s[s.length - 1].getTime() + ms; // satu bin kosong selepas
    for (let t = start.getTime(); t <= endT; t += ms) bins.push({ t: new Date(t), n: 0 });
    s.forEach(o => { const i = Math.floor((o - start) / ms); if (bins[i]) bins[i].n++; });
    return { bins, interval: iv };
  }

  /** Analisis penuh satu wabak */
  function analyze(ob, resps, opt = {}) {
    const d = ob.d || {};
    const pops = (d.populations || []).filter(p => p.group || p.n);
    const popTotal = pops.reduce((s, p) => s + (+p.n || 0), 0);
    const cases = resps.filter(r => isCase(r.d));
    const nResp = resps.length, nCases = cases.length;
    const ctx = { ob, d, resps, cases, nResp, nCases, popTotal, pops };
    ctx.arResp = nResp ? nCases / nResp : null;
    ctx.arPop = popTotal ? nCases / popTotal : null;
    ctx.male = cases.filter(r => r.d.sex === 'L').length;
    ctx.female = cases.filter(r => r.d.sex === 'P').length;

    // rawatan
    const tr = { 'Pesakit Luar': 0, 'Dimasukkan Wad': 0, 'Meninggal Dunia': 0 };
    cases.forEach(r => { if (tr[r.d.treat] !== undefined) tr[r.d.treat]++; });
    ctx.outpatient = tr['Pesakit Luar']; ctx.admitted = tr['Dimasukkan Wad']; ctx.deaths = tr['Meninggal Dunia'];
    ctx.stillWard = cases.filter(r => r.d.treat === 'Dimasukkan Wad' && !r.d.discharged).length;

    // taburan
    ctx.bySex = breakdown(resps, x => SEX[x.sex], ['Lelaki', 'Perempuan'], pops);
    ctx.byAge = breakdown(resps, x => ageBand(x.age), AGE_BANDS.map(b => b[1] >= 200 ? b[0] + '+' : b[0] + '–' + b[1]));
    ctx.byOcc = breakdown(resps, x => x.occ, d.occupations || [], pops);
    ctx.byGroup = breakdown(resps, x => x.group, d.groups || []);

    // gejala
    const symNames = (d.symptoms || []).slice();
    const symCount = new Map(symNames.map(s => [s, 0]));
    const firstCount = new Map();
    cases.forEach(r => {
      const set = new Set(r.d.syms || []); if (r.d.firstSym) set.add(r.d.firstSym);
      set.forEach(s => symCount.set(s, (symCount.get(s) || 0) + 1));
      if (r.d.firstSym) firstCount.set(r.d.firstSym, (firstCount.get(r.d.firstSym) || 0) + 1);
    });
    ctx.symptoms = [...symCount.entries()].map(([name, n]) => ({ name, n, pct: nCases ? n / nCases : 0 })).filter(s => s.n > 0).sort((a, b) => b.n - a.n);
    ctx.firstSym = [...firstCount.entries()].map(([name, n]) => ({ name, n, pct: nCases ? n / nCases : 0 })).sort((a, b) => b.n - a.n);

    // onset
    const onsets = cases.map(r => onsetOf(r.d)).filter(Boolean).sort((a, b) => a - b);
    ctx.onsets = onsets; ctx.noOnset = nCases - onsets.length;
    ctx.firstOnset = onsets[0] || null; ctx.lastOnset = onsets[onsets.length - 1] || null;
    const eb = epiBins(onsets, opt.interval || d.epiInterval || 0);
    ctx.epi = eb.bins; ctx.epiInterval = eb.interval;
    const peak = eb.bins.reduce((m, b) => (!m || b.n > m.n) ? b : m, null);
    ctx.peak = peak && peak.n ? peak : null;
    const now = opt.now || new Date();
    ctx.new24 = onsets.filter(t => now - t <= 864e5 && now - t >= 0).length;

    // analisis pendedahan / makanan
    const foods = [];
    (d.meals || []).forEach(m => (m.items || []).forEach(it => {
      let a = 0, b = 0, c = 0, dd = 0;
      resps.forEach(r => {
        const e = r.d.exp && r.d.exp[it.id]; if (e !== 'Y' && e !== 'N') return;
        const ill = isCase(r.d);
        if (e === 'Y') ill ? a++ : b++; else ill ? c++ : dd++;
      });
      const s = rr(a, b, c, dd);
      s.meal = m; s.item = it;
      s.pctCases = (a + c) ? a / (a + c) : null;
      s.sig = s.p !== null && s.p < 0.05 && s.lo > 1;
      foods.push(s);
    }));
    foods.sort((x, y) => (y.sig - x.sig) || ((y.rr || 0) - (x.rr || 0)));
    ctx.foods = foods;
    ctx.sigFoods = foods.filter(f => f.sig);
    let sus = d.suspectItem ? foods.find(f => f.item.id === d.suspectItem) : null;
    if (!sus) sus = ctx.sigFoods[0] || null;
    ctx.suspect = sus;
    ctx.suspectManual = !!(d.suspectItem && sus && sus.item.id === d.suspectItem);

    // tempoh inkubasi
    ctx.incub = { n: 0 };
    if (sus) {
      const mt = mealTime(sus.meal);
      ctx.incubMeal = sus.meal; ctx.incubMealTime = mt;
      if (mt) {
        const hrs = []; let neg = 0;
        cases.forEach(r => {
          if (!(r.d.exp && r.d.exp[sus.item.id] === 'Y')) return;
          const o = onsetOf(r.d); if (!o) return;
          const h = (o - mt) / 3.6e6; if (h < 0) { neg++; return; } hrs.push(h);
        });
        ctx.incub = summary(hrs); ctx.incub.hours = hrs; ctx.incub.neg = neg;
      }
    }

    // jangkaan tamat wabak: 2 x tempoh inkubasi maksimum selepas onset kes terakhir
    const incMax = +d.incubMax || (ctx.incub.max ? Math.ceil(ctx.incub.max) : 0);
    ctx.incubMaxUsed = incMax;
    ctx.endDate = (ctx.lastOnset && incMax) ? new Date(ctx.lastOnset.getTime() + 2 * incMax * 3.6e6) : null;
    return ctx;
  }

  /** Petunjuk agen bagi keracunan makanan berdasarkan tempoh inkubasi & gejala (perlu pengesahan makmal) */
  function agentHint(ctx) {
    if (!ctx.incub || !ctx.incub.n) return '';
    const med = ctx.incub.median;
    const pct = name => { const s = ctx.symptoms.find(x => norm(x.name).includes(norm(name))); return s ? s.pct : 0; };
    const vom = pct('muntah'), dia = Math.max(pct('cirit'), pct('diarr')), fev = pct('demam');
    if (med < 1) return 'Tempoh inkubasi sangat singkat (<1 jam) — pertimbangkan toksin kimia/logam berat atau toksin marin.';
    if (med <= 6 && vom >= 0.5) return 'Inkubasi pendek (1–6 jam) dengan muntah dominan — selaras dengan toksin pra-terbentuk seperti Staphylococcus aureus atau Bacillus cereus (jenis emetik).';
    if (med <= 6) return 'Inkubasi pendek (1–6 jam) — kemungkinan toksin pra-terbentuk (S. aureus / B. cereus emetik).';
    if (med <= 16 && dia >= 0.5 && fev < 0.3) return 'Inkubasi 6–16 jam dengan cirit-birit & sakit perut dominan, sedikit demam — selaras dengan Clostridium perfringens atau B. cereus (jenis diarea).';
    if (med <= 72 && fev >= 0.3 && dia >= 0.5) return 'Inkubasi 12–72 jam dengan demam dan cirit-birit — pertimbangkan Salmonella spp., Shigella, Campylobacter atau E. coli patogenik.';
    if (med <= 72 && vom >= 0.4) return 'Inkubasi 12–48 jam dengan muntah & cirit-birit — pertimbangkan Norovirus.';
    return 'Corak inkubasi/gejala tidak khusus — rujuk keputusan makmal.';
  }

  return { fisher, rr, summary, quantile, analyze, epiBins, autoInterval, ageBand, onsetOf, mealTime, isCase, norm, agentHint, SEX };
})();
