import { renderInspector } from './inspector.js';
import { HTML_TEMPLATES, clear, el, safeHref } from './ui.js';

const TOKEN = document.querySelector('meta[name="bb-token"]')?.content || '';
const STORAGE_BOOKMARKS = 'bb_gui_bookmarks_v1';
const STORAGE_HISTORY = 'bb_gui_history_v1';
const STORAGE_THEME = 'bb_gui_theme_v1';

const state = {
  status: null,
  tabs: [],
  activeTabId: null,
  results: new Map(),      // tabId -> latest render payload
  inspectCaches: new Map(),// tabId -> { markdown, html, text, links, metadata, tables, extract }
  consoleLogs: new Map(),  // tabId -> entries[]
  networkLogs: new Map(),  // tabId -> entries[]
  activePanel: 'markdown',
  drawerOpen: true,
  inspectOverlay: false,
  zoom: 'fit',
  toastTimer: null,
  pendingDialog: null,
  ui: {
    mdView: 'preview',
    mdMainOnly: false,
    mdNoLinks: false,
    mdNoImages: false,
    htmlSelector: '',
    textSelector: '',
    textMainOnly: false,
    linksFilter: '',
    tablesFormat: 'json',
    extractSpec: '{\n  "title": "h1",\n  "description": "p"\n}',
    evalDraft: '',
    evalHistory: [],
    evalHistoryIdx: 0,
  },
  bookmarks: loadJson(STORAGE_BOOKMARKS, [
    { title: 'Example Domain', url: 'https://example.com' },
    { title: 'Blood Browser GitHub', url: 'https://github.com/context-dot-dev/blood-browser' },
  ]),
  history: loadJson(STORAGE_HISTORY, []),
  get activeResult() { return this.results.get(this.activeTabId) || null; },
  get inspectCache() {
    if (!this.inspectCaches.has(this.activeTabId)) this.inspectCaches.set(this.activeTabId, {});
    return this.inspectCaches.get(this.activeTabId);
  },
  get consoleEntries() {
    if (!this.consoleLogs.has(this.activeTabId)) this.consoleLogs.set(this.activeTabId, []);
    return this.consoleLogs.get(this.activeTabId);
  },
  set consoleEntries(val) { this.consoleLogs.set(this.activeTabId, val); },
  get networkEntries() {
    if (!this.networkLogs.has(this.activeTabId)) this.networkLogs.set(this.activeTabId, []);
    return this.networkLogs.get(this.activeTabId);
  },
  getActiveTab() { return this.tabs.find((t) => t.id === this.activeTabId) || null; },
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

const $ = (id) => document.getElementById(id);

async function api(path, { method = 'GET', body, rawResponse = false } = {}) {
  const headers = { 'X-Blood-GUI-Token': TOKEN };
  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(path, init);
  if (rawResponse) {
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try { msg = (await res.json()).error || msg; } catch {}
      throw new Error(msg);
    }
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.aborted = Boolean(data.aborted);
    throw err;
  }
  return data;
}

function toast(msg) {
  const node = $('toast');
  node.textContent = msg;
  node.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { node.hidden = true; }, 2200);
}

function showBanner(msg) {
  $('banner-text').textContent = msg;
  $('banner').hidden = false;
}
function hideBanner() { $('banner').hidden = true; }

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(String(text || ''));
    toast('Copied to clipboard');
  } catch {
    toast('Copy failed');
  }
}

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  saveJson(STORAGE_THEME, theme);
}

function initTheme() {
  const saved = loadJson(STORAGE_THEME, null);
  if (saved === 'dark' || saved === 'light') {
    applyTheme(saved);
  } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    applyTheme('dark');
  }
}

function setLoading(loading) {
  $('progress-bar').classList.toggle('is-active', loading);
  $('btn-reload').classList.toggle('is-loading', loading);
  $('btn-reload').title = loading ? 'Stop loading' : 'Reload (Ctrl+R)';
  const dot = $('status-dot');
  dot.className = `dot-indicator ${loading ? 'dot-loading' : (state.activeResult ? 'dot-solid' : 'dot-hollow')}`;
}

function updateTabSummary(summary) {
  const idx = state.tabs.findIndex((t) => t.id === summary.id);
  if (idx === -1) state.tabs.push(summary);
  else state.tabs[idx] = summary;
}

function renderTabBar() {
  const list = $('tab-list');
  clear(list);
  for (const tab of state.tabs) {
    const active = tab.id === state.activeTabId;
    const dotClass = tab.loading ? 'dot-loading' : (state.results.has(tab.id) ? 'dot-solid' : 'dot-hollow');
    const item = el('div', {
      class: `tab-item ${active ? 'is-active' : ''}`,
      role: 'tab',
      tabindex: '0',
      'aria-selected': String(active),
      title: tab.url || tab.title,
      onClick: () => selectTab(tab.id),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectTab(tab.id); }
      },
    }, [
      el('span', { class: `dot-indicator ${dotClass}`, 'aria-hidden': 'true' }),
      el('span', { class: 'tab-title', text: tab.title || 'New tab' }),
      el('button', {
        class: 'tab-close',
        type: 'button',
        'aria-label': `Close ${tab.title || 'tab'}`,
        text: '×',
        onClick: (e) => { e.stopPropagation(); closeTab(tab.id); },
      }),
    ]);
    list.append(item);
  }
}

function isBookmarked(url) {
  return Boolean(url && url !== 'about:blank' && state.bookmarks.some((b) => b.url === url));
}

