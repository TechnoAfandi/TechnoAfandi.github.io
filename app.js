'use strict';

const T = {
  ar: {
    lede: 'برامج ويندوز مجانية صنعتها للاعبين، ولكل من يريد جهازًا أنظف وأسرع.',
    sub: 'كل البرامج مفتوحة المصدر على GitHub. اختر برنامجًا وحمّله مباشرة.',
    shelf: 'المشاريع',
    get: 'تحميل',
    src: 'الكود',
    version: 'الإصدار',
    downloads: (n) => `${n.toLocaleString('ar-EG')} تحميل`,
    updated: (d) => `آخر تحديث ${d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}`,
    profile: 'حسابي على GitHub',
    offline: 'تعذّر الاتصال بـ GitHub، فالأرقام غير محدّثة الآن.',
  },
  en: {
    lede: 'Free Windows apps I made for gamers, and for anyone who wants a tidier, faster PC.',
    sub: 'Every app is open source on GitHub. Pick one and download it straight away.',
    shelf: 'Projects',
    get: 'Download',
    src: 'Source code',
    version: 'Version',
    downloads: (n) => `${n.toLocaleString('en-US')} downloads`,
    updated: (d) => `Updated ${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`,
    profile: 'My GitHub profile',
    offline: "Couldn't reach GitHub, so the numbers aren't live right now.",
  },
};

const ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16"/></svg>';
const ICON_GH = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.28-1.7-1.28-1.7-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>';

const state = { lang: 'ar', data: null, live: {} };

function pickLang() {
  const saved = localStorage.getItem('portal-lang');
  if (saved === 'ar' || saved === 'en') return saved;
  return 'ar';
}

function setLang(lang) {
  state.lang = lang;
  localStorage.setItem('portal-lang', lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = T[lang][el.dataset.i18n]; });
  render();
}

async function getJSON(url) {
  const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' }, cache: url.startsWith('http') ? 'default' : 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

// Live data from GitHub, cached for 30 minutes so visitors stay well under the API limit.
async function loadLive(owner) {
  const key = 'portal-live-v1';
  try {
    const c = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (c && Date.now() - c.at < 30 * 60 * 1000) return c.data;
  } catch { /* ignore */ }
  const repos = await getJSON(`https://api.github.com/users/${owner}/repos?per_page=100&sort=pushed`);
  const out = {};
  await Promise.all(repos.filter((r) => !r.fork && !r.private).map(async (r) => {
    out[r.name] = { repo: r, release: null };
    try { out[r.name].release = await getJSON(`https://api.github.com/repos/${owner}/${r.name}/releases/latest`); } catch { /* no release yet */ }
  }));
  sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data: out }));
  return out;
}

// Curated projects first, then any other public repo, so new repos appear on their own.
function projectList() {
  const { owner, hide, projects } = state.data;
  const known = new Set(projects.map((p) => p.repo.toLowerCase()));
  const hidden = new Set(hide.map((h) => h.toLowerCase()));
  const extra = Object.values(state.live)
    .filter(({ repo }) => !known.has(repo.name.toLowerCase()) && !hidden.has(repo.name.toLowerCase()))
    .sort((a, b) => new Date(b.repo.pushed_at) - new Date(a.repo.pushed_at))
    .map(({ repo }, i) => ({
      repo: repo.name,
      name: repo.name.replace(/[-_]/g, ' '),
      color: ['#a78bfa', '#34d399', '#fb7185', '#60a5fa'][i % 4],
      cover: repo.owner && `https://opengraph.githubassets.com/1/${owner}/${repo.name}`,
      ar: { line: repo.description || '', tags: (repo.topics || []).slice(0, 3) },
      en: { line: repo.description || '', tags: (repo.topics || []).slice(0, 3) },
    }));
  return [...projects, ...extra];
}

function downloadUrl(p, live) {
  const owner = state.data.owner;
  const rel = live && live.release;
  if (rel && rel.assets && rel.assets.length) {
    const a = rel.assets.find((x) => x.name.toLowerCase().includes((p.asset || '.exe').toLowerCase())) || rel.assets[0];
    return a.browser_download_url;
  }
  return `https://github.com/${owner}/${p.repo}/releases/latest`;
}

