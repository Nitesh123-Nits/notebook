/* ============================================================
   Folio — offline-first Markdown notes PWA
   Data: IndexedDB (on-device only). No network, no account.
   Model: Node { id, type: 'folder'|'note', parentId|null, name, content, starred,
                 color, createdAt, updatedAt, deletedAt|null }
   ============================================================ */
(() => {
  'use strict';

  /* ---------------- utilities ---------------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = () => { clearTimeout(t); fn(); }; d.cancel = () => clearTimeout(t); return d; };
  const now = () => Date.now();

  // Native Android shell (android/ folder) exposes window.FolioAndroid; null in the browser/PWA
  const NATIVE = window.FolioAndroid || null;
  async function copyText(text) {
    if (NATIVE) { NATIVE.copy(text); return; }
    await navigator.clipboard.writeText(text);
  }

  const FOLDER_COLORS = ['#e8b36b', '#7fb3e8', '#8fd19e', '#e88f8f', '#b49cf0', '#6fd0c8', '#f0a3cf', '#a8a29a'];

  function relTime(ts) {
    const d = now() - ts, m = 60e3, h = 60 * m, day = 24 * h;
    if (d < m) return 'just now';
    if (d < h) return Math.floor(d / m) + 'm ago';
    if (d < day && new Date(ts).getDate() === new Date().getDate()) return Math.floor(d / h) + 'h ago';
    const dt = new Date(ts), y = new Date();
    y.setDate(y.getDate() - 1);
    if (dt.toDateString() === y.toDateString()) return 'Yesterday';
    const opts = { month: 'short', day: 'numeric' };
    if (dt.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return dt.toLocaleDateString(undefined, opts);
  }
  const fullDate = (ts) => new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  function plain(md, max = 160) {
    return (md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}(#{1,6}|>|[-*+]\s+\[[ xX]\]|[-*+]|\d+[.)])\s*/gm, '')
      .replace(/[*_~|]+/g, '')
      .replace(/^-{3,}$/gm, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  }
  const wordCount = (s) => (s.trim().match(/\S+/g) || []).length;

  /* ---------------- icons (lucide-style) ---------------- */
  const P = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
    folderPlus: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 11v6M9 14h6"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    filePlus: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/>',
    template: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M9 21V9"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    more: '<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>',
    move: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M10 14h6M13.5 11.5 16 14l-2.5 2.5"/>',
    rename: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    outline: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    sort: '<path d="M3 6h18M6 12h12M10 18h4"/>',
    install: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 8v7M9 12l3 3 3-3"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
    bold: '<path d="M7 4h6.5a4 4 0 0 1 0 8H7zM7 12h7.5a4 4 0 0 1 0 8H7z"/>',
    italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    strike: '<path d="M16 4H9a3 3 0 0 0-2.8 4M14 12a4 4 0 0 1 0 8H6M4 12h16"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    codeBlock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 10-2 2 2 2M14 10l2 2-2 2"/>',
    ul: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    ol: '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    task: '<rect x="3" y="5" width="6" height="6" rx="1.5"/><path d="m3.5 17 2 2 3.5-4M13 8h8M13 17h8"/>',
    quote: '<path d="M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    wiki: '<path d="M8 4H5v16h3M16 4h3v16h-3"/><path d="M10 9h4M10 15h4"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
    hr: '<path d="M3 12h18"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  const starIcon = (on, cls = 'sm') => `<svg class="ic ${cls} ${on ? 'fill' : ''}" viewBox="0 0 24 24" aria-hidden="true">${P.star}</svg>`;

  /* ---------------- storage: IndexedDB ---------------- */
  const DB = (() => {
    let dbp;
    const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    function open() {
      if (!dbp) dbp = new Promise((res, rej) => {
        const r = indexedDB.open('folio', 1);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('nodes')) {
            const s = db.createObjectStore('nodes', { keyPath: 'id' });
            s.createIndex('parentId', 'parentId');
          }
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      return dbp;
    }
    async function store(mode) { return (await open()).transaction('nodes', mode).objectStore('nodes'); }
    return {
      all: async () => req((await store('readonly')).getAll()),
      put: async (node) => req((await store('readwrite')).put(node)),
      putMany: async (nodes) => {
        const db = await open();
        return new Promise((res, rej) => {
          const tx = db.transaction('nodes', 'readwrite');
          const s = tx.objectStore('nodes');
          nodes.forEach((n) => s.put(n));
          tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
      },
      delMany: async (ids) => {
        const db = await open();
        return new Promise((res, rej) => {
          const tx = db.transaction('nodes', 'readwrite');
          const s = tx.objectStore('nodes');
          ids.forEach((id) => s.delete(id));
          tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
      }
    };
  })();

  /* ---------------- state ---------------- */
  const nodes = new Map();
  const prefs = Object.assign({ theme: 'system', readFont: 'serif', sort: 'updated' }, JSON.parse(localStorage.getItem('folio.prefs') || '{}'));
  const savePrefs = () => localStorage.setItem('folio.prefs', JSON.stringify(prefs));
  const ui = { query: '', navigated: false, editor: null, installPrompt: null, lastFolder: null };

  async function save(node) {
    nodes.set(node.id, node);
    try { await DB.put(node); } catch (e) { toast('Could not save — storage error'); console.error(e); }
    requestPersistence();
  }

  let persistAsked = false;
  function requestPersistence() {
    if (persistAsked || !navigator.storage?.persist) return;
    persistAsked = true;
    navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
  }

  /* ---------------- tree helpers ---------------- */
  const get = (id) => nodes.get(id);
  function isAlive(n) {
    let cur = n, guard = 0;
    while (cur && guard++ < 200) {
      if (cur.deletedAt) return false;
      cur = cur.parentId ? get(cur.parentId) : null;
    }
    return true;
  }
  const alive = () => [...nodes.values()].filter(isAlive);
  const children = (parentId) => [...nodes.values()].filter((n) => (n.parentId || null) === (parentId || null) && !n.deletedAt);
  function ancestors(n) {
    const out = [];
    let cur = n && n.parentId ? get(n.parentId) : null, g = 0;
    while (cur && g++ < 200) { out.unshift(cur); cur = cur.parentId ? get(cur.parentId) : null; }
    return out;
  }
  function descendants(id) {
    const out = [];
    const walk = (pid) => { for (const n of nodes.values()) if (n.parentId === pid) { out.push(n); if (n.type === 'folder') walk(n.id); } };
    walk(id);
    return out;
  }
  function counts(folderId) {
    const kids = children(folderId);
    return { notes: kids.filter((k) => k.type === 'note').length, folders: kids.filter((k) => k.type === 'folder').length };
  }
  function sortNodes(list) {
    const by = prefs.sort;
    const cmp = by === 'name' ? (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
      : by === 'created' ? (a, b) => b.createdAt - a.createdAt
      : (a, b) => b.updatedAt - a.updatedAt;
    return list.sort(cmp);
  }
  const pathLabel = (n) => ancestors(n).map((a) => a.name).join(' / ') || 'Home';

  function makeNode(type, parentId, name, content = '') {
    const t = now();
    return { id: uid(), type, parentId: parentId || null, name, content, starred: false, color: type === 'folder' ? FOLDER_COLORS[Math.floor(Math.random() * FOLDER_COLORS.length)] : null, createdAt: t, updatedAt: t, deletedAt: null };
  }

  /* ---------------- markdown ---------------- */
  marked.setOptions({ gfm: true, breaks: false });

  function splitFences(src) {
    // returns [{code:boolean, text}] so we can transform only non-code parts
    const out = []; const re = /(^|\n)(```|~~~)[^\n]*\n[\s\S]*?(\n\2[^\n]*(?=\n|$)|$)/g;
    let last = 0, m;
    while ((m = re.exec(src))) {
      const start = m.index + m[1].length;
      if (start > last) out.push({ code: false, text: src.slice(last, start) });
      out.push({ code: true, text: src.slice(start, re.lastIndex) });
      last = re.lastIndex;
    }
    if (last < src.length) out.push({ code: false, text: src.slice(last) });
    return out;
  }

  function findNoteByTitle(title) {
    const t = title.trim().toLowerCase();
    return alive().find((n) => n.type === 'note' && n.name.trim().toLowerCase() === t);
  }

  function preprocess(src) {
    return splitFences(src).map((p) => p.code ? p.text : p.text.replace(/(`+)[\s\S]*?\1|\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g, (all, tick, target, alias) => {
      if (tick) return all;
      const label = (alias || target).trim();
      const hit = findNoteByTitle(target);
      return hit
        ? `<a class="wikilink" href="#/n/${hit.id}">${esc(label)}</a>`
        : `<a class="wikilink missing" href="#/create/${encodeURIComponent(target.trim())}" title="Create this note">${esc(label)}</a>`;
    })).join('');
  }

  function slug(s, used) {
    let base = s.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-') || 'section';
    let id = base, i = 1;
    while (used.has(id)) id = `${base}-${i++}`;
    used.add(id);
    return id;
  }

  function renderMarkdown(src, el) {
    if (!src.trim()) { el.innerHTML = '<p class="empty-doc">This note is empty. Switch to Write to start.</p>'; return; }
    const html = DOMPurify.sanitize(marked.parse(preprocess(src)), { ADD_ATTR: ['target'] });
    el.innerHTML = html;
    // headings ids
    const used = new Set();
    $$('h1,h2,h3,h4,h5,h6', el).forEach((h) => { h.id = 'h-' + slug(h.textContent, used); });
    // links
    $$('a[href]', el).forEach((a) => {
      const href = a.getAttribute('href');
      if (/^(https?:|mailto:)/i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    });
    // tables
    $$('table', el).forEach((t) => { const w = document.createElement('div'); w.className = 'table-wrap'; t.replaceWith(w); w.appendChild(t); });
    // code blocks
    $$('pre > code', el).forEach((code) => {
      const pre = code.parentElement;
      const langCls = [...code.classList].find((c) => c.startsWith('language-'));
      let lang = langCls ? langCls.slice(9) : '';
      try {
        if (lang && hljs.getLanguage(lang)) hljs.highlightElement(code);
        else if (!lang && code.textContent.length < 20000) { const r = hljs.highlightAuto(code.textContent); code.innerHTML = r.value; lang = r.language || ''; }
      } catch (e) { /* ignore */ }
      const box = document.createElement('div');
      box.className = 'codeblock';
      box.innerHTML = `<div class="cb-head"><span>${esc(lang || 'text')}</span><button class="cb-copy" type="button">${icon('copy', 'sm')}Copy</button></div>`;
      pre.replaceWith(box);
      box.appendChild(pre);
    });
    // task lists
    let idx = 0;
    $$('li', el).forEach((li) => {
      const cb = li.firstElementChild && li.firstElementChild.matches('input[type=checkbox]') ? li.firstElementChild
        : (li.firstElementChild?.tagName === 'P' && li.firstElementChild.firstElementChild?.matches('input[type=checkbox]') ? li.firstElementChild.firstElementChild : null);
      if (!cb) return;
      cb.removeAttribute('disabled');
      cb.dataset.task = idx++;
      li.classList.add('task');
      if (cb.checked) li.classList.add('done');
      // wrap the rest of the text for styling
      const host = cb.parentElement;
      const span = document.createElement('span');
      span.className = 'task-text';
      while (cb.nextSibling) span.appendChild(cb.nextSibling);
      host.appendChild(span);
      if (host !== li) { li.insertBefore(cb, host); }
    });
  }

  function toggleTask(src, index) {
    const lines = src.split('\n');
    let fence = null, n = -1;
    for (let i = 0; i < lines.length; i++) {
      const f = lines[i].match(/^\s*(```|~~~)/);
      if (f) { if (!fence) fence = f[1]; else if (f[1] === fence) fence = null; continue; }
      if (fence) continue;
      const m = lines[i].match(/^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/);
      if (m && ++n === index) {
        lines[i] = m[1] + (m[2] === ' ' ? '[x]' : '[ ]') + lines[i].slice(m[0].length);
        break;
      }
    }
    return lines.join('\n');
  }

  /* ---------------- templates ---------------- */
  const TEMPLATES = [
    { name: 'Blank note', sub: 'Start from an empty page', title: 'Untitled', body: '' },
    { name: 'Meeting notes', sub: 'Agenda, decisions, action items', title: 'Meeting — ', body: `**Date:** ${new Date().toLocaleDateString()}\n**Attendees:** \n\n## Agenda\n- \n\n## Notes\n\n## Decisions\n- \n\n## Action items\n- [ ] \n` },
    { name: 'Design doc (HLD)', sub: 'Requirements, APIs, architecture, trade-offs', title: 'Design — ', body: `## Context\n\n## Requirements\n### Functional\n- \n\n### Non-functional\n- Availability: \n- Latency (p99): \n- Scale: \n\n## API\n\`\`\`http\nPOST /v1/resource\n\`\`\`\n\n## Data model\n| Entity | Fields | Store |\n|---|---|---|\n|  |  |  |\n\n## Architecture\n\n## Failure modes\n- \n\n## Trade-offs & alternatives\n\n## Open questions\n- [ ] \n` },
    { name: 'Incident / bug', sub: 'Impact, timeline, root cause, fix', title: 'Incident — ', body: `## Summary\n\n## Impact\n\n## Timeline\n| Time | Event |\n|---|---|\n|  |  |\n\n## Root cause\n\n## Fix\n\n## Follow-ups\n- [ ] \n` },
    { name: 'Code snippet', sub: 'Snippet with context', title: 'Snippet — ', body: `**What it does:** \n\n\`\`\`java\n\n\`\`\`\n\n**Notes:**\n- \n` },
    { name: 'Checklist', sub: 'Simple to-do list', title: 'Checklist', body: `- [ ] \n` }
  ];

  const WELCOME = `Folio is your private notebook. Every note is a **Markdown** file, saved only on this device — no account, no cloud.

## The basics
- Tap **＋** to create a note or a folder
- Folders can hold notes *and* other folders
- Tap the **⋯** menu (or long-press) on anything to star, rename, move, recolor or delete it
- Switch between **Write** and **Read** at the top of a note

## Things to try
- [x] Open this note
- [ ] Tap this checkbox in Read mode — it updates the Markdown
- [ ] Star a note so it shows up under *Starred*
- [ ] Link notes with double brackets, like [[Ideas]]

## Code looks good too
${'```'}java
@GetMapping("/notes/{id}")
public ResponseEntity<NoteDto> get(@PathVariable UUID id) {
    return ResponseEntity.ok(noteService.findById(id));
}
${'```'}

| Mode  | What it's for          |
|-------|------------------------|
| Write | Raw Markdown editing   |
| Read  | Clean rendered reading |

> **Back up now and then.** Settings → *Export backup* saves everything to one file you can import later or on another phone.
`;

  /* ---------------- overlays ---------------- */
  const overlayRoot = () => $('#overlay-root');
  function closeOverlay() { overlayRoot().innerHTML = ''; }
  let overlayCloseHook = null;

  function sheet({ title, subtitle, items = [], html = '', onMount }) {
    return new Promise((resolve) => {
      const id = uid();
      const body = items.map((it, i) => {
        if (it === '-') return '<div class="sheet-sep"></div>';
        return `<button class="sheet-item ${it.danger ? 'danger' : ''} ${it.indent != null ? 'indent' : ''} ${it.disabled ? 'disabled' : ''}" data-i="${i}" style="${it.indent != null ? `--depth:${it.indent}` : ''}">
          ${it.iconHtml || icon(it.icon || 'right')}<span>${esc(it.label)}${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span>${it.end ? `<span class="end">${esc(it.end)}</span>` : ''}</button>`;
      }).join('');
      overlayRoot().innerHTML = `<div class="scrim" data-sheet="${id}"><div class="sheet" role="dialog" aria-modal="true">
        <div class="grabber"></div>
        ${title ? `<div class="sheet-h"><b>${esc(title)}</b>${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</div>` : ''}
        ${html}${body}</div></div>`;
      const scrim = $(`[data-sheet="${id}"]`);
      const done = (v) => { overlayCloseHook = null; closeOverlay(); resolve(v); };
      overlayCloseHook = () => done(null);
      scrim.addEventListener('click', (e) => {
        if (e.target === scrim) return done(null);
        const b = e.target.closest('.sheet-item');
        if (b) { const it = items[+b.dataset.i]; done(it); it.action && it.action(); }
      });
      onMount && onMount(scrim, done);
    });
  }

  function dialog({ title, message = '', input = null, okText = 'OK', cancelText = 'Cancel', danger = false }) {
    return new Promise((resolve) => {
      overlayRoot().innerHTML = `<div class="scrim center"><form class="dialog" role="dialog" aria-modal="true">
        <h3>${esc(title)}</h3>${message ? `<p>${esc(message)}</p>` : ''}
        ${input ? `<input class="field" name="v" autocomplete="off" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value || '')}" maxlength="200" />` : ''}
        <div class="actions"><button type="button" class="btn ghost" data-x>${esc(cancelText)}</button><button class="btn ${danger ? 'danger' : 'primary'}">${esc(okText)}</button></div>
      </form></div>`;
      const scrim = $('.scrim', overlayRoot());
      const form = $('form', scrim);
      const field = $('input', form);
      const done = (v) => { overlayCloseHook = null; closeOverlay(); resolve(v); };
      overlayCloseHook = () => done(null);
      if (field) setTimeout(() => { field.focus(); field.select(); }, 30);
      scrim.addEventListener('click', (e) => { if (e.target === scrim || e.target.closest('[data-x]')) done(null); });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (input) { const v = field.value.trim(); if (!v) { field.focus(); return; } done(v); } else done(true);
      });
    });
  }

  function toast(msg, actionLabel, action, ms = 3800) {
    const root = $('#toast-root');
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
    root.innerHTML = '';
    root.appendChild(t);
    const kill = () => t.remove();
    if (actionLabel) $('button', t).onclick = () => { kill(); action(); };
    setTimeout(kill, ms);
  }

  /* ---------------- actions ---------------- */
  async function createFolder(parentId) {
    const name = await dialog({ title: 'New folder', input: { placeholder: 'Folder name' }, okText: 'Create' });
    if (!name) return;
    const f = makeNode('folder', parentId, name);
    await save(f);
    render();
    toast(`Folder “${name}” created`);
  }

  async function createNote(parentId, tpl = TEMPLATES[0]) {
    const n = makeNode('note', parentId, tpl.title === 'Untitled' ? '' : tpl.title, tpl.body);
    await save(n);
    ui.freshNoteId = n.id;
    go(`/n/${n.id}`);
  }

  async function chooseTemplate(parentId) {
    const pick = await sheet({ title: 'New from template', items: TEMPLATES.map((t) => ({ label: t.name, sub: t.sub, icon: t.body ? 'template' : 'file', tpl: t })) });
    if (pick) createNote(parentId, pick.tpl);
  }

  function currentFolderId() {
    const r = parseRoute();
    if (r.name === 'folder') return r.id;
    if (r.name === 'note') return get(r.id)?.parentId || null;
    return null;
  }

  function openCreateSheet() {
    const pid = currentFolderId();
    const where = pid ? get(pid)?.name : 'Home';
    sheet({
      title: 'Create', subtitle: `in ${where}`,
      items: [
        { label: 'New note', sub: 'Blank Markdown file', icon: 'filePlus', action: () => createNote(pid) },
        { label: 'From template', sub: 'Meeting, design doc, incident…', icon: 'template', action: () => chooseTemplate(pid) },
        { label: 'New folder', sub: 'Group notes and sub-folders', icon: 'folderPlus', action: () => createFolder(pid) },
        '-',
        { label: 'Import .md files', sub: 'From your phone storage', icon: 'upload', action: () => { ui.importTarget = pid; $('#file-md').click(); } }
      ]
    });
  }

  async function toggleStar(n) {
    n.starred = !n.starred;
    await save(n);
    render();
    toast(n.starred ? 'Added to Starred' : 'Removed from Starred');
  }

  async function renameNode(n) {
    const name = await dialog({ title: n.type === 'folder' ? 'Rename folder' : 'Rename note', input: { value: n.name, placeholder: 'Name' }, okText: 'Save' });
    if (!name || name === n.name) return;
    n.name = name; n.updatedAt = now();
    await save(n);
    render();
  }

  async function moveNode(n) {
    const banned = new Set([n.id, ...(n.type === 'folder' ? descendants(n.id).map((d) => d.id) : [])]);
    const items = [{ label: 'Home', icon: 'home', indent: 0, target: null, disabled: (n.parentId || null) === null }];
    const walk = (pid, depth) => {
      sortNodes(children(pid).filter((c) => c.type === 'folder')).sort((a, b) => a.name.localeCompare(b.name)).forEach((f) => {
        if (banned.has(f.id)) return;
        items.push({ label: f.name, iconHtml: `<span style="color:${f.color}">${icon('folder')}</span>`, indent: depth, target: f.id, disabled: n.parentId === f.id });
        walk(f.id, depth + 1);
      });
    };
    walk(null, 1);
    const pick = await sheet({ title: `Move “${n.name || 'Untitled'}”`, subtitle: 'Choose a destination', items });
    if (!pick) return;
    n.parentId = pick.target; n.updatedAt = now();
    await save(n);
    render();
    toast(`Moved to ${pick.target ? get(pick.target).name : 'Home'}`);
  }

  async function recolor(n) {
    const html = `<div class="swatches">${FOLDER_COLORS.map((c) => `<button class="swatch ${c === n.color ? 'on' : ''}" data-c="${c}" style="background:${c}22;color:${c}">${icon('folder')}</button>`).join('')}</div>`;
    await sheet({
      title: 'Folder color', html,
      onMount: (scrim, done) => scrim.addEventListener('click', async (e) => {
        const s = e.target.closest('.swatch'); if (!s) return;
        n.color = s.dataset.c; await save(n); done(null); render();
      })
    });
  }

  async function duplicateNote(n) {
    const c = { ...n, id: uid(), name: (n.name || 'Untitled') + ' (copy)', createdAt: now(), updatedAt: now(), starred: false };
    await save(c);
    render();
    toast('Note duplicated');
  }

  async function trashNode(n) {
    n.deletedAt = now();
    await save(n);
    const r = parseRoute();
    if (r.name === 'note' && r.id === n.id) go(n.parentId ? `/f/${n.parentId}` : '/', true);
    else if (r.name === 'folder' && (r.id === n.id || ancestors(get(r.id) || {}).some((a) => a.id === n.id))) go(n.parentId ? `/f/${n.parentId}` : '/', true);
    else render();
    toast(`Moved to Trash`, 'Undo', async () => { n.deletedAt = null; await save(n); render(); });
  }

  async function restoreNode(n) {
    n.deletedAt = null;
    if (n.parentId && !isAlive(get(n.parentId) || { deletedAt: 1 })) n.parentId = null;
    await save(n);
    render();
    toast(`Restored to ${n.parentId ? get(n.parentId).name : 'Home'}`);
  }

  async function purgeNode(n) {
    const ok = await dialog({ title: 'Delete forever?', message: `“${n.name || 'Untitled'}”${n.type === 'folder' ? ' and everything inside it' : ''} will be permanently removed.`, okText: 'Delete', danger: true });
    if (!ok) return;
    const ids = [n.id, ...descendants(n.id).map((d) => d.id)];
    ids.forEach((id) => nodes.delete(id));
    await DB.delMany(ids);
    render();
  }

  async function emptyTrash() {
    const roots = trashRoots();
    if (!roots.length) return;
    const ok = await dialog({ title: 'Empty Trash?', message: `${roots.length} item(s) will be permanently deleted.`, okText: 'Empty Trash', danger: true });
    if (!ok) return;
    const ids = roots.flatMap((n) => [n.id, ...descendants(n.id).map((d) => d.id)]);
    ids.forEach((id) => nodes.delete(id));
    await DB.delMany(ids);
    render();
  }

  const fileName = (s) => (s || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'Untitled';
  function download(name, text, type = 'text/markdown') {
    if (NATIVE) { NATIVE.saveFile(name, type, text); return; }
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const noteAsMd = (n) => `# ${n.name || 'Untitled'}\n\n${n.content}`;
  function exportNote(n) { download(fileName(n.name) + '.md', noteAsMd(n)); }
  async function shareNote(n) {
    const text = noteAsMd(n);
    if (NATIVE) { NATIVE.share(n.name || 'Untitled', text); return; }
    try {
      const file = new File([text], fileName(n.name) + '.md', { type: 'text/markdown' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: n.name });
      else if (navigator.share) await navigator.share({ title: n.name, text });
      else { await navigator.clipboard.writeText(text); toast('Copied Markdown to clipboard'); }
    } catch (e) { if (e.name !== 'AbortError') toast('Sharing not available'); }
  }

  function nodeMenu(n) {
    const isFolder = n.type === 'folder';
    const items = [
      { label: n.starred ? 'Unstar' : 'Star', iconHtml: starIcon(n.starred, ''), action: () => toggleStar(n) },
      { label: 'Rename', icon: 'rename', action: () => renameNode(n) },
      { label: 'Move to…', icon: 'move', action: () => moveNode(n) }
    ];
    if (isFolder) items.push({ label: 'Color', icon: 'palette', action: () => recolor(n) });
    else items.push(
      { label: 'Duplicate', icon: 'copy', action: () => duplicateNote(n) },
      { label: 'Export .md', icon: 'download', action: () => exportNote(n) },
      { label: 'Share', icon: 'share', action: () => shareNote(n) }
    );
    items.push('-', { label: 'Move to Trash', icon: 'trash', danger: true, action: () => trashNode(n) });
    const c = isFolder ? counts(n.id) : null;
    sheet({ title: n.name || 'Untitled', subtitle: isFolder ? `${c.folders} folders · ${c.notes} notes` : `Edited ${relTime(n.updatedAt)} · ${pathLabel(n)}`, items });
  }

  function trashMenu(n) {
    sheet({ title: n.name || 'Untitled', subtitle: `Deleted ${relTime(n.deletedAt)}`, items: [
      { label: 'Restore', icon: 'restore', action: () => restoreNode(n) },
      { label: 'Delete forever', icon: 'trash', danger: true, action: () => purgeNode(n) }
    ] });
  }

  /* ---------------- backup ---------------- */
  function exportBackup() {
    const data = { app: 'folio', version: 1, exportedAt: new Date().toISOString(), nodes: [...nodes.values()] };
    const d = new Date();
    download(`folio-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, JSON.stringify(data, null, 2), 'application/json');
    localStorage.setItem('folio.lastBackup', String(now()));
    if (!NATIVE) toast('Backup downloaded');
  }

  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'folio' || !Array.isArray(data.nodes)) throw new Error('Not a Folio backup');
      const valid = data.nodes.filter((n) => n && n.id && (n.type === 'note' || n.type === 'folder'));
      let added = 0, updated = 0;
      const toWrite = [];
      for (const n of valid) {
        const cur = nodes.get(n.id);
        if (!cur) { added++; toWrite.push(n); }
        else if ((n.updatedAt || 0) > (cur.updatedAt || 0)) { updated++; toWrite.push(n); }
      }
      const ok = await dialog({ title: 'Import backup?', message: `${added} new and ${updated} newer item(s) will be merged. Your existing notes are kept.`, okText: 'Import' });
      if (!ok) return;
      toWrite.forEach((n) => nodes.set(n.id, { content: '', starred: false, deletedAt: null, ...n }));
      await DB.putMany(toWrite.map((n) => nodes.get(n.id)));
      render();
      toast(`Imported ${toWrite.length} item(s)`);
    } catch (e) { toast('Import failed: ' + e.message); }
  }

  async function importMarkdown(files, parentId) {
    const made = [];
    for (const f of files) {
      let text = await f.text();
      let title = f.name.replace(/\.(md|markdown|txt)$/i, '');
      const h = text.match(/^#\s+(.+)\n+/);
      if (h) { title = h[1].trim(); text = text.slice(h[0].length); }
      const n = makeNode('note', parentId, title, text);
      made.push(n);
      nodes.set(n.id, n);
    }
    await DB.putMany(made);
    render();
    toast(`Imported ${made.length} note(s)`);
  }

  async function settingsSheet() {
    let est = null, persisted = false;
    try { est = await navigator.storage?.estimate?.(); persisted = await navigator.storage?.persisted?.(); } catch (e) { /* ignore */ }
    const usedMB = est ? (est.usage / 1048576) : 0;
    const pct = est && est.quota ? Math.max(1, Math.min(100, (est.usage / est.quota) * 100)) : 0;
    const last = +localStorage.getItem('folio.lastBackup') || 0;
    const nNotes = alive().filter((n) => n.type === 'note').length;
    const themeLabel = { system: 'System', light: 'Light', dark: 'Dark' }[prefs.theme];
    const items = [
      { label: 'Theme', icon: document.documentElement.dataset.theme === 'dark' ? 'moon' : 'sun', end: themeLabel, action: () => { prefs.theme = { system: 'light', light: 'dark', dark: 'system' }[prefs.theme]; savePrefs(); applyTheme(); settingsSheet(); } },
      { label: 'Reading font', icon: 'type', end: prefs.readFont === 'serif' ? 'Serif' : 'Sans', action: () => { prefs.readFont = prefs.readFont === 'serif' ? 'sans' : 'serif'; savePrefs(); applyTheme(); settingsSheet(); } },
      '-',
      { label: 'Export backup', sub: last ? `Last backup ${relTime(last)}` : 'Never backed up — recommended', icon: 'download', action: exportBackup },
      { label: 'Import backup', sub: 'Merge a Folio .json backup', icon: 'upload', action: () => $('#file-backup').click() },
      { label: 'Trash', icon: 'trash', end: String(trashRoots().length), action: () => go('/trash') }
    ];
    if (ui.installPrompt) items.unshift({ label: 'Install Folio', sub: 'Add to your home screen', icon: 'install', action: async () => { ui.installPrompt.prompt(); await ui.installPrompt.userChoice; ui.installPrompt = null; } }, '-');
    const html = `<div style="padding:2px 12px 8px;color:var(--muted);font-size:12.5px;display:flex;align-items:center;gap:8px">${icon('db', 'sm')}
      <span>${nNotes} notes · ${usedMB.toFixed(usedMB < 10 ? 2 : 0)} MB on this device · ${persisted ? 'Protected storage' : 'Standard storage'}</span></div>
      ${est ? `<div class="storage-bar"><i style="width:${pct}%"></i></div>` : ''}<div class="sheet-sep"></div>`;
    sheet({ title: 'Settings', html, items: [...items, '-', { label: 'About Folio', sub: (NATIVE ? 'Android app' : 'Web app') + ' v1.1 · Offline Markdown notes · data never leaves your phone', icon: 'info' }] });
  }

  function applyTheme() {
    let t = prefs.theme;
    if (t === 'system') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    document.documentElement.dataset.readfont = prefs.readFont;
    $$('meta[name=theme-color]').forEach((m) => m.setAttribute('content', t === 'dark' ? '#0e0f12' : '#f7f4ee'));
    try { NATIVE && NATIVE.setTheme(t); } catch (e) { /* older shell */ }
  }
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => prefs.theme === 'system' && applyTheme());

  /* ---------------- routing ---------------- */
  function parseRoute() {
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean);
    if (!parts.length) return { name: 'home' };
    const [a, b] = parts;
    if (a === 'f' && b) return { name: 'folder', id: b };
    if (a === 'n' && b) return { name: 'note', id: b };
    if (a === 'create' && b) return { name: 'create', title: decodeURIComponent(b) };
    if (['starred', 'recent', 'trash', 'new'].includes(a)) return { name: a };
    return { name: 'home' };
  }
  function go(path, replace = false) {
    const h = '#' + path;
    if (location.hash === h) return render();
    ui.navigated = true;
    if (replace) { history.replaceState(null, '', h); render(); }
    else location.hash = h;
  }
  function goBack(fallback) {
    if (ui.navigated && history.length > 1) history.back();
    else go(fallback, true);
  }

  /* ---------------- rendering ---------------- */
  const app = () => $('#app');

  function folderCard(f) {
    const c = counts(f.id);
    const meta = [c.folders ? `${c.folders} folder${c.folders > 1 ? 's' : ''}` : '', `${c.notes} note${c.notes !== 1 ? 's' : ''}`].filter(Boolean).join(' · ');
    return `<div class="folder" role="button" tabindex="0" data-open-folder="${f.id}">
      <span class="badge" style="background:${f.color}1f;color:${f.color}">${icon('folder', 'lg')}</span>
      ${f.starred ? `<span class="starmark">${starIcon(true)}</span>` : ''}
      <button class="icon-btn more" data-menu="${f.id}" aria-label="Folder options">${icon('more')}</button>
      <div><div class="name">${esc(f.name)}</div><div class="meta">${meta}</div></div>
    </div>`;
  }

  function highlight(text, q) {
    const safe = esc(text);
    if (!q) return safe;
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function noteRow(n, { showPath = false, q = '', trash = false } = {}) {
    let snip = plain(n.content, 180);
    if (q) {
      const p = plain(n.content, 100000), i = p.toLowerCase().indexOf(q.toLowerCase());
      if (i > 40) snip = '…' + p.slice(i - 30, i + 150); else snip = p.slice(0, 180);
    }
    const isFolder = n.type === 'folder';
    return `<div class="note" role="button" tabindex="0" ${trash ? `data-trash="${n.id}"` : isFolder ? `data-open-folder="${n.id}"` : `data-open-note="${n.id}"`}>
      <span class="doc" ${isFolder ? `style="background:${n.color}1f;color:${n.color}"` : ''}>${icon(isFolder ? 'folder' : 'file')}</span>
      <div class="body">
        <div class="title"><span>${highlight(n.name || 'Untitled', q)}</span>${n.starred && !trash ? starIcon(true) : ''}</div>
        ${!isFolder && snip ? `<div class="snip">${highlight(snip, q)}</div>` : ''}
        <div class="meta">${trash ? `Deleted ${relTime(n.deletedAt)}` : relTime(n.updatedAt)}${showPath ? `<span class="dot"></span><span>${esc(pathLabel(n))}</span>` : ''}</div>
      </div>
      <button class="icon-btn more" ${trash ? `data-trash-menu="${n.id}"` : `data-menu="${n.id}"`} aria-label="Options">${icon('more')}</button>
    </div>`;
  }

  function emptyState(title, text, buttons = '') {
    return `<div class="empty"><div class="art">${icon('sparkle', 'lg')}</div><h4>${esc(title)}</h4><p>${esc(text)}</p>${buttons ? `<div class="row">${buttons}</div>` : ''}</div>`;
  }

  function sortButton() {
    const label = { updated: 'Last edited', name: 'Name', created: 'Created' }[prefs.sort];
    return `<button data-sort>${icon('sort', 'sm')}${label}</button>`;
  }

  function homeTop() {
    return `<header class="topbar">
      <div class="brand grow"><h1>Fol<em>io</em></h1></div>
      <button class="icon-btn" data-theme-toggle aria-label="Toggle theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
      <button class="icon-btn" data-settings aria-label="Settings">${icon('settings')}</button>
    </header>`;
  }

  function searchBox() {
    return `<label class="search">${icon('search')}<input id="q" type="search" placeholder="Search all notes" value="${esc(ui.query)}" autocomplete="off" enterkeyhint="search" /><button class="icon-btn" data-clear-q style="width:32px;height:32px" aria-label="Clear" ${ui.query ? '' : 'hidden'}>${icon('x', 'sm')}</button></label>`;
  }

  function searchResults(q) {
    const ql = q.toLowerCase();
    const hits = alive().filter((n) => n.name.toLowerCase().includes(ql) || (n.type === 'note' && n.content.toLowerCase().includes(ql)));
    const score = (n) => (n.name.toLowerCase().includes(ql) ? 0 : 1);
    hits.sort((a, b) => score(a) - score(b) || b.updatedAt - a.updatedAt);
    if (!hits.length) return emptyState('No matches', `Nothing found for “${q}”. Try a different word.`);
    return `<div class="section-h"><h3>${hits.length} result${hits.length > 1 ? 's' : ''}</h3></div><div class="list">${hits.slice(0, 200).map((n) => noteRow(n, { showPath: true, q })).join('')}</div>`;
  }

  function folderContents(fid) {
    const kids = children(fid);
    const folders = sortNodes(kids.filter((k) => k.type === 'folder'));
    const notes = sortNodes(kids.filter((k) => k.type === 'note'));
    let h = '';
    if (folders.length) h += `<div class="section-h"><h3>Folders</h3>${sortButton()}</div><div class="grid">${folders.map(folderCard).join('')}</div>`;
    if (notes.length) h += `<div class="section-h"><h3>Notes</h3>${folders.length ? '' : sortButton()}</div><div class="list">${notes.map((n) => noteRow(n)).join('')}</div>`;
    return { html: h, empty: !folders.length && !notes.length };
  }

  function homeBody() {
    const all = alive();
    if (ui.query.trim()) return searchResults(ui.query.trim());
    const starred = all.filter((n) => n.starred).length;
    const recent = all.filter((n) => n.type === 'note' && n.parentId).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
    const { html, empty } = folderContents(null);
    return `<div class="chips">
        <button class="chip star" data-go="/starred">${starIcon(true)}Starred <span class="n">${starred}</span></button>
        <button class="chip" data-go="/recent">${icon('clock', 'sm')}Recent</button>
        <button class="chip" data-go="/trash">${icon('trash', 'sm')}Trash <span class="n">${trashRoots().length}</span></button>
      </div>
      ${recent.length ? `<div class="section-h"><h3>Jump back in</h3></div><div class="list">${recent.map((n) => noteRow(n, { showPath: true })).join('')}</div>` : ''}
      ${empty ? emptyState('A quiet, empty notebook', 'Create your first folder or note. Everything is stored privately on this device.', `<button class="btn primary" data-new-note>${icon('filePlus', 'sm')}New note</button><button class="btn" data-new-folder>${icon('folderPlus', 'sm')}New folder</button>`) : html}`;
  }

  function renderHome() {
    app().innerHTML = `<section class="view">${homeTop()}<div class="scroll"><div class="wrap">${searchBox()}<div id="home-body">${homeBody()}</div></div></div>
      <button class="fab" data-create aria-label="Create">${icon('plus')}</button></section>`;
  }

  function crumbs(n) {
    const chain = ancestors(n);
    return `<nav class="crumbs"><a href="#/">Home</a>${chain.map((a) => `${icon('right')}<a href="#/f/${a.id}">${esc(a.name)}</a>`).join('')}</nav>`;
  }

  function renderFolder(id) {
    const f = get(id);
    if (!f || f.type !== 'folder' || !isAlive(f)) return go('/', true);
    ui.lastFolder = id;
    const { html, empty } = folderContents(id);
    app().innerHTML = `<section class="view">
      <header class="topbar">
        <button class="icon-btn" data-back="${f.parentId ? '/f/' + f.parentId : '/'}" aria-label="Back">${icon('back')}</button>
        <div class="grow"></div>
        <button class="icon-btn ${f.starred ? 'on' : ''}" data-star="${f.id}" aria-label="Star">${starIcon(f.starred, '')}</button>
        <button class="icon-btn" data-menu="${f.id}" aria-label="Folder options">${icon('more')}</button>
      </header>
      <div class="scroll"><div class="wrap">
        ${crumbs(f)}
        <div class="page-title"><span class="badge" style="background:${f.color}1f;color:${f.color}">${icon('folder', 'lg')}</span><h2>${esc(f.name)}</h2></div>
        ${empty ? emptyState('Empty folder', 'Add a note or a sub-folder to get started.', `<button class="btn primary" data-new-note>${icon('filePlus', 'sm')}New note</button><button class="btn" data-new-folder>${icon('folderPlus', 'sm')}Sub-folder</button>`) : html}
      </div></div>
      <button class="fab" data-create aria-label="Create">${icon('plus')}</button></section>`;
  }

  function renderCollection(kind) {
    const titles = { starred: 'Starred', recent: 'Recent', trash: 'Trash' };
    let list, body;
    if (kind === 'trash') {
      list = trashRoots().sort((a, b) => b.deletedAt - a.deletedAt);
      body = list.length ? `<div class="list">${list.map((n) => noteRow(n, { trash: true, showPath: true })).join('')}</div>`
        : emptyState('Trash is empty', 'Deleted notes and folders wait here until you remove them for good.');
    } else if (kind === 'starred') {
      list = alive().filter((n) => n.starred);
      const fs = sortNodes(list.filter((n) => n.type === 'folder')), ns = sortNodes(list.filter((n) => n.type === 'note'));
      body = list.length ? `${fs.length ? `<div class="section-h"><h3>Folders</h3></div><div class="grid">${fs.map(folderCard).join('')}</div>` : ''}
        ${ns.length ? `<div class="section-h"><h3>Notes</h3></div><div class="list">${ns.map((n) => noteRow(n, { showPath: true })).join('')}</div>` : ''}`
        : emptyState('Nothing starred yet', 'Star important notes and folders to keep them one tap away.');
    } else {
      list = alive().filter((n) => n.type === 'note').sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
      body = list.length ? `<div class="list">${list.map((n) => noteRow(n, { showPath: true })).join('')}</div>` : emptyState('No notes yet', 'Notes you edit will show up here.');
    }
    app().innerHTML = `<section class="view">
      <header class="topbar"><button class="icon-btn" data-back="/" aria-label="Back">${icon('back')}</button><div class="grow"></div>
        ${kind === 'trash' && list.length ? `<button class="btn danger" data-empty-trash style="height:36px">Empty</button>` : ''}</header>
      <div class="scroll"><div class="wrap">
        <div class="page-title"><span class="badge" style="background:var(--accent-soft);color:var(--accent)">${kind === 'starred' ? starIcon(true, 'lg') : icon(kind === 'trash' ? 'trash' : 'clock', 'lg')}</span><h2>${titles[kind]}</h2></div>
        ${body}
      </div></div></section>`;
  }

  function trashRoots() {
    return [...nodes.values()].filter((n) => n.deletedAt && (!n.parentId || isAlive(get(n.parentId) || {})));
  }

  /* ---------------- editor ---------------- */
  function renderNote(id) {
    const n = get(id);
    if (!n || n.type !== 'note' || !isAlive(n)) return go('/', true);
    const isFresh = ui.freshNoteId === id;
    const wide = matchMedia('(min-width: 900px)').matches;
    let mode = isFresh || !n.content.trim() ? 'write' : (wide && prefs.wideMode === 'split' ? 'split' : 'read');
    const parentPath = '/' + (n.parentId ? 'f/' + n.parentId : '');

    app().innerHTML = `<section class="view">
      <header class="topbar editor-top">
        <button class="icon-btn" data-back="${parentPath === '/' ? '/' : parentPath}" aria-label="Back">${icon('back')}</button>
        <div class="grow"><div class="path">${icon('folder', 'sm')}<span>${esc(pathLabel(n))}</span></div><div class="saved" id="saved"><i></i><span>Saved</span></div></div>
        <div class="seg" role="tablist">
          <button data-mode="write" aria-label="Write">${icon('pen', 'sm')}<span class="lbl">Write</span></button>
          <button data-mode="read" aria-label="Read">${icon('book', 'sm')}<span class="lbl">Read</span></button>
          <button data-mode="split" class="split-btn" aria-label="Split">${icon('columns', 'sm')}<span class="lbl">Split</span></button>
        </div>
        <button class="icon-btn ${n.starred ? 'on' : ''}" data-star="${n.id}" aria-label="Star">${starIcon(n.starred, '')}</button>
        <button class="icon-btn" data-note-menu aria-label="Note options">${icon('more')}</button>
      </header>
      <div class="editor" id="editor">
        <div class="pane write-pane">
          <div class="write-head"><input class="title-input" id="title" placeholder="Untitled" value="${esc(n.name)}" maxlength="200" enterkeyhint="next" /></div>
          <textarea class="md" id="md" spellcheck="true" autocapitalize="sentences" placeholder="Start writing in Markdown…&#10;&#10;# Heading&#10;- list item&#10;- [ ] task&#10;**bold**  *italic*  \`code\`"></textarea>
          <div class="toolbar" id="toolbar">
            <button data-fmt="h" aria-label="Heading">${icon('heading')}</button>
            <button data-fmt="b" aria-label="Bold">${icon('bold')}</button>
            <button data-fmt="i" aria-label="Italic">${icon('italic')}</button>
            <button data-fmt="s" aria-label="Strikethrough">${icon('strike')}</button>
            <span class="sep"></span>
            <button data-fmt="task" aria-label="Checklist">${icon('task')}</button>
            <button data-fmt="ul" aria-label="Bullet list">${icon('ul')}</button>
            <button data-fmt="ol" aria-label="Numbered list">${icon('ol')}</button>
            <button data-fmt="quote" aria-label="Quote">${icon('quote')}</button>
            <span class="sep"></span>
            <button data-fmt="code" aria-label="Inline code">${icon('code')}</button>
            <button data-fmt="codeblock" aria-label="Code block">${icon('codeBlock')}</button>
            <button data-fmt="link" aria-label="Link">${icon('link')}</button>
            <button data-fmt="wiki" aria-label="Link to note">${icon('wiki')}</button>
            <button data-fmt="table" aria-label="Table">${icon('table')}</button>
            <button data-fmt="hr" aria-label="Divider">${icon('hr')}</button>
            <button data-fmt="img" aria-label="Image link">${icon('image')}</button>
          </div>
        </div>
        <div class="pane read-pane">
          <div class="read-scroll" id="read-scroll"><article class="read-inner">
            <h1 class="read-title" id="read-title"></h1>
            <div class="read-meta" id="read-meta"></div>
            <div class="prose" id="prose"></div>
          </article></div>
        </div>
      </div>
      <button class="fab" data-mode="write" id="edit-fab" aria-label="Edit">${icon('pen')}</button>
    </section>`;

    const ta = $('#md'), title = $('#title');
    ta.value = n.content;
    const ed = ui.editor = { id, n, ta, title, mode: null, fresh: isFresh, dirty: false };
    ui.freshNoteId = null;

    const markSaved = (dirty) => { const s = $('#saved'); if (!s) return; s.classList.toggle('dirty', dirty); $('span', s).textContent = dirty ? 'Editing…' : 'Saved'; };
    const persist = async () => {
      if (!ed.dirty) return;
      ed.dirty = false;
      n.content = ta.value;
      n.name = title.value.trim();
      n.updatedAt = now();
      await save(n);
      markSaved(false);
    };
    ed.persist = persist;
    ed.saveSoon = debounce(persist, 450);
    ed.renderSoon = debounce(() => renderRead(), 250);
    ed.touch = () => { ed.dirty = true; markSaved(true); ed.saveSoon(); if (ed.mode === 'split') ed.renderSoon(); };

    ta.addEventListener('input', ed.touch);
    title.addEventListener('input', ed.touch);
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ta.focus(); ta.setSelectionRange(0, 0); } });
    ta.addEventListener('keydown', onEditorKey);
    ta.addEventListener('beforeinput', (e) => { if (!ui.inserting && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') && continueList()) e.preventDefault(); });

    function renderRead() {
      const t = title.value.trim() || 'Untitled';
      $('#read-title').textContent = t;
      const w = wordCount(ta.value);
      $('#read-meta').innerHTML = `<span>${icon('clock', 'sm')}${esc(fullDate(n.updatedAt))}</span><span>${w} words</span><span>${Math.max(1, Math.round(w / 220))} min read</span>`;
      renderMarkdown(ta.value, $('#prose'));
    }
    ed.renderRead = renderRead;

    setMode(mode, true);
    if (isFresh) setTimeout(() => (n.name ? ta : title).focus(), 60);
  }

  function setMode(mode, initial = false) {
    const ed = ui.editor; if (!ed) return;
    if (mode === 'split' && !matchMedia('(min-width: 900px)').matches) mode = 'read';
    ed.mode = mode;
    $('#editor').className = 'editor mode-' + mode;
    $$('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('#edit-fab').style.display = mode === 'read' ? '' : 'none';
    if (mode !== 'write') ed.renderRead();
    if (mode === 'split' || mode === 'read') { if (!initial && matchMedia('(min-width: 900px)').matches) { prefs.wideMode = mode; savePrefs(); } }
    if (mode === 'write' && !initial) setTimeout(() => ed.ta.focus({ preventScroll: true }), 30);
  }

  async function leaveEditor() {
    const ed = ui.editor;
    if (!ed) return;
    ui.editor = null;
    ed.saveSoon.cancel();
    if (ed.dirty) await ed.persist();
    // discard brand-new notes left empty
    const n = get(ed.id);
    if (n && ed.fresh && !n.name.trim() && !n.content.trim()) { nodes.delete(n.id); DB.delMany([n.id]); }
  }

  /* ----- editor formatting ----- */
  function replaceRange(ta, start, end, text, selStart, selEnd) {
    ui.inserting = true;
    try { replaceRangeInner(ta, start, end, text, selStart, selEnd); } finally { ui.inserting = false; }
  }
  function replaceRangeInner(ta, start, end, text, selStart, selEnd) {
    ta.focus();
    ta.setSelectionRange(start, end);
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok || ta.value.slice(start, start + text.length) !== text) {
      ta.setRangeText(text, start, end, 'end');
      ta.dispatchEvent(new Event('input'));
    }
    ta.setSelectionRange(selStart ?? start + text.length, selEnd ?? selStart ?? start + text.length);
  }

  function wrap(before, after, placeholder) {
    const ta = ui.editor.ta, s = ta.selectionStart, e = ta.selectionEnd;
    const sel = ta.value.slice(s, e);
    if (sel && sel.startsWith(before) && sel.endsWith(after) && sel.length >= before.length + after.length) {
      const inner = sel.slice(before.length, sel.length - after.length);
      return replaceRange(ta, s, e, inner, s, s + inner.length);
    }
    const text = sel || placeholder;
    replaceRange(ta, s, e, before + text + after, s + before.length, s + before.length + text.length);
  }

  function lineRange(ta) {
    const v = ta.value;
    const s = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
    let e = v.indexOf('\n', ta.selectionEnd);
    if (e === -1) e = v.length;
    return [s, e];
  }

  function prefixLines(kind) {
    const ta = ui.editor.ta;
    const [s, e] = lineRange(ta);
    const lines = ta.value.slice(s, e).split('\n');
    const patterns = { ul: /^(\s*)[-*+]\s+(?!\[[ xX]\])/, ol: /^(\s*)\d+[.)]\s+/, task: /^(\s*)[-*+]\s+\[[ xX]\]\s*/, quote: /^(\s*)>\s?/, h: /^(#{1,6})\s+/ };
    let out;
    if (kind === 'h') {
      out = lines.map((l) => { const m = l.match(/^(#{1,6})\s+/); if (!m) return '## ' + l; return m[1].length >= 4 ? l.replace(/^#{1,6}\s+/, '') : '#'.repeat(m[1].length + 1) + ' ' + l.slice(m[0].length); });
    } else {
      const re = patterns[kind];
      const allHave = lines.filter((l) => l.trim()).every((l) => re.test(l));
      const strip = (l) => l.replace(patterns.task, '$1').replace(patterns.ul, '$1').replace(patterns.ol, '$1').replace(patterns.quote, '$1');
      let i = 0;
      out = lines.map((l) => {
        if (allHave) return l.replace(re, '$1');
        if (!l.trim() && lines.length > 1) return l;
        const base = strip(l), ind = base.match(/^\s*/)[0], rest = base.slice(ind.length);
        i++;
        return ind + ({ ul: '- ', ol: `${i}. `, task: '- [ ] ', quote: '> ' }[kind]) + rest;
      });
    }
    const text = out.join('\n');
    replaceRange(ta, s, e, text, lines.length === 1 ? s + text.length : s, s + text.length);
  }

  function insertBlock(block, cursorOffset) {
    const ta = ui.editor.ta, s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    const pre = s > 0 && v[s - 1] !== '\n' ? '\n\n' : (s > 1 && v[s - 2] !== '\n' && s > 0 ? '\n' : '');
    const post = v[e] && v[e] !== '\n' ? '\n\n' : '\n';
    const text = pre + block + post;
    const caret = s + pre.length + (cursorOffset ?? block.length);
    replaceRange(ta, s, e, text, caret, caret);
  }

  async function doFormat(f) {
    const ta = ui.editor.ta;
    switch (f) {
      case 'b': return wrap('**', '**', 'bold text');
      case 'i': return wrap('*', '*', 'italic text');
      case 's': return wrap('~~', '~~', 'text');
      case 'code': return wrap('`', '`', 'code');
      case 'h': case 'ul': case 'ol': case 'task': case 'quote': return prefixLines(f);
      case 'codeblock': {
        const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
        return insertBlock('```java\n' + (sel || '') + '\n```', sel ? undefined : 8);
      }
      case 'link': {
        const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e) || 'link text';
        const txt = `[${sel}](https://)`;
        return replaceRange(ta, s, e, txt, s + sel.length + 3, s + txt.length - 1);
      }
      case 'img': {
        const s = ta.selectionStart, e = ta.selectionEnd;
        const txt = '![alt text](https://)';
        return replaceRange(ta, s, e, txt, s + txt.length - 1, s + txt.length - 1);
      }
      case 'wiki': {
        const others = alive().filter((n) => n.type === 'note' && n.id !== ui.editor.id && n.name).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 30);
        const items = [{ label: 'New linked note…', sub: 'Type a title — created when you tap the link', icon: 'filePlus', fresh: true }, '-', ...others.map((n) => ({ label: n.name, sub: pathLabel(n), icon: 'file', title: n.name }))];
        const savedSel = [ta.selectionStart, ta.selectionEnd];
        const pick = await sheet({ title: 'Link to a note', items });
        if (!pick) return;
        let t = pick.title;
        if (pick.fresh) t = await dialog({ title: 'Linked note title', input: { placeholder: 'e.g. Kafka retries' }, okText: 'Insert' });
        if (!t) return;
        ta.setSelectionRange(...savedSel);
        return replaceRange(ta, savedSel[0], savedSel[1], `[[${t}]]`);
      }
      case 'table': return insertBlock('| Column | Column |\n|--------|--------|\n| Cell   | Cell   |', 2);
      case 'hr': return insertBlock('---');
    }
  }

  function continueList() {
    const ta = ui.editor?.ta; if (!ta) return false;
    if (ta.selectionStart !== ta.selectionEnd) return false;
    const pos = ta.selectionStart, v = ta.value;
    const ls = v.lastIndexOf('\n', pos - 1) + 1;
    const line = v.slice(ls, pos);
    const m = line.match(/^(\s*)([-*+]\s+\[[ xX]\]\s|[-*+]\s|(\d+)([.)])\s|>\s?)(.*)$/);
    if (!m) return false;
    const [, ind, marker, num, sep, rest] = m;
    if (!rest.trim()) { // empty item → end the list
      replaceRange(ta, ls, pos, ind ? ind.slice(2) : '', ls + Math.max(0, ind.length - 2));
      return true;
    }
    let next = marker;
    if (num) next = `${+num + 1}${sep} `;
    else if (/\[[ xX]\]/.test(marker)) next = marker.replace(/\[[xX]\]/, '[ ]');
    const ins = '\n' + ind + next;
    replaceRange(ta, pos, pos, ins);
    return true;
  }

  function onEditorKey(e) {
    const ta = e.target;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.ctrlKey && !e.metaKey) {
      if (continueList()) e.preventDefault();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const [s, en] = lineRange(ta);
      if (ta.selectionStart === ta.selectionEnd && !e.shiftKey) return replaceRange(ta, ta.selectionStart, ta.selectionEnd, '  ');
      const lines = ta.value.slice(s, en).split('\n');
      const out = lines.map((l) => e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l).join('\n');
      replaceRange(ta, s, en, out, s, s + out.length);
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); doFormat('b'); }
      else if (k === 'i') { e.preventDefault(); doFormat('i'); }
      else if (k === 'k') { e.preventDefault(); doFormat('link'); }
      else if (k === 'e') { e.preventDefault(); setMode('read'); }
    }
  }

  function outlineSheet() {
    const ed = ui.editor;
    const heads = [...ed.ta.value.matchAll(/^(#{1,6})\s+(.+)$/gm)].filter((m) => {
      // ignore headings inside code fences
      const before = ed.ta.value.slice(0, m.index);
      return ((before.match(/^```/gm) || []).length % 2) === 0;
    });
    if (!heads.length) return toast('No headings in this note yet');
    const html = heads.map((m, i) => `<button class="outline-item" data-h="${i}" style="--lvl:${m[1].length - 1}">${esc(m[2].replace(/[*_`]/g, ''))}</button>`).join('');
    sheet({ title: 'Outline', subtitle: `${heads.length} headings`, html, onMount: (scrim, done) => scrim.addEventListener('click', (e) => {
      const b = e.target.closest('.outline-item'); if (!b) return;
      done(null);
      if (ed.mode === 'write') {
        const m = heads[+b.dataset.h];
        ed.ta.focus(); ed.ta.setSelectionRange(m.index, m.index + m[0].length);
        const lineNo = ed.ta.value.slice(0, m.index).split('\n').length;
        ed.ta.scrollTop = Math.max(0, (lineNo - 3) * parseFloat(getComputedStyle(ed.ta).lineHeight));
      } else {
        const target = $$('#prose h1,#prose h2,#prose h3,#prose h4,#prose h5,#prose h6')[+b.dataset.h];
        target && target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }) });
  }

  function noteEditorMenu() {
    const ed = ui.editor, n = ed.n;
    ed.persist();
    sheet({ title: n.name || 'Untitled', subtitle: `${wordCount(ed.ta.value)} words · created ${relTime(n.createdAt)}`, items: [
      { label: 'Outline', sub: 'Jump to a heading', icon: 'outline', action: outlineSheet },
      { label: 'Move to…', icon: 'move', action: () => moveNode(n) },
      { label: 'Duplicate', icon: 'copy', action: () => duplicateNote(n) },
      { label: 'Copy Markdown', icon: 'copy', action: async () => { try { await copyText(noteAsMd(n)); toast('Copied'); } catch (e) { toast('Clipboard blocked'); } } },
      { label: 'Export .md', icon: 'download', action: () => exportNote(n) },
      { label: 'Share', icon: 'share', action: () => shareNote(n) },
      '-',
      { label: 'Move to Trash', icon: 'trash', danger: true, action: () => trashNode(n) }
    ] });
  }

  /* ---------------- main render ---------------- */
  let lastRouteKey = '';
  async function render() {
    const r = parseRoute();
    const key = r.name + ':' + (r.id || '');
    if (ui.editor && !(r.name === 'note' && r.id === ui.editor.id)) await leaveEditor();
    if (r.name === 'note' && ui.editor && ui.editor.id === r.id) { // same note, just refresh chrome
      const n = get(r.id);
      $('[data-star]')?.classList.toggle('on', !!n?.starred);
      const st = $('[data-star]'); if (st) st.innerHTML = starIcon(!!n?.starred, '');
      $('.editor-top .path span') && ($('.editor-top .path span').textContent = pathLabel(n));
      return;
    }
    closeOverlay();
    const prevScroll = key === lastRouteKey ? $('.scroll')?.scrollTop : 0;
    switch (r.name) {
      case 'folder': renderFolder(r.id); break;
      case 'note': renderNote(r.id); break;
      case 'starred': case 'recent': case 'trash': renderCollection(r.name); break;
      case 'new': history.replaceState(null, '', '#/'); createNote(null); return;
      case 'create': {
        const existing = findNoteByTitle(r.title);
        if (existing) { history.replaceState(null, '', '#/n/' + existing.id); return render(); }
        const pid = ui.lastNoteParent ?? null;
        const n = makeNode('note', pid, r.title, '');
        await save(n);
        ui.freshNoteId = n.id;
        history.replaceState(null, '', '#/n/' + n.id);
        return render();
      }
      default: renderHome();
    }
    if (r.name === 'note') ui.lastNoteParent = get(r.id)?.parentId ?? null;
    const sc = $('.scroll');
    if (sc) { sc.scrollTop = prevScroll || 0; sc.addEventListener('scroll', () => $('.topbar')?.classList.toggle('scrolled', sc.scrollTop > 4), { passive: true }); }
    lastRouteKey = key;
  }

  /* ---------------- events (delegated) ---------------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const el = (sel) => t.closest(sel);
    let b;
    if ((b = el('[data-menu]'))) { e.stopPropagation(); const n = get(b.dataset.menu); n && nodeMenu(n); return; }
    if ((b = el('[data-trash-menu]'))) { e.stopPropagation(); const n = get(b.dataset.trashMenu); n && trashMenu(n); return; }
    if ((b = el('[data-trash]'))) { const n = get(b.dataset.trash); n && trashMenu(n); return; }
    if ((b = el('[data-open-folder]'))) return go('/f/' + b.dataset.openFolder);
    if ((b = el('[data-open-note]'))) return go('/n/' + b.dataset.openNote);
    if ((b = el('[data-go]'))) return go(b.dataset.go);
    if ((b = el('[data-back]'))) return goBack(b.dataset.back);
    if (el('[data-create]')) return openCreateSheet();
    if (el('[data-new-note]')) return createNote(currentFolderId());
    if (el('[data-new-folder]')) return createFolder(currentFolderId());
    if (el('[data-settings]')) return settingsSheet();
    if (el('[data-empty-trash]')) return emptyTrash();
    if (el('[data-theme-toggle]')) {
      const cur = document.documentElement.dataset.theme;
      prefs.theme = cur === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); render(); return;
    }
    if (el('[data-clear-q]')) { e.preventDefault(); ui.query = ''; const q = $('#q'); if (q) { q.value = ''; q.focus(); } updateSearch.flush(); return; }
    if ((b = el('[data-star]'))) { const n = get(b.dataset.star); if (n) { if (ui.editor) await ui.editor.persist(); toggleStar(n); } return; }
    if (el('[data-sort]')) {
      sheet({ title: 'Sort by', items: [['updated', 'Last edited', 'clock'], ['name', 'Name', 'type'], ['created', 'Date created', 'sparkle']].map(([k, l, ic]) => ({ label: l, icon: ic, end: prefs.sort === k ? '✓' : '', action: () => { prefs.sort = k; savePrefs(); render(); } })) });
      return;
    }
    if ((b = el('[data-mode]'))) return setMode(b.dataset.mode);
    if (el('[data-note-menu]')) return noteEditorMenu();
    if ((b = el('#toolbar [data-fmt]'))) { e.preventDefault(); return doFormat(b.dataset.fmt); }
    if ((b = el('.cb-copy'))) {
      const code = b.closest('.codeblock').querySelector('code').textContent;
      try { await copyText(code); b.innerHTML = `${icon('check', 'sm')}Copied`; setTimeout(() => (b.innerHTML = `${icon('copy', 'sm')}Copy`), 1500); } catch (err) { toast('Clipboard blocked'); }
      return;
    }
  });

  // keep keyboard open when tapping toolbar buttons
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('#toolbar button')) e.preventDefault(); });

  document.addEventListener('change', (e) => {
    const cb = e.target.closest('#prose input[type=checkbox][data-task]');
    if (cb && ui.editor) {
      const ed = ui.editor;
      ed.ta.value = toggleTask(ed.ta.value, +cb.dataset.task);
      cb.closest('li')?.classList.toggle('done', cb.checked);
      ed.touch();
      if (ed.mode === 'split') ed.renderSoon();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'q') { ui.query = e.target.value; updateSearch(); }
  });
  const updateSearch = debounce(() => {
    const body = $('#home-body'); if (!body) return;
    body.innerHTML = homeBody();
    const c = $('[data-clear-q]'); if (c) c.hidden = !ui.query;
  }, 120);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayRoot().innerHTML) { overlayCloseHook ? overlayCloseHook() : closeOverlay(); }
    if (e.key === 'Enter' && e.target.matches('[role=button]')) e.target.click();
  });

  // long-press on a card opens its menu (mobile)
  let lpTimer = null, lpFired = false;
  document.addEventListener('pointerdown', (e) => {
    lpFired = false;
    const card = e.target.closest('[data-open-note],[data-open-folder]');
    if (!card || e.target.closest('.more')) return;
    lpTimer = setTimeout(() => { lpFired = true; navigator.vibrate?.(12); nodeMenu(get(card.dataset.openNote || card.dataset.openFolder)); }, 520);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach((ev) => document.addEventListener(ev, (e) => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 3) return; clearTimeout(lpTimer); }));
  document.addEventListener('click', (e) => { if (lpFired) { e.stopPropagation(); e.preventDefault(); lpFired = false; } }, true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-open-note],[data-open-folder]')) e.preventDefault(); });

  $('#file-backup').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });
  $('#file-md').addEventListener('change', (e) => { const fs = [...e.target.files]; if (fs.length) importMarkdown(fs, ui.importTarget ?? null); e.target.value = ''; });

  window.addEventListener('hashchange', render);
  window.addEventListener('popstate', () => { if (overlayRoot().innerHTML) closeOverlay(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && ui.editor) ui.editor.persist(); });
  window.addEventListener('pagehide', () => ui.editor && ui.editor.persist());
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installPrompt = e; });

  // Hooks used by the Android shell: hardware back button and native toasts
  window.folioHandleBack = () => {
    if (overlayRoot().innerHTML) { overlayCloseHook ? overlayCloseHook() : closeOverlay(); return true; }
    return false;
  };
  window.folioToast = (msg) => toast(msg);

  /* ---------------- boot ---------------- */
  async function boot() {
    applyTheme();
    try {
      const all = await DB.all();
      all.forEach((n) => nodes.set(n.id, n));
    } catch (e) {
      app().innerHTML = `<div class="empty"><h4>Storage unavailable</h4><p>Your browser blocked on-device storage (private mode?). Folio needs IndexedDB to keep notes.</p></div>`;
      return;
    }
    if (!localStorage.getItem('folio.seeded')) {
      localStorage.setItem('folio.seeded', '1');
      if (!nodes.size) {
        const eng = makeNode('folder', null, 'Engineering'); eng.color = '#7fb3e8';
        const ideas = makeNode('folder', null, 'Ideas'); ideas.color = '#e8b36b';
        const w = makeNode('note', null, 'Welcome to Folio', WELCOME); w.starred = true;
        const sd = makeNode('note', eng.id, 'Kafka cheatsheet', '## Delivery semantics\n- **At-most-once** — commit before processing\n- **At-least-once** — commit after processing (make consumers idempotent)\n- **Exactly-once** — idempotent producer + transactions + `read_committed`\n\n## Producer settings worth knowing\n```properties\nacks=all\nenable.idempotence=true\nmax.in.flight.requests.per.connection=5\n```\n');
        const id = makeNode('note', ideas.id, 'Ideas', '- [ ] \n');
        [eng, ideas, w, sd, id].forEach((x, i) => { x.updatedAt -= i * 1000; nodes.set(x.id, x); });
        await DB.putMany([eng, ideas, w, sd, id]);
      }
    }
    render();
    if (!NATIVE && 'serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw && nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Update ready', 'Reload', () => { nw.postMessage('SKIP_WAITING'); }, 10000);
          });
        });
      }).catch(() => {});
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; reloaded = true; location.reload(); });
    }
  }
  boot();
})();
