/* Dependency-free canvas charts for the IoT activation demos.
   Lightweight on purpose: no build step, works offline by double-click. */
(function (global) {
  const COL = {
    text: '#e6ecf7', muted: '#97a3bd', grid: 'rgba(150,163,189,.14)',
    accent: '#4da3ff', accent2: '#36d6b3', warn: '#ffcb5b', bad: '#ff6b6b', ok: '#3ad29f'
  };

  function setup(canvas, h) {
    const dpr = global.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    const cssH = h || 260;
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    return { ctx, W: cssW, H: cssH };
  }

  function niceBounds(min, max) {
    if (min === max) { max = min + 1; }
    const range = max - min;
    const pad = range * 0.12;
    return { lo: min - pad, hi: max + pad };
  }

  // opts: labels[], series[{data[], color, fill, dash, forecastFrom}], yMin,yMax,
  //       bands[{from,to,color}], anomalies[{i, color}], yFmt, hLines[{y,color,label}]
  function lineChart(canvas, opts) {
    const { ctx, W, H } = setup(canvas, opts.height);
    const padL = 46, padR = 14, padT = 14, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const all = [];
    opts.series.forEach(s => s.data.forEach(v => { if (v != null) all.push(v); }));
    if (opts.hLines) opts.hLines.forEach(l => all.push(l.y));
    let lo = opts.yMin != null ? opts.yMin : Math.min(...all);
    let hi = opts.yMax != null ? opts.yMax : Math.max(...all);
    if (opts.yMin == null || opts.yMax == null) { const b = niceBounds(lo, hi); lo = opts.yMin != null ? opts.yMin : b.lo; hi = opts.yMax != null ? opts.yMax : b.hi; }
    const n = opts.labels.length;
    const x = i => padL + (n <= 1 ? plotW / 2 : (plotW * i) / (n - 1));
    const y = v => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
    const yFmt = opts.yFmt || (v => Math.round(v));

    // bands
    if (opts.bands) opts.bands.forEach(band => {
      ctx.fillStyle = band.color; ctx.fillRect(padL, y(band.to), plotW, y(band.from) - y(band.to));
    });
    // grid + y labels
    ctx.strokeStyle = COL.grid; ctx.fillStyle = COL.muted; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const val = lo + ((hi - lo) * t) / ticks; const yy = y(val);
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(W - padR, yy); ctx.stroke();
      ctx.fillText(yFmt(val), padL - 6, yy);
    }
    // x labels (sparse)
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const step = Math.max(1, Math.ceil(n / 8));
    for (let i = 0; i < n; i += step) ctx.fillText(opts.labels[i], x(i), H - padB + 6);

    // horizontal reference lines
    if (opts.hLines) opts.hLines.forEach(l => {
      ctx.save(); ctx.strokeStyle = l.color; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(padL, y(l.y)); ctx.lineTo(W - padR, y(l.y)); ctx.stroke();
      if (l.label) { ctx.setLineDash([]); ctx.fillStyle = l.color; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.font = '10px sans-serif'; ctx.fillText(l.label, padL + 4, y(l.y) - 2); }
      ctx.restore();
    });

    // series
    opts.series.forEach(s => {
      const data = s.data;
      // fill
      if (s.fill) {
        ctx.beginPath();
        let started = false;
        data.forEach((v, i) => { if (v == null) return; if (!started) { ctx.moveTo(x(i), y(v)); started = true; } else ctx.lineTo(x(i), y(v)); });
        ctx.lineTo(x(data.length - 1), y(lo)); ctx.lineTo(x(0), y(lo)); ctx.closePath();
        const g = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        g.addColorStop(0, s.fill); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fill();
      }
      // line (solid up to forecastFrom, dashed after)
      ctx.lineWidth = s.width || 2; ctx.strokeStyle = s.color; ctx.lineJoin = 'round';
      const ff = s.forecastFrom != null ? s.forecastFrom : data.length;
      ctx.setLineDash([]); ctx.beginPath();
      let started = false;
      for (let i = 0; i <= Math.min(ff, data.length - 1); i++) { const v = data[i]; if (v == null) continue; if (!started) { ctx.moveTo(x(i), y(v)); started = true; } else ctx.lineTo(x(i), y(v)); }
      ctx.stroke();
      if (ff < data.length - 1) {
        ctx.setLineDash(s.dash || [6, 5]); ctx.beginPath();
        for (let i = ff; i < data.length; i++) { const v = data[i]; if (v == null) continue; if (i === ff) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v)); }
        ctx.stroke(); ctx.setLineDash([]);
      }
    });

    // anomaly markers
    if (opts.anomalies) opts.anomalies.forEach(a => {
      const s = opts.series[a.series || 0]; const v = s.data[a.i]; if (v == null) return;
      ctx.beginPath(); ctx.fillStyle = a.color || COL.bad; ctx.arc(x(a.i), y(v), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
  }

  // opts: labels[], values[], colors[] (optional per-bar), yMax, yFmt, horizontal(bool)
  function barChart(canvas, opts) {
    const { ctx, W, H } = setup(canvas, opts.height);
    const padL = 46, padR = 14, padT = 12, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const max = opts.yMax != null ? opts.yMax : Math.max(...opts.values) * 1.15 || 1;
    const n = opts.values.length;
    const yFmt = opts.yFmt || (v => Math.round(v));
    ctx.strokeStyle = COL.grid; ctx.fillStyle = COL.muted; ctx.font = '11px sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let t = 0; t <= 4; t++) { const val = (max * t) / 4; const yy = padT + plotH - (val / max) * plotH; ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(W - padR, yy); ctx.stroke(); ctx.fillText(yFmt(val), padL - 6, yy); }
    const bw = (plotW / n) * 0.6; const gap = (plotW / n);
    opts.values.forEach((v, i) => {
      const bx = padL + gap * i + (gap - bw) / 2; const bh = (v / max) * plotH; const by = padT + plotH - bh;
      const c = (opts.colors && opts.colors[i]) || COL.accent;
      ctx.fillStyle = c; roundRect(ctx, bx, by, bw, bh, 4); ctx.fill();
      ctx.fillStyle = COL.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = '11px sans-serif';
      ctx.fillText(opts.labels[i], bx + bw / 2, H - padB + 6);
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); if (h <= 0) { return; }
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---- small stats helpers used by the demos ----
  function mean(a) { return a.reduce((s, v) => s + v, 0) / a.length; }
  function std(a) { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); }
  // simple linear regression -> {slope, intercept, predict(x)}
  function linreg(ys) {
    const n = ys.length; const xs = ys.map((_, i) => i);
    const mx = mean(xs), my = mean(ys);
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
    const slope = den === 0 ? 0 : num / den; const intercept = my - slope * mx;
    return { slope, intercept, predict: x => intercept + slope * x };
  }
  // seeded RNG for reproducible demo data
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  global.MChart = { lineChart, barChart, COL, mean, std, linreg, rng };
})(window);