function renderStartPage() {
  const bmList = $('bookmark-list');
  clear(bmList);
  if (state.bookmarks.length === 0) {
    bmList.append(el('li', { class: 'list-empty', text: 'Star any page to save it here.' }));
  } else {
    for (const bm of state.bookmarks) {
      bmList.append(el('li', {}, [
        el('span', { class: 'dot-indicator dot-solid', 'aria-hidden': 'true' }),
        el('button', {
          class: 'list-link',
          type: 'button',
          text: `${bm.title} — ${bm.url}`,
          title: bm.url,
          onClick: () => navigate({ url: bm.url }),
        }),
        el('button', {
          class: 'tab-close',
          type: 'button',
          title: 'Remove bookmark',
          text: '×',
          onClick: () => {
            state.bookmarks = state.bookmarks.filter((x) => x.url !== bm.url);
            saveJson(STORAGE_BOOKMARKS, state.bookmarks);
            renderStartPage();
            renderChrome();
          },
        }),
      ]));
    }
  }

  const hList = $('history-list');
  clear(hList);
  if (state.history.length === 0) {
    hList.append(el('li', { class: 'list-empty', text: 'Visited pages will appear here.' }));
  } else {
    for (const item of state.history.slice(0, 8)) {
      hList.append(el('li', {}, [
        el('span', { class: 'dot-indicator dot-hollow', 'aria-hidden': 'true' }),
        el('button', {
          class: 'list-link',
          type: 'button',
          text: `${item.title || item.url}`,
          title: item.url,
          onClick: () => navigate({ url: item.url }),
        }),
      ]));
    }
  }

  const cards = $('doctor-cards');
  clear(cards);
  const doctor = state.status?.binary?.doctor || '';
  const fontsMatch = doctor.match(/system font files:\s*(\d+)/i);
  const rootsMatch = doctor.match(/trusted roots:\s*(\d+)/i);
  const verMatch = (state.status?.binary?.version || '').match(/(\d+\.\d+\.\d+)/);

  cards.append(
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: verMatch ? verMatch[1] : '—' }),
      el('span', { class: 'stat-cap', text: 'version' }),
    ]),
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: fontsMatch ? fontsMatch[1] : '—' }),
      el('span', { class: 'stat-cap', text: 'font files' }),
    ]),
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: rootsMatch ? rootsMatch[1] : '—' }),
      el('span', { class: 'stat-cap', text: 'trusted roots' }),
    ]),
  );
  $('doctor-note').textContent = state.status?.engine?.description || '';
}

function renderChrome() {
  renderTabBar();
  const tab = state.getActiveTab();
  const res = state.activeResult;

  $('btn-back').disabled = !tab?.canGoBack;
  $('btn-forward').disabled = !tab?.canGoForward;
  $('url-input').value = tab?.isHtml ? (tab.url === 'about:blank' ? 'html://sandbox' : tab.url) : (tab?.url || '');
  $('btn-html-mode').classList.toggle('is-html', Boolean(tab?.isHtml));
  $('btn-html-mode').textContent = tab?.isHtml ? 'HTML' : 'URL';

  const saved = isBookmarked(tab?.url);
  $('btn-bookmark').classList.toggle('is-saved', saved);
  $('btn-bookmark').setAttribute('aria-pressed', String(saved));

  if (tab?.options) {
    const vpVal = `${tab.options.viewport.width}x${tab.options.viewport.height}`;
    const sel = $('viewport-select');
    if ([...sel.options].some((o) => o.value === vpVal)) sel.value = vpVal;
    $('btn-page-dark').classList.toggle('is-active', Boolean(tab.options.dark));
    $('btn-page-dark').setAttribute('aria-pressed', String(Boolean(tab.options.dark)));
    $('btn-page-js').classList.toggle('is-active', tab.options.javascript !== false);
    $('btn-page-js').setAttribute('aria-pressed', String(tab.options.javascript !== false));
  }

  const totalUs = Number(res?.timings?.total || 0);
  $('status-time').textContent = totalUs ? `${(totalUs / 1000).toFixed(1)} ms` : '—';
  const sx = res?.probe?.scroll?.x ?? tab?.scroll?.x ?? 0;
  const sy = res?.probe?.scroll?.y ?? tab?.scroll?.y ?? 0;
  $('status-scroll').textContent = `${sx}, ${sy}`;

  const httpEl = $('status-http');
  if (res && res.status) {
    httpEl.hidden = false;
    httpEl.textContent = `HTTP ${res.status}`;
    httpEl.classList.toggle('is-err', res.status >= 400);
  } else {
    httpEl.hidden = true;
  }

  const notes = res?.notes || [];
  const notesBtn = $('status-notes');
  if (notes.length > 0) {
    notesBtn.hidden = false;
    notesBtn.textContent = `${notes.length} note${notes.length === 1 ? '' : 's'}`;
  } else {
    notesBtn.hidden = true;
  }

  setLoading(Boolean(tab?.loading));
  document.title = tab?.title && tab.title !== 'New tab'
    ? `${tab.title} — Blood Browser`
    : 'Blood Browser by Context.dev';
}

function updateViewportSizing() {
  const res = state.activeResult;
  const tab = state.getActiveTab();
  const frame = $('page-frame');
  const vpW = res?.probe?.viewport?.w || res?.screenshot?.width || tab?.options?.viewport?.width || 1280;
  const scrollerW = Math.max(260, $('viewport-scroll').clientWidth - 52);

  if (state.zoom === 'fit') {
    frame.style.width = `${Math.min(vpW, scrollerW)}px`;
  } else {
    const scale = Number(state.zoom) || 1;
    frame.style.width = `${Math.round(vpW * scale)}px`;
  }
}

