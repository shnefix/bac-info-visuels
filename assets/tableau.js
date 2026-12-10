/* Shared behaviour: OLED dark mode, font picker, PDF download, solutions, method switcher, tabs, +/- pickers */
const TB = (() => {
  const store = { get(k){ try{return localStorage.getItem(k);}catch{return null;} }, set(k,v){ try{localStorage.setItem(k,v);}catch{} } };
  const redraws = [];
  const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
  const $ = id => document.getElementById(id);
  const ic = d => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    moon: ic('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sun:  ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    pdf:  ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>'),
    page: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    check: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/>'),
    all:  ic('<path d="M8 7V5a2 2 0 0 1 2-2h6l4 4v10a2 2 0 0 1-2 2h-2"/><path d="M14 9H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8z"/><path d="M7.5 16l1.5-3 1.5 3M12 13v3"/>'),
  };
  ICON.copy = ic('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>');
  ICON.ok = ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
  function codeButtons(){
    document.querySelectorAll('pre.py').forEach(pre => {
      if (pre.parentElement.classList.contains('codebox')) return;
      const box = document.createElement('div'); box.className = 'codebox';
      pre.replaceWith(box); box.appendChild(pre);
      const b = document.createElement('button'); b.className = 'copybtn'; b.type = 'button';
      b.title = 'Copier le code'; b.innerHTML = ICON.copy + '<span>copier</span>';
      b.onclick = async () => {
        const txt = pre.textContent.replace(/←.*$/gm, '').replace(/[ 	]+$/gm, '');   // drop arrow notes
        try { await navigator.clipboard.writeText(pre.classList.contains('py') ? pre.textContent : txt); b.innerHTML = ICON.ok + '<span>copié</span>'; b.classList.add('done'); }
        catch { b.innerHTML = '<span>impossible</span>'; }
        setTimeout(() => { b.innerHTML = ICON.copy + '<span>copier</span>'; b.classList.remove('done'); }, 1600);
      };
      box.appendChild(b);
    });
  }
  const modeLabel = dark => dark ? ICON.sun + '<span>mode jour</span>' : ICON.moon + '<span>mode nuit</span>';

  /* Fonts: handwriting-style first, then plain ones. Only fonts installed on the device can show. */
  const FONTS = [
    ['Ink Free',       '"Ink Free", "Segoe Print", cursive'],
    ['Segoe Print',    '"Segoe Print", "Ink Free", cursive'],
    ['Segoe Script',   '"Segoe Script", "Segoe Print", cursive'],
    ['Comic Sans',     '"Comic Sans MS", "Comic Sans", cursive'],
    ['Gabriola',       'Gabriola, "Segoe Print", cursive'],
    ['Segoe UI',       '"Segoe UI", system-ui, sans-serif'],
    ['Georgia',        'Georgia, "Times New Roman", serif'],
    ['Cascadia Code',  '"Cascadia Code", Consolas, monospace'],
  ];
  const SIZE = { 'Gabriola': '23px', 'Segoe Script': '18px', 'Cascadia Code': '17px' };

  function setMode(dark){
    document.body.classList.toggle('dark', dark);
    const btn = $('mode'); if (btn) btn.innerHTML = modeLabel(dark);
    store.set('mode', dark ? 'dark' : 'light');
    redraws.forEach(f => f(false));
  }

  function setFont(name){
    const f = FONTS.find(x => x[0] === name) || FONTS[0];
    document.documentElement.style.setProperty('--hand', f[1]);
    document.body.style.fontSize = SIZE[f[0]] || '';
    store.set('font', f[0]);
    const sel = $('font'); if (sel) sel.value = f[0];
    redraws.forEach(fn => fn(false));
  }

  function buildToolbar(){
    const mode = $('mode'); if (!mode) return;
    const bar = document.createElement('div'); bar.className = 'toolbar';
    const isExercise = !!document.querySelector('.enonce');
    bar.innerHTML =
      (isExercise ? `<div class="pdf"><button class="mode" id="pdfbtn">${ICON.pdf}<span>PDF</span><svg class="ico chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button><div class="pdfmenu" id="pdfmenu">
          <button data-print="enonce">${ICON.page}<span><b>Énoncé seul</b><small>fiche d'exercice, avec nom / classe / date</small></span></button>
          <button data-print="full">${ICON.check}<span><b>Énoncé + correction</b><small>toutes les méthodes, sans les schémas</small></span></button>
          <button data-print="all">${ICON.all}<span><b>Tout</b><small>correction en algorithme et en Python + schémas</small></span></button></div></div>` : '');
    mode.replaceWith(bar); bar.appendChild(mode);
    if (isExercise) {
      $('pdfbtn').onclick = e => { e.stopPropagation(); $('pdfmenu').classList.toggle('open'); };
      document.addEventListener('click', () => $('pdfmenu').classList.remove('open'));
      bar.querySelectorAll('[data-print]').forEach(b => b.onclick = () => printPdf(b.dataset.print));
    }
  }

  /* The browser's print dialog, with "Save as PDF" as the destination, produces the file. */
  function printPdf(kind){
    $('pdfmenu').classList.remove('open');
    const title = document.title, wasDark = document.body.classList.contains('dark');
    document.body.classList.add('print-' + kind);
    let head = document.getElementById('printhead');
    if (!head) { head = document.createElement('div'); head.id = 'printhead'; document.querySelector('main').prepend(head); }
    const sub = document.querySelector('.sub')?.textContent || '';
    head.innerHTML = `<div class="ph-top"><span>Algo &amp; Prog · Bac</span><span>${{enonce:'Énoncé', full:'Énoncé et correction', all:'Énoncé, correction et Python'}[kind]}</span></div>` +
      (kind === 'enonce' ? `<div class="ph-fields"><span>Nom : ..............................</span><span>Classe : ..........</span><span>Date : ....../....../........</span></div>` : '');
    document.documentElement.style.setProperty('--ptitle', JSON.stringify((document.querySelector('h1')?.textContent || '').trim()));
    if (wasDark) { document.body.classList.remove('dark'); redraws.forEach(f => f(false)); }
    document.title = (document.querySelector('h1')?.textContent || title).replace(/[\\/:*?"<>|·—]+/g, ' ').replace(/\s+/g, ' ').trim() + ({enonce:' - enonce', full:' - correction', all:' - complet'}[kind]);
    const done = () => {
      document.body.classList.remove('print-' + kind); document.title = title; head.innerHTML = '';
      if (wasDark) { document.body.classList.add('dark'); redraws.forEach(f => f(false)); }
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  }

  /* Method switcher: <div class="methods"><div class="method" data-title="…" data-idea="…">…</div>…</div> */
  function buildMethods(){
    document.querySelectorAll('.methods').forEach((box, bi) => {
      const ms = [...box.querySelectorAll(':scope > .method')];
      const bar = document.createElement('div'); bar.className = 'mbar';
      bar.innerHTML = ms.map((m, i) => `<button class="${i ? '' : 'on'}" data-i="${i}"><span class="mnum">Méthode ${i+1}</span><span class="mname">${m.dataset.title}</span></button>`).join('');
      box.prepend(bar);
      ms.forEach((m, i) => {
        m.classList.toggle('on', i === 0); m.dataset.n = i + 1;
        if (m.dataset.idea) m.insertAdjacentHTML('afterbegin', `<p class="idea">💡 ${m.dataset.idea}</p>`);
      });
      bar.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        bar.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        ms.forEach((m, i) => m.classList.toggle('on', i === +b.dataset.i));
      };
    });
  }

  function init(){
    const btn = $('mode');
    if (btn) btn.onclick = () => setMode(!document.body.classList.contains('dark'));
    buildToolbar();
    buildMethods();
    codeButtons();
    // T.D.O tables belong to the algorithm: move each one into the "algorithme" pane next to it
    document.querySelectorAll('table.t').forEach(t => {
      const tabs = t.parentElement.querySelector(':scope > .tabs'); if (!tabs) return;
      const b = [...tabs.querySelectorAll('button')].find(x => /algo/i.test(x.textContent)); if (!b) return;
      const pane = document.getElementById(b.dataset.pane); if (pane) pane.appendChild(t);
    });
    document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
      const code = b.closest('section').querySelector('pre.py').textContent;
      try { await navigator.clipboard.writeText(code); b.textContent = '✔ copié'; } catch { b.textContent = 'copie impossible'; }
      setTimeout(() => b.textContent = 'copier', 1500);
    });
    document.querySelectorAll('[data-sol]').forEach(b => b.onclick = () => {
      const s = b.closest('section').querySelector('.sol'); s.classList.toggle('show');
      b.dataset.label = b.dataset.label || b.textContent;
      b.textContent = s.classList.contains('show') ? 'cacher' : b.dataset.label;
    });
    document.querySelectorAll('.tabs').forEach(t => t.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      t.querySelectorAll('button').forEach(x => {
        x.classList.toggle('on', x === b);
        $(x.dataset.pane).classList.toggle('on', x === b);
      });
    }));
    document.body.classList.toggle('dark', store.get('mode') === 'dark');
    if (btn) btn.innerHTML = modeLabel(document.body.classList.contains('dark'));
    redraws.forEach(fn => fn(true));
    // wide charts scroll sideways on phones instead of shrinking to unreadable text
    setTimeout(() => document.querySelectorAll('.viz svg').forEach(svg => {
      const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
      if (vb.length === 4 && vb[2] / vb[3] > 1.9 && !svg.parentElement.classList.contains('viz-scroll')) {
        svg.classList.add('wide');
        const w = document.createElement('div'); w.className = 'viz-scroll';
        svg.replaceWith(w); w.appendChild(svg);
        if (!w.previousElementSibling?.classList.contains('swipe-hint')) w.insertAdjacentHTML('beforebegin', '<div class="swipe-hint">↔ glisse pour voir tout le schéma</div>');
      }
    }), 0);
    const m = location.hash.match(/^#print-(enonce|full|all)$/);           // direct link to a print layout
    if (m) { const k = m[1]; window.print = () => {}; printPdf(k); document.body.classList.add('print-' + k); }
  }

  /* picker(id, {min,max,step,value,fmt}, onChange) — renders into <span data-picker="id"> */
  function picker(id, o, onChange){
    const host = document.querySelector(`[data-picker="${id}"]`);
    const fmt = o.fmt || (v => v);
    host.className = 'picker';
    host.innerHTML = `<button aria-label="moins">−</button><output id="${id}"></output><button aria-label="plus">+</button>`;
    const out = host.querySelector('output');
    let v = o.value;
    const set = (nv, anim) => {
      v = Math.max(o.min, Math.min(o.max, Math.round(nv*1e9)/1e9)); out.textContent = fmt(v); out.dataset.v = v;
      out.classList.remove('bump'); void out.offsetWidth; out.classList.add('bump');
      if (onChange) onChange(anim);
    };
    const [m, p] = host.querySelectorAll('button');
    m.onclick = () => set(v - (o.step||1), true);
    p.onclick = () => set(v + (o.step||1), true);
    out.textContent = fmt(v); out.dataset.v = v;
    return { get: () => v, set };
  }

  return { init, picker, css, $, onRedraw: f => redraws.push(f), store };
})();
document.addEventListener('DOMContentLoaded', TB.init);
