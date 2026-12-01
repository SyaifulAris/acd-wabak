/* ACD Wabak — carta SVG ringan (tanpa pustaka luar, berfungsi offline) */
'use strict';
const Charts = (() => {
  const C = { bar: '#0f766e', bar2: '#f59e0b', axis: '#64748b', grid: '#e2e8f0', text: '#334155', hi: '#dc2626' };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const niceMax = v => { if (v <= 5) return Math.max(1, v); const p = Math.pow(10, Math.floor(Math.log10(v))); const f = v / p; return (f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  const ticks = max => { const step = max <= 10 ? (max <= 5 ? 1 : 2) : max / 5; const out = []; for (let v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v)); return out; };

  /** Lengkung epidemik (histogram tanpa jarak antara bar) */
  function epi(bins, interval, opt = {}) {
    if (!bins || !bins.length) return '<p class="muted">Tiada data onset kes.</p>';
    const n = bins.length, bw = Math.max(10, Math.min(36, 640 / n));
    const L = 44, R = 14, T = 16, B = interval >= 24 ? 58 : 78;
    const W = L + R + bw * n, H = (opt.height || 240);
    const ph = H - T - B;
    const max = niceMax(Math.max(...bins.map(b => b.n)));
    const y = v => T + ph - (v / max) * ph;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif" font-size="11" role="img" aria-label="Lengkung epidemik">`;
    s += `<rect width="${W}" height="${H}" fill="#fff"/>`;
    ticks(max).forEach(v => { s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${C.grid}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" fill="${C.axis}">${v}</text>`; });
    const step = Math.ceil(n / Math.floor((W - L - R) / 22));
    bins.forEach((b, i) => {
      const x = L + i * bw;
      if (b.n) {
        for (let k = 0; k < b.n; k++) { // gaya "kotak" setiap kes jika kecil
          if (max <= 30) s += `<rect x="${x + .5}" y="${y(k + 1)}" width="${bw - 1}" height="${(ph / max) - .6}" fill="${C.bar}" stroke="#fff" stroke-width=".6"/>`;
        }
        if (max > 30) s += `<rect x="${x + .5}" y="${y(b.n)}" width="${bw - 1}" height="${T + ph - y(b.n)}" fill="${C.bar}"/>`;
      }
      if (i % step === 0) {
        const t = b.t, lab = interval >= 24 ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}` : `${pad(t.getDate())}/${pad(t.getMonth() + 1)} ${pad(t.getHours())}:00`;
        const tx = x + bw / 2, ty = T + ph + 10;
        s += `<text x="${tx}" y="${ty}" transform="rotate(-55 ${tx} ${ty})" text-anchor="end" fill="${C.text}" font-size="10">${lab}</text>`;
      }
    });
    if (opt.marker) { // masa hidangan disyaki
      const first = bins[0].t.getTime(), ms = interval * 3.6e6, mx = L + ((opt.marker.getTime() - first) / ms) * bw;
      if (mx >= L && mx <= W - R) s += `<line x1="${mx}" x2="${mx}" y1="${T}" y2="${T + ph}" stroke="${C.hi}" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${mx + 3}" y="${T + 10}" fill="${C.hi}" font-size="10">${esc(opt.markerLabel || 'Pendedahan')}</text>`;
    }
    s += `<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" stroke="${C.axis}"/>`;
    s += `<text transform="rotate(-90)" x="${-(T + ph / 2)}" y="12" text-anchor="middle" fill="${C.axis}">Bil. kes</text>`;
    s += `<text x="${L + (W - L - R) / 2}" y="${H - 4}" text-anchor="middle" fill="${C.axis}">Tarikh/masa onset (sela ${interval >= 24 ? interval / 24 + ' hari' : interval + ' jam'})</text>`;
    return s + '</svg>';
  }

  /** Carta bar mendatar (gejala, AR kumpulan) */
  function hbar(rows, opt = {}) {
    if (!rows || !rows.length) return '<p class="muted">Tiada data.</p>';
    const lw = opt.labelWidth || 150, W = opt.width || 520, rh = 24, T = 6, H = T + rows.length * rh + 8;
    const pw = W - lw - 70;
    const max = opt.max || Math.max(...rows.map(r => r.v)) || 1;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif" font-size="12" role="img">`;
    s += `<rect width="${W}" height="${H}" fill="#fff"/>`;
    rows.forEach((r, i) => {
      const yy = T + i * rh, w = Math.max(1, (r.v / max) * pw);
      s += `<text x="${lw - 8}" y="${yy + 16}" text-anchor="end" fill="${C.text}">${esc(String(r.label).slice(0, 26))}</text>`;
      s += `<rect x="${lw}" y="${yy + 4}" width="${w}" height="${rh - 8}" rx="3" fill="${r.color || C.bar}"/>`;
      s += `<text x="${lw + w + 6}" y="${yy + 16}" fill="${C.text}">${esc(r.text ?? r.v)}</text>`;
    });
    return s + '</svg>';
  }

  /** Tukar SVG kepada PNG dataURL (untuk Word) */
  function toPng(svg, scale = 2) {
    return new Promise(resolve => {
      try {
        const m = svg.match(/width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/);
        const w = m ? +m[1] : 600, h = m ? +m[2] : 300;
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = w * scale; cv.height = h * scale;
          const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
          cx.drawImage(img, 0, 0, cv.width, cv.height);
          resolve({ data: cv.toDataURL('image/png'), w, h });
        };
        img.onerror = () => resolve(null);
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
      } catch (e) { resolve(null); }
    });
  }
  return { epi, hbar, toPng, C };
})();