function closeInlineEditor() {
  const ed = $('inline-editor');
  clear(ed);
  ed.hidden = true;
}

function openInlineEditor(item, boxRect, displayScale) {
  const ed = $('inline-editor');
  clear(ed);
  const left = Math.min(Math.max(4, boxRect.x * displayScale), Math.max(4, $('page-frame').clientWidth - 250));
  const top = Math.min(Math.max(4, (boxRect.y + boxRect.h + 4) * displayScale), Math.max(4, $('page-frame').clientHeight - 130));
  ed.style.left = `${left}px`;
  ed.style.top = `${top}px`;

  if (item.tag === 'select' && Array.isArray(item.options)) {
    const sel = el('select', {}, item.options.map((o) =>
      el('option', { value: o.value, text: o.label || o.value, selected: o.selected, disabled: o.disabled }),
    ));
    ed.append(
      el('div', { class: 'inline-editor-label', text: `select ${item.selector}` }),
      sel,
      el('div', { class: 'inline-editor-actions' }, [
        el('button', { class: 'pill-btn pill-outline pill-xs', type: 'button', text: 'Cancel', onClick: closeInlineEditor }),
        el('button', {
          class: 'pill-btn pill-primary pill-xs',
          type: 'button',
          text: 'Select',
          onClick: () => {
            closeInlineEditor();
            runActions([{ select: item.selector, value: sel.value }]);
          },
        }),
      ]),
    );
    ed.hidden = false;
    sel.focus();
    return;
  }

  const input = el('input', {
    type: item.type === 'password' ? 'password' : 'text',
    value: item.value || '',
    placeholder: item.placeholder || `Value for ${item.selector}`,
    onKeyDown: (e) => {
      if (e.key === 'Escape') { closeInlineEditor(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        const val = input.value;
        closeInlineEditor();
        runActions([{ fill: item.selector, value: val }, { press: 'Enter' }]);
      }
    },
  });

  ed.append(
    el('div', { class: 'inline-editor-label', text: `${item.tag} ${item.selector}` }),
    input,
    el('div', { class: 'inline-editor-actions' }, [
      el('button', { class: 'pill-btn pill-outline pill-xs', type: 'button', text: 'Cancel', onClick: closeInlineEditor }),
      el('button', {
        class: 'pill-btn pill-secondary pill-xs',
        type: 'button',
        text: 'Fill',
        onClick: () => {
          const val = input.value;
          closeInlineEditor();
          runActions([{ fill: item.selector, value: val }]);
        },
      }),
      el('button', {
        class: 'pill-btn pill-primary pill-xs',
        type: 'button',
        text: 'Fill + Enter',
        onClick: () => {
          const val = input.value;
          closeInlineEditor();
          runActions([{ fill: item.selector, value: val }, { press: 'Enter' }]);
        },
      }),
    ]),
  );
  ed.hidden = false;
  input.focus();
  input.select();
}

function renderHitLayer() {
  const layer = $('hit-layer');
  clear(layer);
  closeInlineEditor();
  const res = state.activeResult;
  const isCdp = state.status?.engine?.mode === 'cdp';
  layer.classList.toggle('show-targets', state.inspectOverlay && !isCdp);
  layer.classList.toggle('is-live', isCdp);

  if (isCdp) return;
  const items = res?.probe?.interactive || [];
  const vpW = res?.probe?.viewport?.w || res?.screenshot?.width || 1280;
  const vpH = res?.probe?.viewport?.h || res?.screenshot?.height || 720;

  for (const item of items) {
    const r = item.rect;
    if (!r || r.w < 2 || r.h < 2) continue;
    const isInput = (item.tag === 'input' && !['checkbox', 'radio', 'submit', 'button', 'reset'].includes(item.type)) || item.tag === 'textarea';
    const box = el('button', {
      class: 'hit-box',
      type: 'button',
      dataset: {
        tag: item.selector || item.tag,
        kind: isInput ? 'input' : 'click',
      },
      'aria-label': item.text || item.placeholder || item.selector || item.tag,
      onMouseEnter: () => {
        $('status-left').textContent = item.href
          ? `${item.href}  (${item.selector})`
          : `${item.tag}  ${item.selector}`;
      },
      onMouseLeave: () => {
        $('status-left').textContent = res?.url || 'Ready';
      },
      onClick: (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (item.disabled) return;
        const frameW = $('page-frame').clientWidth || vpW;
        const displayScale = frameW / vpW;

        if (item.tag === 'a' && item.href && !ev.shiftKey) {
          const href = safeHref(item.href);
          if (href) {
            if (item.target === '_blank' || ev.ctrlKey || ev.metaKey) {
              openInNewTab(href);
            } else {
              navigate({ url: href });
            }
            return;
          }
        }
        if (isInput || item.tag === 'select') {
          openInlineEditor(item, r, displayScale);
          return;
        }
        if (item.tag === 'input' && (item.type === 'checkbox' || item.type === 'radio')) {
          const step = item.type === 'checkbox'
            ? { check: item.selector, checked: !item.checked }
            : { check: item.selector };
          runActions([step]);
          return;
        }
        runActions([{ click: item.selector }]);
      },
    });
    box.style.left = `${(r.x / vpW) * 100}%`;
    box.style.top = `${(r.y / vpH) * 100}%`;
    box.style.width = `${(r.w / vpW) * 100}%`;
    box.style.height = `${(r.h / vpH) * 100}%`;
    layer.append(box);
  }
}

function renderViewport() {
  const res = state.activeResult;
  const tab = state.getActiveTab();
  if (!res) {
    $('start-page').hidden = false;
    $('page-stage').hidden = true;
    $('status-left').textContent = 'Ready';
    renderStartPage();
    return;
  }

  $('start-page').hidden = true;
  $('page-stage').hidden = false;
  if (res.screenshot?.base64) {
    const mime = res.screenshot.content_type || 'image/png';
    $('page-image').src = `data:${mime};base64,${res.screenshot.base64}`;
  }
  const w = res.probe?.viewport?.w || res.screenshot?.width || tab?.options?.viewport?.width || 1280;
  const h = res.probe?.viewport?.h || res.screenshot?.height || tab?.options?.viewport?.height || 720;
  const docH = res.probe?.docSize?.h || h;
  const sy = res.probe?.scroll?.y ?? tab?.scroll?.y ?? 0;
  $('stage-dims').textContent = docH > h ? `${w}×${h} (doc ${docH}px)` : `${w}×${h}`;

  const canScrollPage = state.status?.engine?.mode === 'cli' && docH > h + 4;
  $('btn-scroll-up').hidden = !canScrollPage;
  $('btn-scroll-down').hidden = !canScrollPage;
  $('btn-scroll-up').disabled = sy <= 0;
  $('btn-scroll-down').disabled = sy + h >= docH - 2;

  const actionCount = tab?.actions?.length || res.actions?.length || 0;
  const badge = $('stage-action-badge');
  const resetBtn = $('btn-reset-actions');
  if (actionCount > 0 && state.status?.engine?.mode === 'cli') {
    badge.hidden = false;
    resetBtn.hidden = false;
    badge.textContent = `${actionCount} action${actionCount === 1 ? '' : 's'}`;
  } else {
    badge.hidden = true;
    resetBtn.hidden = true;
  }

  $('status-left').textContent = res.url || 'HTML Document';
  updateViewportSizing();
  renderHitLayer();
}

const inspectorHandlers = {
  rerenderInspector: () => renderInspectorView(),
  copy: copyText,
  openUrl: (url, newTab) => (newTab ? openInNewTab(url) : navigate({ url })),
  selectPanel: (panel) => selectPanel(panel),
  inspect: (kind, params) => runInspect(kind, params),
  exportFile: (format, params) => runExport(format, params),
  evalJs: (expr) => runEval(expr),
  runActions: (steps) => runActions(steps),
  replaceActions: (steps) => runActions(steps, { replace: true }),
};

function renderInspectorView() {
  renderInspector({
    container: $('inspector-body'),
    panel: state.activePanel,
    state,
    handlers: inspectorHandlers,
  });
}

function selectPanel(panel) {
  state.activePanel = panel;
  for (const btn of document.querySelectorAll('.itab')) {
    const active = btn.dataset.panel === panel;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  renderInspectorView();
}

function applyRenderResult(tabId, result, { resetInspect = true } = {}) {
  if (result.tab) updateTabSummary(result.tab);
  state.results.set(tabId, result);
  if (resetInspect) state.inspectCaches.set(tabId, {});
  if (result.url && result.url !== 'about:blank' && !result.tab?.isHtml) {
    state.history = [{ url: result.url, title: result.title || result.url }, ...state.history.filter((h) => h.url !== result.url)].slice(0, 30);
    saveJson(STORAGE_HISTORY, state.history);
  }
  if (tabId === state.activeTabId) {
    renderChrome();
    renderViewport();
    renderInspectorView();
  } else {
    renderTabBar();
  }
}

async function createTab({ activate = true } = {}) {
  const data = await api('/api/tabs', { method: 'POST', body: {} });
  state.tabs = data.tabs;
  if (activate) {
    state.activeTabId = data.tab.id;
    renderChrome();
    renderViewport();
    renderInspectorView();
  }
  return data.tab;
}

async function openInNewTab(url) {
  const tab = await createTab({ activate: true });
  await navigate({ url }, tab.id);
}

async function closeTab(tabId) {
  if (state.tabs.length <= 1) {
    await createTab({ activate: false });
  }
  const data = await api(`/api/tabs/${tabId}`, { method: 'DELETE' });
  state.results.delete(tabId);
  state.inspectCaches.delete(tabId);
  state.consoleLogs.delete(tabId);
  state.networkLogs.delete(tabId);
  state.tabs = data.tabs;
  if (state.activeTabId === tabId) {
    state.activeTabId = data.activeTabId || state.tabs[0]?.id || null;
  }
  renderChrome();
  renderViewport();
  renderInspectorView();
}

function selectTab(tabId) {
  state.activeTabId = tabId;
  hideBanner();
  renderChrome();
  renderViewport();
  renderInspectorView();
}

async function navigate({ url, html, options, actions } = {}, targetTabId = state.activeTabId) {
  if (!targetTabId) return;
  hideBanner();
  const tab = state.tabs.find((t) => t.id === targetTabId);
  if (tab) { tab.loading = true; renderChrome(); }
  try {
    const result = await api(`/api/tabs/${targetTabId}/navigate`, {
      method: 'POST',
      body: { url, html, options, actions },
    });
    applyRenderResult(targetTabId, result);
  } catch (err) {
    if (tab) tab.loading = false;
    renderChrome();
    if (!err.aborted) showBanner(err.message);
  }
}

async function reload() {
  const tab = state.getActiveTab();
  if (!tab) return;
  if (tab.loading) {
    await api(`/api/tabs/${tab.id}/stop`, { method: 'POST' }).catch(() => {});
    tab.loading = false;
    renderChrome();
    return;
  }
  if (!state.activeResult) return;
  hideBanner();
  tab.loading = true;
  renderChrome();
  try {
    const result = await api(`/api/tabs/${tab.id}/reload`, { method: 'POST', body: {} });
    applyRenderResult(tab.id, result);
  } catch (err) {
    tab.loading = false;
    renderChrome();
    if (!err.aborted) showBanner(err.message);
  }
}

async function goHistory(dir) {
  const tab = state.getActiveTab();
  if (!tab) return;
  hideBanner();
  tab.loading = true;
  renderChrome();
  try {
    const result = await api(`/api/tabs/${tab.id}/${dir}`, { method: 'POST' });
    applyRenderResult(tab.id, result);
  } catch (err) {
    tab.loading = false;
    renderChrome();
    showBanner(err.message);
  }
}

async function runActions(steps, { replace = false, scroll } = {}) {
  const tab = state.getActiveTab();
  if (!tab || !state.activeResult) return;
  hideBanner();
  tab.loading = true;
  renderChrome();
  try {
    const result = await api(`/api/tabs/${tab.id}/actions`, {
      method: 'POST',
      body: { actions: steps, replace, scroll },
    });
    applyRenderResult(tab.id, result);
  } catch (err) {
    tab.loading = false;
    renderChrome();
    if (!err.aborted) showBanner(err.message);
  }
}

async function updateOptions(partial, { rerun = true } = {}) {
  const tab = state.getActiveTab();
  if (!tab) return;
  hideBanner();
  const merged = { ...tab.options, ...partial };
  tab.options = merged;
  const shouldRerun = rerun && Boolean(state.activeResult);
  if (shouldRerun) tab.loading = true;
  renderChrome();
  try {
    const result = await api(`/api/tabs/${tab.id}/options`, {
      method: 'POST',
      body: { options: merged, rerun: shouldRerun },
    });
    if (shouldRerun && result.screenshot) applyRenderResult(tab.id, result);
    else if (result.tab) { updateTabSummary(result.tab); renderChrome(); }
  } catch (err) {
    tab.loading = false;
    renderChrome();
    showBanner(err.message);
  }
}

async function runInspect(kind, params = {}) {
  const tab = state.getActiveTab();
  if (!tab || !state.activeResult) return;
  try {
    const res = await api(`/api/tabs/${tab.id}/inspect/${kind}`, { method: 'POST', body: params });
    state.inspectCache[kind] = res.data;
    if (res.note) showBanner(res.note);
    renderInspectorView();
  } catch (err) {
    showBanner(err.message);
  }
}

async function runEval(expr) {
  const tab = state.getActiveTab();
  if (!tab || !state.activeResult) return;
  try {
    const res = await api(`/api/tabs/${tab.id}/inspect/eval`, { method: 'POST', body: { script: expr } });
    const val = res.data?.data !== undefined ? res.data.data : res.data;
    const text = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
    const hasErr = Boolean(res.data?.error);
    state.consoleEntries.push({ expr, text: hasErr ? String(res.data.error) : text, level: hasErr ? 'error' : 'log' });
    renderInspectorView();
  } catch (err) {
    state.consoleEntries.push({ expr, text: err.message, level: 'error' });
    renderInspectorView();
  }
}

async function runExport(format, params = {}) {
  const tab = state.getActiveTab();
  if (!tab || !state.activeResult) {
    toast('Load a page before exporting');
    return;
  }
  try {
    const res = await api(`/api/tabs/${tab.id}/export/${format}`, {
      method: 'POST',
      body: params,
      rawResponse: true,
    });
    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="([^"]+)"/);
    const filename = m ? m[1] : `blood-browser.${format}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Downloaded ${filename}`);
  } catch (err) {
    showBanner(err.message);
  }
}

