// Renders the guide straight from the Markdown in docs/, so the page stays in sync with the repository.
const REPO = 'https://github.com/highestop/dota2-best-ward-spots-from-the-international-2026/blob/main/docs/';
const TABS = ['radiant', 'dire', 'extra', 'video'];
const data = {};
const state = { tab: 'radiant', section: 'All', q: '' };
let visible = [];
let lbIndex = 0;

const $ = (s) => document.querySelector(s);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const asset = (p) => p.replace(/^\.\.\//, '');
const href = (u) => (/^https?:/.test(u) ? u : REPO + u);

function inline(md) {
    return esc(md)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${href(u)}" target="_blank" rel="noopener">${t}</a>`);
}

// First prose paragraph after a heading (skips tables, lists, images).
function paragraphs(lines) {
    const out = [];
    for (const l of lines) {
        if (!l.trim() || /^[|#!\-\[]/.test(l.trim()) || /^Return to/.test(l)) continue;
        out.push(l.trim());
    }
    return out;
}

function parseSide(md) {
    const items = [], sections = [], intros = {};
    let section = null, buf = [], intro = '';
    const flush = () => {
        const p = paragraphs(buf);
        if (section) intros[section] = p.join(' '); else intro = p.join(' ');
        buf = [];
    };
    for (const line of md.split('\n')) {
        const h = line.match(/^## (.+)/);
        if (h) { flush(); section = h[1].trim(); sections.push(section); continue; }
        const r = line.match(/^\| \*\*(\S+) — (.+?)\*\* \| \[!\[[^\]]*\]\(([^)]+)\)\]\([^)]*\) \| (.*) \|\s*$/);
        if (r) { items.push({ id: r[1], name: r[2], src: asset(r[3]), note: r[4], section }); continue; }
        if (!line.startsWith('# ')) buf.push(line);
    }
    flush();
    return { items, sections, intros, intro };
}

function parseExtra(md) {
    const notes = {};
    for (const m of md.matchAll(/^- \*\*(X-\d+):\*\* (.+)$/gm)) notes[m[1]] = m[2];
    const seen = new Set(), items = [];
    for (const m of md.matchAll(/!\[(X-\d+)\]\(([^)]+)\)/g)) {
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        const n = +m[1].slice(2);
        const group = n <= 12 ? 'X-01–X-12' : n <= 24 ? 'X-13–X-24' : 'X-25–X-36';
        items.push({ id: m[1], name: notes[m[1]] ? 'Source note' : '', src: asset(m[2]), note: notes[m[1]] || '', section: group });
    }
    const intro = paragraphs(md.split('\n').slice(1, 4)).join(' ');
    return { items, sections: ['X-01–X-12', 'X-13–X-24', 'X-25–X-36'], intros: {}, intro };
}

