/* ACD Wabak — templat jenis wabak, templat borang SM Sains Segamat & data latihan */
'use strict';
const Templates = (() => {
  const KINDS = {
    food: {
      label: 'Keracunan Makanan', disease: 'Keracunan Makanan', incubMax: 72,
      symptoms: ['Demam', 'Sakit Kepala', 'Sakit perut', 'Cirit birit/ Diarrhea', 'Loya', 'Muntah'],
      caseDef: 'Individu yang mengambil makanan/minuman di {lokasi} dalam tempoh {tempoh} dan mengalami sekurang-kurangnya SATU daripada gejala berikut: cirit-birit, muntah, sakit perut, loya atau demam.'
    },
    hfmd: {
      label: 'HFMD', disease: 'Penyakit Tangan, Kaki dan Mulut (HFMD)', incubMax: 168,
      symptoms: ['Demam', 'Ulser mulut', 'Ruam/lepuh tapak tangan', 'Ruam/lepuh tapak kaki', 'Ruam punggung', 'Sakit tekak', 'Hilang selera makan'],
      caseDef: 'Individu di {lokasi} yang mengalami ruam/lepuh pada tapak tangan, tapak kaki atau ulser mulut, dengan atau tanpa demam, dalam tempoh {tempoh}.'
    },
    ili: {
      label: 'ILI / COVID-19', disease: 'Penyakit Seperti Influenza (ILI) / COVID-19', incubMax: 168,
      symptoms: ['Demam', 'Batuk', 'Sakit tekak', 'Selesema', 'Sakit badan', 'Sesak nafas', 'Hilang deria bau/rasa'],
      caseDef: 'Individu di {lokasi} yang mengalami demam (≥38°C) DAN batuk atau sakit tekak dalam tempoh {tempoh}.'
    },
    varicella: {
      label: 'Cacar Air', disease: 'Cacar Air (Varicella)', incubMax: 504,
      symptoms: ['Demam', 'Ruam vesikular', 'Gatal', 'Lesu', 'Hilang selera makan'],
      caseDef: 'Individu di {lokasi} yang mengalami ruam makulopapular-vesikular menyeluruh secara mendadak dalam tempoh {tempoh}.'
    },
    dengue: {
      label: 'Denggi / Arbovirus', disease: 'Denggi', incubMax: 336,
      symptoms: ['Demam', 'Sakit kepala', 'Sakit belakang mata', 'Sakit otot/sendi', 'Ruam', 'Pendarahan', 'Loya/Muntah'],
      caseDef: 'Individu di {lokasi} yang mengalami demam akut DAN sekurang-kurangnya dua gejala: sakit kepala, sakit belakang mata, sakit otot/sendi, ruam atau manifestasi pendarahan, dalam tempoh {tempoh}.'
    },
    other: { label: 'Lain-lain', disease: 'Penyakit Berjangkit', incubMax: 0, symptoms: ['Demam'], caseDef: '' }
  };

  const mid = () => 'm' + Math.random().toString(36).slice(2, 8);
  const iid = () => 'i' + Math.random().toString(36).slice(2, 9);
  const meal = (label, date, time, items) => ({ id: mid(), label, date, time, items: items.map(n => ({ id: iid(), name: n })) });

  function blank(kind = 'food') {
    const k = KINDS[kind] || KINDS.other;
    return {
      name: '', kind, disease: k.disease, place: '', address: '', district: '', state: '', pkd: DB.settings.pkd || '',
      notifDate: new Date().toISOString().slice(0, 10), notifTime: '', notifSource: '', notifBy: '',
      expStart: '', expEnd: '', populations: [{ group: 'Pelajar', n: '' }, { group: 'Guru', n: '' }, { group: 'Staf', n: '' }],
      caseDef: k.caseDef, symptoms: k.symptoms.slice(), occupations: ['PELAJAR', 'GURU', 'STAF', 'PENGENDALI MAKANAN'],
      groupLabel: 'Tingkatan', groups: ['1', '2', '3', '4', '5', '6'], meals: [], incubMax: k.incubMax,
      team: '', status: 'Aktif', recommendations: '', issues: '', conclusion: '', sitreps: []
    };
  }

  /** Templat dari Google Form "SIASATAN KES KERACUNAN MAKANAN SM SAINS SEGAMAT 01/12/2026" */
  function smss() {
    const d = blank('food');
    Object.assign(d, {
      name: 'Keracunan Makanan SM Sains Segamat', place: 'SM Sains Segamat (Dewan Makan)', district: 'Segamat', state: 'Johor',
      pkd: 'PKD Segamat', notifDate: '2026-12-01', expStart: '2026-11-28', expEnd: '2026-11-30',
      populations: [{ group: 'PELAJAR', n: '' }, { group: 'GURU', n: '' }, { group: 'STAF', n: '' }],
      occupations: ['PELAJAR', 'GURU'], groupLabel: 'Tingkatan', groups: ['1', '2', '3', '4', '5', '6'],
      formRef: 'https://docs.google.com/forms/d/e/1FAIpQLScCLLg5t4bd-ImdXToEi6AXzjNao8r2bu5pAhI3dPwviyv7xw/viewform'
    });
    d.caseDef = 'Individu yang makan/minum di Dewan Makan SM Sains Segamat antara 28 hingga 30 November 2026 dan mengalami sekurang-kurangnya SATU gejala: cirit-birit, muntah, sakit perut, loya, demam atau sakit kepala.';
    d.meals = [
      meal('Sarapan', '2026-11-28', '07:00', ['MINUMAN SUSU BERCOKLAT', 'NASI GORENG CENDAWAN']),
      meal('Makan Tengahari', '2026-11-28', '13:00', ['NASI PUTIH', 'IKAN SENGANGIN MASAK KARI', 'UDANG GORENG KUNYIT', 'SAWI JEPUN GORENG', 'BETIK', 'AIR KOSONG']),
      meal('Minum Petang', '2026-11-28', '16:30', ['KEK CHIFFON', 'MINUM SUSU BERMALTA']),
      meal('Makan Malam', '2026-11-28', '19:30', ['NASI PUTIH', 'SUP AYAM', 'KUBIS GORENG', 'EPAL MERAH']),
      meal('Minum Malam', '2026-11-28', '21:30', ['PAU AYAM', 'MINUM BERMALTA']),
      meal('Sarapan', '2026-11-29', '07:00', ['KUETIAU GORENG', 'MINUMAN BERMALTA']),
      meal('Makan Tengahari', '2026-11-29', '13:00', ['NASI PUTIH', 'AYAM MASAK LEMAK CILI API', 'SAMBAL GORENG JAWA', 'KUBIS GORENG', 'BUAH LAI']),
      meal('Minum Petang', '2026-11-29', '16:30', ['SAMOSA', 'MINUMAN BERMALTA']),
      meal('Makan Malam', '2026-11-29', '19:30', ['NASI PUTIH', 'IKAN KEMBUNG MASAK SAMBAL', 'KACANG PANJANG GORENG DAN LOBAK MERAH', 'PISANG BERANGAN']),
      meal('Minum Malam', '2026-11-29', '21:30', ['BAN MANIS', 'MINUMAN BERMALTA']),
      meal('Sarapan', '2026-11-30', '07:00', ['BIHUN SOTO', 'SAMBAL KICAP', 'MINUMAN BERMALTA']),
      meal('Makan Tengahari', '2026-11-30', '13:00', ['NASI PUTIH', 'IKAN TENGGIRI ASAM PEDAS', 'SAMBAL GORENG JAWA', 'SAYUR CAMPUR', 'BUAH OREN', 'AIR KOSONG']),
      meal('Minum Petang', '2026-11-30', '16:30', ['KARIPAP BERINTI DAGING', 'KOPI O']),
      meal('Makan Malam', '2026-11-30', '19:30', ['NASI TOMATO', 'AYAM GORENG REMPAH', 'DALCA', 'PAPADOM', 'TEMBIKAI MERAH']),
      meal('Minum Malam', '2026-11-30', '21:30', ['MINI PIZZA', 'MINUMAN BERMALTA'])
    ];
    return d;
  }

  /** Data latihan / simulasi (dijana rawak dengan benih tetap) */
  function training() { return DB.batch(trainingInner); }
  function trainingInner() {
    let seed = 20261201;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const d = smss();
    Object.assign(d, {
      name: 'LATIHAN – Keracunan Makanan Asrama (Simulasi)', place: 'Sekolah Berasrama Contoh (Dewan Makan)', district: 'Daerah Contoh', state: 'Johor',
      pkd: DB.settings.pkd || 'PKD Contoh', notifDate: '2026-11-30', notifTime: '21:15', notifSource: 'Pengetua sekolah (panggilan telefon ke Bilik Gerakan CDC)',
      populations: [{ group: 'PELAJAR', n: 620 }, { group: 'GURU', n: 40 }, { group: 'STAF', n: 25 }], occupations: ['PELAJAR', 'GURU', 'STAF'],
      team: 'Unit CDC, Unit Vektor, Unit Keselamatan & Kualiti Makanan, Pegawai Perubatan', formRef: ''
    });
    d.caseDef = 'Individu yang makan/minum di Dewan Makan Sekolah Berasrama Contoh antara 28–30/11/2026 dan mengalami sekurang-kurangnya SATU gejala: cirit-birit, muntah, sakit perut, loya atau demam.';
    const ob = DB.put('outbreak', null, d);
    const culpritMeal = d.meals[6], culprit = culpritMeal.items[1]; // Ayam masak lemak cili api 29/11
    const mt = new Date(culpritMeal.date + 'T' + culpritMeal.time + ':00');
    const pad = n => String(n).padStart(2, '0');
    const itemP = {}; d.meals.forEach(m => m.items.forEach(it => itemP[it.id] = .55 + rnd() * .4));
    for (let i = 1; i <= 320; i++) {
      const occ = rnd() < .86 ? 'PELAJAR' : (rnd() < .65 ? 'GURU' : 'STAF');
      const age = occ === 'PELAJAR' ? 13 + Math.floor(rnd() * 5) : 25 + Math.floor(rnd() * 30);
      const exp = {}; d.meals.forEach(m => m.items.forEach(it => exp[it.id] = rnd() < itemP[it.id] ? 'Y' : 'N'));
      const ateC = rnd() < .78; exp[culprit.id] = ateC ? 'Y' : 'N';
      if (ateC) exp[culpritMeal.items[0].id] = rnd() < .97 ? 'Y' : 'N';
      const ill = ateC ? rnd() < .52 : rnd() < .04;
      const r = {
        name: 'Responden ' + String(i).padStart(3, '0'), ic: '', age, sex: rnd() < .5 ? 'L' : 'P', occ,
        marital: occ === 'PELAJAR' ? '' : (rnd() < .7 ? 'BERKAHWIN' : 'BUJANG'), group: occ === 'PELAJAR' ? String(age - 12) : '',
        ill: ill ? 'Y' : 'N', exp, otherFood: {}, syms: [], treat: '', src: 'latihan'
      };
      if (ill) {
        let h = ateC ? Math.exp(Math.log(11) + .45 * (rnd() + rnd() + rnd() - 1.5) * 1.6) : 6 + rnd() * 60;
        const o = new Date(mt.getTime() + h * 3.6e6);
        r.onsetDate = `${o.getFullYear()}-${pad(o.getMonth() + 1)}-${pad(o.getDate())}`; r.onsetTime = `${pad(o.getHours())}:${pad(Math.floor(o.getMinutes() / 5) * 5)}`;
        const P = { 'Sakit perut': .9, 'Cirit birit/ Diarrhea': .82, 'Loya': .55, 'Muntah': .35, 'Demam': .22, 'Sakit Kepala': .3 };
        r.syms = Object.keys(P).filter(s => rnd() < P[s]); if (!r.syms.length) r.syms = ['Sakit perut'];
        r.firstSym = r.syms.includes('Sakit perut') && rnd() < .6 ? 'Sakit perut' : pick(r.syms);
        const t = rnd(); r.treat = t < .62 ? 'Pesakit Luar' : t < .68 ? 'Dimasukkan Wad' : 'Tiada';
        if (r.treat !== 'Tiada') r.facility = r.treat === 'Dimasukkan Wad' ? 'Hospital Contoh' : 'Klinik Kesihatan Contoh';
      }
      DB.put('resp', ob.id, r);
    }
    DB.put('env', ob.id, {
      premise: 'Dapur & Dewan Makan Asrama', premiseType: 'Kantin/Dewan makan institusi', inspDate: '2026-12-01', inspector: 'PPKP Unit Keselamatan & Kualiti Makanan',
      grade: 'C (68%)', handlers: 8, handlersTyphoid: 6, handlersCourse: 5,
      findings: 'Lauk ayam dimasak seawal 09:00 dan dibiarkan pada suhu bilik sehingga dihidang 13:00. Tiada termometer makanan. Peti sejuk tidak berfungsi dengan baik (suhu 12°C). Seorang pengendali makanan tidak memakai apron dan penutup kepala.',
      legal: 'Arahan penutupan premis di bawah Seksyen 11 Akta Makanan 1983', water: 'Bekalan air awam (SAJ), baki klorin memuaskan'
    }, 'env_' + ob.id);
    DB.put('vec', ob.id, { date: '2026-12-01', activity: 'Pemeriksaan kehadiran lalat, lipas dan tikus di dapur & stor', findings: 'Kehadiran lipas di stor bahan kering dan lalat di kawasan tong sampah dapur. Tiada kesan tikus.', control: 'Semburan sisa (residual spraying) dan kawalan lalat di kawasan dapur.' }, 'vec_' + ob.id);
    [['Klinikal – Rectal swab', 'Kes bergejala', 12, 'MKAK Johor Bahru', 'Menunggu'],
     ['Makanan – Sampel lebihan', 'Ayam masak lemak cili api (29/11)', 2, 'Makmal Keselamatan & Kualiti Makanan', 'Menunggu'],
     ['Swab tangan pengendali makanan', 'Pengendali makanan dapur', 8, 'MKAK Johor Bahru', 'Menunggu'],
     ['Air', 'Air paip dapur', 2, 'Makmal Kesihatan Awam', 'Menunggu']].forEach(s =>
      DB.put('sample', ob.id, { type: s[0], desc: s[1], qty: s[2], date: '2026-12-01', lab: s[3], result: s[4], note: '' }));
    [['2026-11-30', '22:00', 'CDC', 'Notifikasi diterima; pasukan Rapid Assessment Team (RAT) diaktifkan'],
     ['2026-12-01', '08:00', 'CDC', 'Pengesanan kes aktif (ACD) dan edaran borang soal selidik kepada semua pelajar & staf'],
     ['2026-12-01', '09:30', 'Keselamatan & Kualiti Makanan', 'Pemeriksaan premis dapur, persampelan makanan dan swab pengendali'],
     ['2026-12-01', '10:00', 'Vektor', 'Pemeriksaan & kawalan vektor (lalat, lipas, tikus) di kawasan dapur'],
     ['2026-12-01', '11:00', 'Perubatan', 'Rawatan kes di bilik sakit sekolah; rujukan kes teruk ke hospital'],
     ['2026-12-01', '12:00', 'CDC', 'Pendidikan kesihatan kepada pelajar, warden dan pengendali makanan']].forEach(a =>
      DB.put('action', ob.id, { date: a[0], time: a[1], unit: a[2], text: a[3] }));
    return ob;
  }
  return { KINDS, blank, smss, training, mid, iid };
})();