function populateSettingsForm() {
  const o = state.getActiveTab()?.options || {};
  $('set-wait-until').value = o.waitUntil || 'settled';
  $('set-animations').value = o.animations || 'finish';
  $('set-scale').value = o.scale ?? 1;
  $('set-settle').value = o.settleMs ?? 5000;
  $('set-timeout').value = o.timeoutMs ?? 30000;
  $('set-wait-for').value = o.waitFor || '';
  $('set-delay').value = o.delayMs ?? 0;
  $('set-advance').value = o.advanceMs ?? 0;
  $('set-wait-fn').value = o.waitFunction || '';
  $('set-ua').value = o.userAgent || '';
  $('set-lang').value = o.language || '';
  $('set-proxy').value = o.proxy || '';
  $('set-no-proxy').value = o.noProxy || '';
  $('set-clock').value = o.clockMs || '';
  $('set-seed').value = o.seed || '';
  $('set-tz').value = o.timezone || '';
  $('set-insecure').checked = Boolean(o.insecure);
  const blocks = new Set(o.block || []);
  for (const cb of document.querySelectorAll('input[name="set-block"]')) {
    cb.checked = blocks.has(cb.value);
  }
  const hdrLines = Object.entries(o.headers || {}).map(([k, v]) => `${k}: ${v}`);
  $('set-headers').value = hdrLines.join('\n');
}