function parseVideo(md) {
    const groups = [];
    let cur = null, callout = null, inCallout = false;
    for (const line of md.split('\n')) {
        const h2 = line.match(/^## (.+)/);
        if (h2) { cur = { title: h2[1], rows: [] }; groups.push(cur); inCallout = false; continue; }
        const h3 = line.match(/^### (.+)/);
        if (h3) { callout = { title: h3[1], text: '' }; inCallout = true; continue; }
        const r = line.match(/^\| \[(\d+:\d+)\]\(([^)]+)\) \| (.+?) \| (.+?) \|\s*$/);
        if (r && cur) { cur.rows.push({ t: r[1], url: r[2], place: r[3], why: r[4] }); continue; }
        if (inCallout && line.trim() && !line.startsWith('[') && !line.startsWith('Return')) callout.text += line.trim() + ' ';
    }
    const intro = paragraphs(md.split('\n').slice(1, 4)).join(' ');
    return { groups, callout, intro, count: groups.reduce((n, g) => n + g.rows.length, 0) };
}

async function load() {
    const get = (f) => fetch('docs/' + f).then((r) => { if (!r.ok) throw new Error(f + ': ' + r.status); return r.text(); });
    const [r, d, x, v] = await Promise.all(['radiant.md', 'dire.md', 'extra-wards.md', 'video-guide.md'].map(get));
    data.radiant = parseSide(r);
    data.dire = parseSide(d);
    data.extra = parseExtra(x);
    data.video = parseVideo(v);
    for (const t of ['radiant', 'dire', 'extra']) $('#n-' + t).textContent = data[t].items.length;
    $('#n-video').textContent = data.video.count;
}

function card(it, i) {
    const side = it.id[0];
    return `<article class="card" id="${it.id}">
        <button class="shot" data-i="${i}" aria-label="Open ${esc(it.id)} full size"><img loading="lazy" src="${it.src}" alt="${esc(it.id + (it.name ? ' — ' + it.name : ''))}"></button>
        <div class="meta"><a class="id ${side}" href="#${it.id}">${it.id}</a>
        ${it.name ? `<div class="name">${esc(it.name)}</div>` : ''}
        ${it.note ? `<div class="note">${inline(it.note)}</div>` : ''}</div></article>`;
}

function render() {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === state.tab));
    const view = $('#view');
    if (state.tab === 'video') {
        $('#toolbar').hidden = true;
        const v = data.video;
        $('#intro').innerHTML = inline(v.intro);
        view.innerHTML = v.groups.map((g) => `<h2>${esc(g.title)} <small>${g.rows.length}</small></h2>
            <table class="vt">${g.rows.map((r) => `<tr><td class="t"><a href="${r.url}" target="_blank" rel="noopener">▶ ${r.t}</a></td>
            <td class="p">${inline(r.place)}</td><td class="w">${inline(r.why)}</td></tr>`).join('')}</table>`).join('')
            + (v.callout ? `<div class="callout"><strong>${esc(v.callout.title)}</strong><br>${inline(v.callout.text.trim())}</div>` : '');
        visible = [];
        return;
    }
    $('#toolbar').hidden = false;
    const d = data[state.tab];
    $('#intro').innerHTML = inline(d.intro);
    $('#chips').innerHTML = ['All', ...d.sections].map((s) => `<button data-sec="${esc(s)}" aria-pressed="${s === state.section}">${esc(s)}</button>`).join('');
    const q = state.q.toLowerCase();
    visible = d.items.filter((it) => (state.section === 'All' || it.section === state.section)
        && (!q || (it.id + ' ' + it.name + ' ' + it.note).toLowerCase().includes(q)));
    if (!visible.length) { view.innerHTML = '<p class="status">No matching ward spots.</p>'; return; }
    const secs = d.sections.filter((s) => visible.some((it) => it.section === s));
    view.innerHTML = secs.map((s) => {
        const its = visible.filter((it) => it.section === s);
        return `<h2>${esc(s)} <small>${its.length}</small></h2>`
            + (d.intros[s] ? `<p class="intro">${inline(d.intros[s])}</p>` : '')
            + `<div class="grid">${its.map((it) => card(it, visible.indexOf(it))).join('')}</div>`;
    }).join('');
}

function setTab(tab) {
    if (state.tab !== tab) { state.tab = tab; state.section = 'All'; state.q = ''; $('#q').value = ''; }
    render();
}

function openLb(i) {
    lbIndex = (i + visible.length) % visible.length;
    const it = visible[lbIndex];
    $('#lb-img').src = it.src;
    $('#lb-img').alt = it.id;
    $('#lb-title').textContent = it.id + (it.name ? ' — ' + it.name : '');
    $('#lb-note').innerHTML = it.note ? inline(it.note) : '';
    $('#lb-pos').textContent = `${lbIndex + 1} / ${visible.length}`;
    if (!$('#lb').open) $('#lb').showModal();
}

function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (TABS.includes(h)) return setTab(h);
    const m = h.match(/^(R|D|X)-/);
    if (!m) return render();
    state.section = 'All'; state.q = ''; $('#q').value = '';
    state.tab = { R: 'radiant', D: 'dire', X: 'extra' }[m[1]];
    render();
    const el = document.getElementById(h);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2000); }
}

document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-sec],[data-i],[data-act]');
    if (!t) { if (e.target === $('#lb')) $('#lb').close(); return; }
    if (t.dataset.tab) history.replaceState(null, '', '#' + t.dataset.tab), setTab(t.dataset.tab);
    else if (t.dataset.sec) { state.section = t.dataset.sec; render(); }
    else if (t.dataset.i) openLb(+t.dataset.i);
    else if (t.dataset.act === 'close') $('#lb').close();
    else openLb(lbIndex + (t.dataset.act === 'next' ? 1 : -1));
});
document.addEventListener('keydown', (e) => {
    if (!$('#lb').open) return;
    if (e.key === 'ArrowRight') openLb(lbIndex + 1);
    if (e.key === 'ArrowLeft') openLb(lbIndex - 1);
});
$('#q').addEventListener('input', (e) => { state.q = e.target.value; render(); });
window.addEventListener('hashchange', fromHash);

load().then(fromHash).catch((err) => { $('#view').innerHTML = `<p class="status">Could not load the guide: ${esc(err.message)}</p>`; });
