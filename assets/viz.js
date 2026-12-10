/* Reusable visual building blocks for the whiteboard corrections.
   Smooth transitions:
   - VZ.set(svg, html)  cross-fades the old drawing out and the new one in
   - VZ.add(svg, html)  appends a piece that pops in
   - VZ.layer(svg, id)  returns a <g> you can redraw on every animation frame without fading */
const VZ = (() => {
  const c = v => TB.css(v);
  const timers = new WeakMap();
  const stop = el => { (timers.get(el) || []).forEach(t => { clearTimeout(t); clearInterval(t); }); timers.set(el, []); };
  const later = (el, fn, ms) => { if (!timers.get(el)) timers.set(el, []); timers.get(el).push(setTimeout(fn, ms)); };
  const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Replace the drawing inside `el` (an <svg> or a <g>).
     Same shape as before -> attributes are updated in place, so positions, sizes and colours glide (CSS transitions).
     Different shape -> the old drawing fades out while the new one fades in. */
  const NS = 'http://www.w3.org/2000/svg';
  function sameShape(a, b){
    if (a.tagName !== b.tagName || a.children.length !== b.children.length) return false;
    for (let i = 0; i < a.children.length; i++) if (!sameShape(a.children[i], b.children[i])) return false;
    return true;
  }
  function morph(a, b){
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    if (!b.children.length) { if (a.textContent !== b.textContent) a.textContent = b.textContent; return; }
    for (let i = 0; i < b.children.length; i++) morph(a.children[i], b.children[i]);
  }
  /* Tween engine: matched shapes slide/grow from their old values to the new ones,
     numbers in text count up/down, new shapes pop in and removed shapes fade out. */
  const NUM = ['x','y','width','height','cx','cy','r','rx','x1','x2','y1','y2','opacity','fill-opacity','stroke-opacity','stroke-width','font-size'];
  const anims = new WeakMap();
  const ease = t => 1 - Math.pow(1 - t, 3);
  const leaves = g => [...g.querySelectorAll('*')].filter(n => n.tagName !== 'g' && n.tagName !== 'tspan');
  const nums = d => (d.match(/-?\d*\.?\d+(e-?\d+)?/gi) || []).map(Number);
  const numText = t => /^-?\d+(\.\d+)?$/.test(t.trim()) ? { v: +t, dec: (t.split('.')[1] || '').length } : null;
  function set(el, html){
    if (anims.get(el)) { cancelAnimationFrame(anims.get(el)); anims.delete(el); }
    el.querySelectorAll(':scope > .vz-old').forEach(n => n.remove());
    const tmp = document.createElementNS(NS, 'g'); tmp.innerHTML = html; tmp.setAttribute('class', 'vz-live');
    const oldNodes = [...el.children];
    if (!oldNodes.length || reduced()) { el.innerHTML = ''; el.appendChild(tmp); return; }
    // match old and new shapes by kind + order (the 3rd rect before = the 3rd rect after)
    const pool = {}; oldNodes.forEach(n => leaves(n).forEach(o => (pool[o.tagName] = pool[o.tagName] || []).push(o)));
    const used = {}, jobs = [];
    leaves(tmp).forEach(nw => {
      const k = nw.tagName, i = used[k] = (used[k] || 0) + 1, od = (pool[k] || [])[i-1];
      if (!od) { nw.classList.add('vz-pop'); return; }
      const j = { nw, a: {}, b: {} };
      NUM.forEach(at => { const A = od.getAttribute(at), B = nw.getAttribute(at);
        const va = A === null ? (at.includes('opacity') ? 1 : null) : parseFloat(A), vb = B === null ? (at.includes('opacity') ? 1 : null) : parseFloat(B);
        if (va !== null && vb !== null && !isNaN(va) && !isNaN(vb) && va !== vb) { j.a[at] = va; j.b[at] = vb; } });
      if (k === 'path') { const da = od.getAttribute('d') || '', db = nw.getAttribute('d') || '', na = nums(da), nb = nums(db);
        if (na.length === nb.length && na.length && da !== db) { j.da = na; j.dbn = nb; j.dtpl = db.split(/-?\d*\.?\d+(?:e-?\d+)?/i); } }
      if (k === 'text') { const ta = numText(od.textContent), tb = numText(nw.textContent); if (ta && tb && ta.v !== tb.v) { j.ta = ta.v; j.tb = tb; } }
      if (Object.keys(j.a).length || j.da || j.tb) jobs.push(j);
      pool[k][i-1] = null;
    });
    const gone = Object.values(pool).flat().filter(Boolean);
    el.innerHTML = '';
    if (gone.length) { const old = document.createElementNS(NS, 'g'); old.setAttribute('class', 'vz-old'); gone.forEach(n => old.appendChild(n)); el.appendChild(old); setTimeout(() => old.remove(), 320); }
    el.appendChild(tmp);
    if (!jobs.length) return;
    const T = 480, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / T), e = ease(t);
      jobs.forEach(j => {
        for (const at in j.a) j.nw.setAttribute(at, t === 1 ? j.b[at] : j.a[at] + (j.b[at] - j.a[at]) * e);
        if (j.da) j.nw.setAttribute('d', t === 1 ? j.dtpl.reduce((s, p, i) => s + p + (i < j.dbn.length ? j.dbn[i] : ''), '') : j.dtpl.reduce((s, p, i) => s + p + (i < j.dbn.length ? +(j.da[i] + (j.dbn[i] - j.da[i]) * e).toFixed(2) : ''), ''));
        if (j.tb) j.nw.textContent = (j.ta + (j.tb.v - j.ta) * e).toFixed(j.tb.dec);
      });
      if (t < 1) anims.set(el, requestAnimationFrame(step)); else anims.delete(el);
    };
    step(t0);
  }
  const add = (svg, html) => svg.insertAdjacentHTML('beforeend', `<g class="vz-pop">${html}</g>`);
  function layer(svg, id){
    let g = svg.querySelector(`g[data-layer="${id}"]`);
    if (!g) { svg.insertAdjacentHTML('beforeend', `<g data-layer="${id}"></g>`); g = svg.querySelector(`g[data-layer="${id}"]`); }
    return g;
  }

  /* Recursion call tree. kids(k) -> child args, label(k) -> text. */
  function callTree(svg, root, kids, label, o = {}){
    stop(svg);
    const build = k => ({k, c: kids(k).map(build)});
    const t = build(root);
    const leaves = n => n.c.length ? n.c.reduce((a,x)=>a+leaves(x),0) : 1;
    const depth = n => 1 + Math.max(0, ...n.c.map(depth));
    const W = 860, rowH = 56, H = depth(t)*rowH + 10, slot = W / leaves(t);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const ink = c('--ink'), green = c('--green'), red = c('--red'), node = c('--node');
    const items = []; let x0 = 0, order = 0, count = 0; const dup = {};
    (function place(n, d){
      const my = order++; count++; dup[n.k] = (dup[n.k]||0) + 1; let x;
      if (!n.c.length) { x = slot*(x0+.5); x0++; }
      else {
        const xs = n.c.map(ch => place(ch, d+1)); x = (xs[0] + xs[xs.length-1]) / 2;
        xs.forEach(cx => items.push({o:my, s:`<line x1="${x}" y1="${d*rowH+42}" x2="${cx}" y2="${(d+1)*rowH+14}" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`}));
      }
      const y = d*rowH + 28, base = !n.c.length, rep = o.repeat && o.repeat(n.k);
      const col = base ? green : (rep ? red : ink), w = Math.min(96, slot - 6);
      items.push({o:my, s:`<rect x="${x-w/2}" y="${y-15}" width="${w}" height="30" rx="14" fill="${node}" stroke="${col}" stroke-width="2.5"/><text x="${x}" y="${y+6}" text-anchor="middle" fill="${col}" font-size="${w<76?12:15}">${esc(label(n.k))}</text>`});
      return x;
    })(t, 0);
    items.sort((a,b) => a.o - b.o);
    if (!o.anim) { set(svg, items.map(i => i.s).join('')); return { count, dup }; }
    set(svg, '');
    const last = items.at(-1).o, dt = Math.max(30, 360/Math.sqrt(count));
    for (let s = 0; s <= last; s++) later(svg, () => add(svg, items.filter(i => i.o === s).map(i => i.s).join('')), 120 + s*dt);
    return { count, dup };
  }

  /* Horizontal bars for a sequence of values with a threshold line. */
  function halvingBars(svg, vals, limit, o = {}){
    stop(svg);
    const W = 860, rowH = 38, H = vals.length*rowH + 20, left = 190, max = Math.max(...vals, limit, 1), sx = v => left + v/max*(W-left-90);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const ink = c('--ink'), red = c('--red'), green = c('--green'), mut = c('--muted');
    const head = `<line x1="${sx(limit)}" y1="0" x2="${sx(limit)}" y2="${H}" stroke="${red}" stroke-width="2" stroke-dasharray="6 6"/><text x="${sx(limit)+6}" y="${H-4}" fill="${red}" font-size="14">${o.limitLabel || 'S = ' + limit}</text>`;
    const rows = vals.map((v, i) => {
      const last = i === vals.length - 1, col = last ? green : (v % 2 ? red : ink), y = i*rowH + 8, w = Math.max(3, sx(v)-left);
      return `<text x="${left-10}" y="${y+20}" text-anchor="end" fill="${mut}" font-size="14">${esc(o.label ? o.label(v,i) : '')}</text>` +
        `<rect x="${left}" y="${y}" width="${w}" height="26" rx="6" fill="${col}"><animate attributeName="width" from="0" to="${w}" dur=".45s" fill="freeze" calcMode="spline" keySplines=".2 .8 .2 1"/></rect>` +
        `<text x="${sx(v)+8}" y="${y+20}" fill="${ink}" font-size="16">${v}${last ? ' ✔' : ''}</text>`;
    });
    if (!o.anim) { set(svg, head + rows.join('')); return; }
    set(svg, head);
    rows.forEach((r, i) => later(svg, () => add(svg, r), 150 + i*380));
  }

  /* Function plot frame. Returns helpers to map coords and draw. */
  function plot(svg, xr, yr, o = {}){
    stop(svg);
    const W = o.W || 860, H = o.H || 380, pad = 36;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const X = x => pad + (x - xr[0])/(xr[1]-xr[0])*(W-2*pad), Y = y => H - pad - (y - yr[0])/(yr[1]-yr[0])*(H-2*pad);
    const ink = c('--ink'), mut = c('--muted'), grid = c('--grid');
    let s = '';
    for (let gx = Math.ceil(xr[0]); gx <= xr[1]; gx++) s += `<line x1="${X(gx)}" y1="${Y(yr[0])}" x2="${X(gx)}" y2="${Y(yr[1])}" stroke="${grid}"/>` + (gx ? `<text x="${X(gx)}" y="${Y(0)+18}" text-anchor="middle" fill="${mut}" font-size="13">${gx}</text>` : '');
    for (let gy = Math.ceil(yr[0]); gy <= yr[1]; gy++) s += `<line x1="${X(xr[0])}" y1="${Y(gy)}" x2="${X(xr[1])}" y2="${Y(gy)}" stroke="${grid}"/>` + (gy ? `<text x="${X(0)-8}" y="${Y(gy)+5}" text-anchor="end" fill="${mut}" font-size="13">${gy}</text>` : '');
    s += `<line x1="${X(xr[0])}" y1="${Y(0)}" x2="${X(xr[1])}" y2="${Y(0)}" stroke="${ink}" stroke-width="1.5"/><line x1="${X(0)}" y1="${Y(yr[0])}" x2="${X(0)}" y2="${Y(yr[1])}" stroke="${ink}" stroke-width="1.5"/>`;
    const curve = (f, a = xr[0], b = xr[1], col = ink, extra = '') => {
      let d = ''; const N = 240;
      for (let i = 0; i <= N; i++) { const x = a + (b-a)*i/N, y = f(x); if (y < yr[0]-5 || y > yr[1]+5) continue; d += (d ? 'L' : 'M') + X(x).toFixed(1) + ',' + Y(y).toFixed(1); }
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" ${extra}/>`;
    };
    return { X, Y, s, curve, W, H, later: (fn, ms) => later(svg, fn, ms) };
  }

  /* Square board. cells(i,j) -> {text, fill, color, delay}. 1-based or 0-based via o.base. */
  function board(svg, n, cell, o = {}){
    stop(svg);
    const base = o.base ?? 1, size = o.size || 44, pad = 26, W = pad + n*size + 4, H = pad + n*size + 4;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.maxWidth = (o.maxW || W*1.25) + 'px';
    const ink = c('--ink'), mut = c('--muted'); let s = '';
    for (let k = 0; k < n; k++) {
      s += `<text x="${pad + k*size + size/2}" y="18" text-anchor="middle" fill="${mut}" font-size="14">${k+base}</text>`;
      s += `<text x="12" y="${pad + k*size + size/2 + 5}" text-anchor="middle" fill="${mut}" font-size="14">${k+base}</text>`;
    }
    const cellsSvg = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = cell(i+base, j+base) || {}, x = pad + j*size, y = pad + i*size;
      const rect = f => `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${f}" stroke="${ink}" stroke-opacity=".35"/>`;
      const txt = v.text != null ? `<text class="${v.delay ? 'vz-pop' : ''}" x="${x+size/2}" y="${y+size/2+7}" text-anchor="middle" fill="${v.color || ink}" font-size="${v.fs || 20}" font-weight="${v.bold ? 700 : 400}">${esc(v.text)}</text>` : '';
      const g = inner => `<g data-i="${i+base}" data-j="${j+base}" style="cursor:${o.click ? 'pointer' : 'default'}">${inner}</g>`;
      cellsSvg.push({ i, j, d: v.delay || 0, e: g(rect('transparent')), s: g(rect(v.fill || 'transparent') + txt) });
    }
    const full = o.anim ? cellsSvg.map(x => x.d ? x.e : x.s).join('') : cellsSvg.map(x => x.s).join('');
    if (o.keep && svg.children.length) svg.innerHTML = `<g>${s + full}</g>`; else set(svg, s + full);
    if (o.anim) [...new Set(cellsSvg.filter(x => x.d).map(x => x.d))].sort((a,b)=>a-b).forEach(d =>
      later(svg, () => cellsSvg.filter(x => x.d === d).forEach(x => {
        const el = svg.querySelector(`g[data-i="${x.i+base}"][data-j="${x.j+base}"]`); if (el) el.outerHTML = x.s;
      }), d));
    if (o.click) svg.onclick = e => { const g = e.target.closest('g[data-i]'); if (g) o.click(+g.dataset.i, +g.dataset.j); };
  }

  return { callTree, halvingBars, plot, board, set, add, layer, esc, later, stop };
})();