function render() {
  if (!state.data) return;
  const t = T[state.lang];
  const shelf = document.getElementById('shelf');
  const tpl = document.getElementById('case-tpl');
  shelf.replaceChildren();
  projectList().forEach((p, i) => {
    const live = state.live[p.repo];
    const txt = p[state.lang] || p.en;
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.style.setProperty('--c', p.color);
    node.style.setProperty('--i', i);
    const repoUrl = `https://github.com/${state.data.owner}/${p.repo}`;

    const cs = node.querySelector('.case');
    cs.href = repoUrl;
    cs.setAttribute('aria-label', `${p.name} — GitHub`);
    node.querySelector('.spine-name').textContent = p.name;
    node.querySelector('.case-title').textContent = p.name;
    const shot = node.querySelector('.shot');
    const win = node.querySelector('.window');
    if (p.cover) {
      // Screenshots are shown whole as a window on a blurred copy of themselves; key art fills the case.
      shot.src = p.cover;
      if (p.art === 'full') { cs.classList.add('full-art'); node.querySelector('.frame').remove(); }
      else {
        // Tall windows leave room for a two-line title
        win.addEventListener('load', () => { if (win.naturalHeight > win.naturalWidth * 0.8) node.querySelector('.frame').classList.add('tall'); });
        win.src = p.cover;
      }
    } else { shot.remove(); node.querySelector('.frame').remove(); }
    const logo = node.querySelector('.logo');
    if (p.logo) logo.src = p.logo; else logo.remove();

    node.querySelector('.line').textContent = txt.line;
    const tags = node.querySelector('.tags');
    (txt.tags || []).forEach((tg) => { const li = document.createElement('li'); li.textContent = tg; tags.append(li); });

    const meta = node.querySelector('.meta');
    if (live && live.release) {
      const dl = live.release.assets.reduce((s, a) => s + a.download_count, 0);
      const parts = [`${t.version} <b>${escapeHtml(live.release.tag_name)}</b>`];
      if (dl > 0) parts.push(t.downloads(dl));
      parts.push(t.updated(new Date(live.release.published_at)));
      meta.innerHTML = parts.join('<span aria-hidden="true">&ensp;/&ensp;</span>');
    }

    const get = node.querySelector('.get');
    get.href = downloadUrl(p, live);
    get.innerHTML = `${ICON_DL}<span>${t.get}</span>`;
    const src = node.querySelector('.src');
    src.href = repoUrl;
    src.innerHTML = `${ICON_GH}<span>${t.src}</span>`;

    shelf.append(node);
    attachTilt(node, p.color);
  });
  sizeGlows();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Pointer tilt + light on the cover; the sky picks up the color of the case you point at.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function attachTilt(slot, color) {
  const cs = slot.querySelector('.case');
  slot.addEventListener('pointerenter', () => document.documentElement.style.setProperty('--accent', color));
  if (reduced.matches || matchMedia('(hover: none)').matches) return;
  cs.addEventListener('pointermove', (e) => {
    const r = cs.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    cs.classList.add('tracking');
    cs.style.setProperty('--ry', `${(x - 0.5) * 22}deg`);
    cs.style.setProperty('--rx', `${(0.5 - y) * 16}deg`);
    cs.style.setProperty('--mx', `${x * 100}%`);
    cs.style.setProperty('--my', `${y * 100}%`);
  });
  cs.addEventListener('pointerleave', () => {
    cs.classList.remove('tracking');
    ['--ry', '--rx', '--mx', '--my'].forEach((v) => cs.style.removeProperty(v));
  });
}

function sizeGlows() {
  document.querySelectorAll('.slot').forEach((s) => {
    s.style.setProperty('--case-h', `${s.querySelector('.case').offsetHeight}px`);
  });
}
addEventListener('resize', sizeGlows);

document.querySelectorAll('.lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

(async function init() {
  state.data = await getJSON('projects.json');
  setLang(pickLang());
  try {
    state.live = await loadLive(state.data.owner);
    render();
  } catch (e) {
    document.getElementById('status').textContent = T[state.lang].offline;
    console.warn(e);
  }
})();