function readSettingsForm() {
  const block = [...document.querySelectorAll('input[name="set-block"]:checked')].map((cb) => cb.value);
  const headers = {};
  for (const line of $('set-headers').value.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return {
    waitUntil: $('set-wait-until').value,
    animations: $('set-animations').value,
    scale: Number($('set-scale').value) || 1,
    settleMs: Number($('set-settle').value) || 5000,
    timeoutMs: Number($('set-timeout').value) || 30000,
    waitFor: $('set-wait-for').value.trim(),
    delayMs: Number($('set-delay').value) || 0,
    advanceMs: Number($('set-advance').value) || 0,
    waitFunction: $('set-wait-fn').value.trim(),
    block,
    userAgent: $('set-ua').value.trim(),
    language: $('set-lang').value.trim(),
    proxy: $('set-proxy').value.trim(),
    noProxy: $('set-no-proxy').value.trim(),
    clockMs: $('set-clock').value.trim(),
    seed: $('set-seed').value.trim(),
    timezone: $('set-tz').value.trim(),
    headers,
    insecure: $('set-insecure').checked,
  };
}

function connectEvents() {
  if (state.status?.engine?.mode !== 'cdp') return;
  const es = new EventSource(`/api/events?token=${encodeURIComponent(TOKEN)}`);
  es.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === 'frame' && msg.tabId === state.activeTabId && msg.frame?.base64) {
      $('page-image').src = `data:${msg.frame.content_type || 'image/jpeg'};base64,${msg.frame.base64}`;
      $('status-scroll').textContent = `${Math.round(msg.frame.scrollX || 0)}, ${Math.round(msg.frame.scrollY || 0)}`;
    } else if (msg.type === 'tab' && msg.tab) {
      updateTabSummary(msg.tab);
      renderChrome();
    } else if (msg.type === 'console' && msg.tabId && msg.entry) {
      const list = state.consoleLogs.get(msg.tabId) || [];
      list.push(msg.entry);
      if (list.length > 200) list.shift();
      state.consoleLogs.set(msg.tabId, list);
      if (msg.tabId === state.activeTabId && state.activePanel === 'console') renderInspectorView();
    } else if (msg.type === 'network' && msg.tabId && msg.entry) {
      const list = state.networkLogs.get(msg.tabId) || [];
      const i = list.findIndex((x) => x.id === msg.entry.id);
      if (i >= 0) list[i] = msg.entry;
      else list.push(msg.entry);
      state.networkLogs.set(msg.tabId, list);
      if (msg.tabId === state.activeTabId && state.activePanel === 'network') renderInspectorView();
    } else if (msg.type === 'dialog' && msg.tabId === state.activeTabId && msg.dialog) {
      state.pendingDialog = { tabId: msg.tabId, ...msg.dialog };
      $('js-dialog-title').textContent = `Page ${msg.dialog.type || 'dialog'}`;
      $('js-dialog-msg').textContent = msg.dialog.message || '';
      const inp = $('js-dialog-input');
      inp.hidden = msg.dialog.type !== 'prompt';
      inp.value = msg.dialog.defaultPrompt || '';
      $('modal-dialog').showModal();
    }
  };
}

function wireCdpInput() {
  const frame = $('page-frame');
  const toCoords = (ev) => {
    const rect = frame.getBoundingClientRect();
    const res = state.activeResult;
    const vpW = res?.probe?.viewport?.w || state.getActiveTab()?.options?.viewport?.width || 1280;
    const scale = vpW / Math.max(1, rect.width);
    return {
      x: Math.round((ev.clientX - rect.left) * scale),
      y: Math.round((ev.clientY - rect.top) * scale),
    };
  };
  const send = (payload) => {
    if (state.status?.engine?.mode !== 'cdp' || !state.activeTabId) return;
    api(`/api/tabs/${state.activeTabId}/input`, { method: 'POST', body: payload }).catch(() => {});
  };
  frame.addEventListener('mousedown', (ev) => {
    if (state.status?.engine?.mode !== 'cdp') return;
    frame.focus();
    const { x, y } = toCoords(ev);
    send({ kind: 'mouse', type: 'mousePressed', x, y, button: ev.button === 2 ? 'right' : 'left', clickCount: ev.detail || 1 });
  });
  frame.addEventListener('mouseup', (ev) => {
    if (state.status?.engine?.mode !== 'cdp') return;
    const { x, y } = toCoords(ev);
    send({ kind: 'mouse', type: 'mouseReleased', x, y, button: ev.button === 2 ? 'right' : 'left', clickCount: ev.detail || 1 });
  });
  frame.addEventListener('keydown', (ev) => {
    if (state.status?.engine?.mode !== 'cdp') return;
    if (ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    send({ kind: 'key', type: 'keyDown', key: ev.key, code: ev.code, text: ev.key.length === 1 ? ev.key : '' });
    send({ kind: 'key', type: 'keyUp', key: ev.key, code: ev.code });
  });

  // Wheel scrolling for BOTH CDP and CLI modes!
  let wheelTimer = null;
  let pendingDeltaY = 0;
  frame.addEventListener('wheel', (ev) => {
    if (!state.activeResult) return;
    if (state.status?.engine?.mode === 'cdp') {
      ev.preventDefault();
      const { x, y } = toCoords(ev);
      send({ kind: 'mouse', type: 'mouseWheel', x, y, deltaX: ev.deltaX, deltaY: ev.deltaY });
      return;
    }
    // Shift+Wheel or Alt+Wheel scrolls the rendered page itself in CLI mode.
    if (ev.shiftKey || ev.altKey) {
      ev.preventDefault();
      pendingDeltaY += ev.deltaY;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        const dy = Math.round(pendingDeltaY);
        pendingDeltaY = 0;
        const tab = state.getActiveTab();
        if (!tab || !dy) return;
        const nextY = Math.max(0, (tab.scroll?.y || 0) + dy);
        runActions([], { scroll: { x: tab.scroll?.x || 0, y: nextY } });
      }, 120);
    }
  }, { passive: false });
}

function wireEvents() {
  $('btn-new-tab').addEventListener('click', () => createTab({ activate: true }));
  $('btn-theme').addEventListener('click', () => applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark'));
  $('btn-toggle-drawer').addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    $('app').classList.toggle('drawer-closed', !state.drawerOpen);
    $('btn-toggle-drawer').setAttribute('aria-expanded', String(state.drawerOpen));
    setTimeout(updateViewportSizing, 10);
  });
  $('engine-pill').addEventListener('click', () => {
    if (!state.drawerOpen) $('btn-toggle-drawer').click();
    selectPanel('timings');
  });

  $('btn-back').addEventListener('click', () => goHistory('back'));
  $('btn-forward').addEventListener('click', () => goHistory('forward'));
  $('btn-reload').addEventListener('click', reload);
  $('btn-home').addEventListener('click', () => {
    const tabId = state.activeTabId;
    if (!tabId) return;
    state.results.delete(tabId);
    renderChrome();
    renderViewport();
    renderInspectorView();
  });

  $('omnibox-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = $('url-input').value.trim();
    if (!raw) return;
    navigate({ url: raw });
  });

  $('start-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = $('start-url-input').value.trim();
    if (!raw) return;
    navigate({ url: raw });
  });

  for (const btn of document.querySelectorAll('.sample-pill[data-url]')) {
    btn.addEventListener('click', () => navigate({ url: btn.dataset.url }));
  }

  $('btn-bookmark').addEventListener('click', () => {
    const tab = state.getActiveTab();
    if (!tab?.url || tab.url === 'about:blank') return;
    if (isBookmarked(tab.url)) {
      state.bookmarks = state.bookmarks.filter((b) => b.url !== tab.url);
      toast('Bookmark removed');
    } else {
      state.bookmarks.unshift({ title: tab.title || tab.url, url: tab.url });
      toast('Bookmarked');
    }
    saveJson(STORAGE_BOOKMARKS, state.bookmarks);
    renderChrome();
    if (!state.activeResult) renderStartPage();
  });

  $('viewport-select').addEventListener('change', (e) => {
    const [w, h] = e.target.value.split('x').map(Number);
    updateOptions({ viewport: { width: w, height: h } });
  });
  $('btn-page-dark').addEventListener('click', () => {
    const tab = state.getActiveTab();
    updateOptions({ dark: !tab?.options?.dark });
  });
  $('btn-page-js').addEventListener('click', () => {
    const tab = state.getActiveTab();
    updateOptions({ javascript: tab?.options?.javascript === false });
  });
  $('btn-inspect-overlay').addEventListener('click', () => {
    state.inspectOverlay = !state.inspectOverlay;
    $('btn-inspect-overlay').classList.toggle('is-active', state.inspectOverlay);
    $('btn-inspect-overlay').setAttribute('aria-pressed', String(state.inspectOverlay));
    renderHitLayer();
  });
  $('zoom-select').addEventListener('change', (e) => {
    state.zoom = e.target.value;
    updateViewportSizing();
  });
  $('btn-reset-actions').addEventListener('click', () => runActions([], { replace: true, scroll: { x: 0, y: 0 } }));
  $('btn-scroll-up').addEventListener('click', () => {
    const tab = state.getActiveTab();
    if (!tab) return;
    const step = Math.round((tab.options?.viewport?.height || 720) * 0.75);
    runActions([], { scroll: { x: tab.scroll?.x || 0, y: Math.max(0, (tab.scroll?.y || 0) - step) } });
  });
  $('btn-scroll-down').addEventListener('click', () => {
    const tab = state.getActiveTab();
    if (!tab) return;
    const step = Math.round((tab.options?.viewport?.height || 720) * 0.75);
    const maxY = Math.max(0, (state.activeResult?.probe?.docSize?.h || 0) - (tab.options?.viewport?.height || 720));
    runActions([], { scroll: { x: tab.scroll?.x || 0, y: Math.min(maxY || ((tab.scroll?.y || 0) + step), (tab.scroll?.y || 0) + step) } });
  });
  $('status-notes').addEventListener('click', () => {
    if (!state.drawerOpen) $('btn-toggle-drawer').click();
    selectPanel('timings');
  });
  $('banner-dismiss').addEventListener('click', hideBanner);

  // Inspector tabs
  for (const btn of document.querySelectorAll('.itab')) {
    btn.addEventListener('click', () => selectPanel(btn.dataset.panel));
  }

  // HTML sandbox modal
  const openHtmlModal = () => {
    const tab = state.getActiveTab();
    if (!$('html-source-input').value) $('html-source-input').value = HTML_TEMPLATES.form;
    $('html-base-input').value = tab?.url && tab.url !== 'about:blank' ? tab.url : '';
    $('modal-html').showModal();
  };
  $('btn-html-mode').addEventListener('click', openHtmlModal);
  $('btn-start-html').addEventListener('click', openHtmlModal);
  for (const btn of document.querySelectorAll('[data-html-template]')) {
    btn.addEventListener('click', () => {
      $('html-source-input').value = HTML_TEMPLATES[btn.dataset.htmlTemplate] || '';
    });
  }
  $('btn-render-html').addEventListener('click', () => {
    const html = $('html-source-input').value;
    const base = $('html-base-input').value.trim();
    if (!html.trim()) return;
    $('modal-html').close();
    navigate({ html, url: base || 'about:blank' });
  });

  // Export modal
  $('btn-export').addEventListener('click', () => {
    const canTag = Boolean(state.status?.binary?.capabilities?.taggedPdf);
    $('exp-pdf-tagged').disabled = !canTag;
    $('exp-pdf-tagged-wrap').title = canTag ? '' : 'Not supported by this blood-browser binary version';
    $('modal-export').showModal();
  });
  $('btn-exp-shot').addEventListener('click', () => {
    $('modal-export').close();
    runExport($('exp-img-format').value, {
      quality: Number($('exp-img-quality').value) || 85,
      selector: $('exp-img-selector').value.trim(),
      fullPage: $('exp-img-full').checked,
      transparent: $('exp-img-transparent').checked,
    });
  });
  $('btn-exp-pdf').addEventListener('click', () => {
    $('modal-export').close();
    runExport('pdf', {
      paper: $('exp-pdf-paper').value,
      margin: $('exp-pdf-margin').value.trim(),
      pageRanges: $('exp-pdf-ranges').value.trim(),
      landscape: $('exp-pdf-landscape').checked,
      printBackground: $('exp-pdf-bg').checked,
      headerFooter: $('exp-pdf-hf').checked,
      taggedPdf: $('exp-pdf-tagged').checked,
    });
  });
  for (const btn of document.querySelectorAll('[data-export-format]')) {
    btn.addEventListener('click', () => {
      $('modal-export').close();
      runExport(btn.dataset.exportFormat, {});
    });
  }
  $('btn-copy-cli').addEventListener('click', () => copyText(state.activeResult?.commands?.cli || ''));
  $('btn-copy-curl').addEventListener('click', () => copyText(state.activeResult?.commands?.curl || ''));

  // Settings modal
  $('btn-settings').addEventListener('click', () => { populateSettingsForm(); $('modal-settings').showModal(); });
  $('btn-save-settings').addEventListener('click', () => {
    $('modal-settings').close();
    updateOptions(readSettingsForm(), { rerun: false });
    toast('Settings saved for active tab');
  });
  $('btn-save-reload-settings').addEventListener('click', () => {
    $('modal-settings').close();
    updateOptions(readSettingsForm(), { rerun: true });
  });

  // Close buttons for all modals
  for (const btn of document.querySelectorAll('[data-close-modal]')) {
    btn.addEventListener('click', () => $(btn.dataset.closeModal)?.close());
  }

  // JS dialog modal (CDP mode)
  $('js-dialog-ok').addEventListener('click', () => {
    const d = state.pendingDialog;
    $('modal-dialog').close();
    if (!d) return;
    api(`/api/tabs/${d.tabId}/input`, { method: 'POST', body: { kind: 'dialog', accept: true, promptText: $('js-dialog-input').value } }).catch(() => {});
    state.pendingDialog = null;
  });
  $('js-dialog-cancel').addEventListener('click', () => {
    const d = state.pendingDialog;
    $('modal-dialog').close();
    if (!d) return;
    api(`/api/tabs/${d.tabId}/input`, { method: 'POST', body: { kind: 'dialog', accept: false } }).catch(() => {});
    state.pendingDialog = null;
  });

  // Resizable inspector drawer
  const resizer = $('drawer-resizer');
  const drawer = $('inspector-drawer');
  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    resizer.classList.add('is-dragging');
    resizer.setPointerCapture(e.pointerId);
    const onMove = (ev) => {
      const w = Math.min(window.innerWidth * 0.72, Math.max(280, window.innerWidth - ev.clientX));
      drawer.style.width = `${Math.round(w)}px`;
      updateViewportSizing();
    };
    const onUp = () => {
      resizer.classList.remove('is-dragging');
      resizer.removeEventListener('pointermove', onMove);
      resizer.removeEventListener('pointerup', onUp);
    };
    resizer.addEventListener('pointermove', onMove);
    resizer.addEventListener('pointerup', onUp);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i')) {
      e.preventDefault();
      $('btn-toggle-drawer').click();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      $('url-input').focus();
      $('url-input').select();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
      e.preventDefault();
      createTab({ activate: true });
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      if (state.activeTabId) closeTab(state.activeTabId);
    } else if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') || e.key === 'F5') {
      e.preventDefault();
      reload();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      $('btn-export').click();
    } else if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      goHistory('back');
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      goHistory('forward');
    }
  });

  window.addEventListener('resize', () => { updateViewportSizing(); });
  wireCdpInput();
}

async function boot() {
  initTheme();
  wireEvents();
  try {
    state.status = await api('/api/status');
    $('engine-pill-text').textContent = state.status.engine.label;
    connectEvents();

    if (state.status.tabs.length === 0) {
      await createTab({ activate: true });
    } else {
      state.tabs = state.status.tabs;
      state.activeTabId = state.status.activeTabId || state.tabs[0].id;
      renderChrome();
      renderViewport();
      renderInspectorView();
    }

    if (state.status.initialUrl) {
      await navigate({ url: state.status.initialUrl });
    }
  } catch (err) {
    showBanner(`Failed to connect to Blood Browser GUI backend: ${err.message}`);
  }
}

boot();
