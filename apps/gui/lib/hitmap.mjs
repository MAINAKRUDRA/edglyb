// Read-only in-page probe evaluated during CLI `render --outputs ...,data`
// to power interactive clicking, typing, selecting, and element inspection
// without mutating the page DOM or relying on Chromium.
export const HITMAP_SCRIPT = `(() => {
  const MAX_ITEMS = 300;
  const vw = window.innerWidth || document.documentElement?.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement?.clientHeight || 720;
  const sx = Math.round(window.scrollX || document.documentElement?.scrollLeft || 0);
  const sy = Math.round(window.scrollY || document.documentElement?.scrollTop || 0);
  const docW = Math.max(document.documentElement?.scrollWidth || 0, document.body?.scrollWidth || 0, vw);
  const docH = Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0, vh);

  const esc = (s) => {
    const str = String(s || '');
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(str);
    return str.replace(/[^a-zA-Z0-9_-]/g, (ch) => '\\\\' + ch);
  };

  const unique = (sel) => {
    try {
      return document.querySelectorAll(sel).length === 1;
    } catch {
      return false;
    }
  };

  const buildSelector = (el) => {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) {
      const idSel = '#' + esc(el.id);
      if (unique(idSel)) return idSel;
    }
    const tag = el.tagName.toLowerCase();
    const nameAttr = el.getAttribute && el.getAttribute('name');
    if (nameAttr && ['input', 'textarea', 'select', 'button'].includes(tag)) {
      const s = tag + '[name="' + String(nameAttr).replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"') + '"]';
      if (unique(s)) return s;
    }
    const testId = el.getAttribute && (el.getAttribute('data-testid') || el.getAttribute('data-test'));
    if (testId) {
      const attr = el.hasAttribute('data-testid') ? 'data-testid' : 'data-test';
      const s = '[' + attr + '="' + String(testId).replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"') + '"]';
      if (unique(s)) return s;
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 12) {
      const t = cur.tagName.toLowerCase();
      if (cur.id) {
        const s = '#' + esc(cur.id);
        parts.unshift(s);
        const full = parts.join(' > ');
        if (unique(full)) return full;
        break;
      }
      if (t === 'html' || t === 'body') {
        parts.unshift(t);
        break;
      }
      let idx = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) idx += 1;
        sib = sib.previousElementSibling;
      }
      let sameTag = idx > 1;
      if (!sameTag) {
        let next = cur.nextElementSibling;
        while (next) {
          if (next.tagName === cur.tagName) { sameTag = true; break; }
          next = next.nextElementSibling;
        }
      }
      parts.unshift(sameTag ? t + ':nth-of-type(' + idx + ')' : t);
      const full = parts.join(' > ');
      if (unique(full)) return full;
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(' > ');
  };

  const query = [
    'a[href]',
    'button',
    'input:not([type="hidden"])',
    'textarea',
    'select',
    'summary',
    '[role="button"]',
    '[role="link"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="tab"]',
    '[onclick]',
  ].join(',');

  let nodes = [];
  try { nodes = Array.from(document.querySelectorAll(query)); } catch { nodes = []; }

  const interactive = [];
  for (let i = 0; i < nodes.length && interactive.length < MAX_ITEMS; i += 1) {
    const el = nodes[i];
    const r = el.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2) continue;
    // Skip elements fully outside the viewport.
    if (r.bottom < -2 || r.right < -2 || r.top > vh + 2 || r.left > vw + 2) continue;
    let st = null;
    try { st = getComputedStyle(el); } catch { st = null; }
    if (st && (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0)) continue;

    const tag = el.tagName.toLowerCase();
    const type = tag === 'input' ? String(el.type || 'text').toLowerCase() : (el.getAttribute('type') || '').toLowerCase();
    let href = '';
    if (tag === 'a') {
      try { href = el.href || el.getAttribute('href') || ''; } catch { href = el.getAttribute('href') || ''; }
    }
    const rawText = (el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('value') || '').replace(/\\s+/g, ' ').trim();
    const item = {
      tag,
      type,
      role: (el.getAttribute('role') || '').toLowerCase(),
      text: rawText.slice(0, 120),
      href: href.slice(0, 600),
      target: (el.getAttribute('target') || '').toLowerCase(),
      name: (el.getAttribute('name') || '').slice(0, 80),
      placeholder: (el.getAttribute('placeholder') || '').slice(0, 120),
      disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
      selector: buildSelector(el),
      rect: {
        x: Math.round(r.left * 10) / 10,
        y: Math.round(r.top * 10) / 10,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
      },
    };
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      item.value = type === 'password' ? '' : String(el.value ?? '').slice(0, 500);
      if (type === 'checkbox' || type === 'radio') item.checked = Boolean(el.checked);
    }
    if (tag === 'select') {
      const opts = [];
      const list = el.options || [];
      for (let j = 0; j < list.length && j < 80; j += 1) {
        const o = list[j];
        opts.push({
          value: String(o.value ?? ''),
          label: String(o.text ?? o.label ?? o.value ?? '').slice(0, 120),
          selected: Boolean(o.selected),
          disabled: Boolean(o.disabled),
        });
      }
      item.options = opts;
    }
    interactive.push(item);
  }

  let favicon = '';
  try {
    const icon = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"]');
    if (icon) favicon = icon.href || '';
  } catch {}

  return {
    url: location.href,
    title: document.title || '',
    readyState: document.readyState || 'complete',
    viewport: { w: vw, h: vh },
    scroll: { x: sx, y: sy },
    docSize: { w: docW, h: docH },
    favicon,
    interactive,
  };
})()`;

const VALID_WAIT_UNTIL = new Set(['settled', 'load', 'domcontentloaded', 'networkidle0', 'networkidle2']);
const VALID_ANIMATIONS = new Set(['run', 'finish', 'freeze']);
const VALID_BLOCKS = new Set(['image', 'font', 'style', 'script', 'media']);

export function sanitizePageOptions(input = {}, fallback = {}) {
  const clampInt = (val, min, max, def) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const clampFloat = (val, min, max, def) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };

  const vp = input.viewport || fallback.viewport || { width: 1280, height: 720 };
  const width = clampInt(vp.width ?? input.width, 200, 4096, 1280);
  const height = clampInt(vp.height ?? input.height, 200, 4096, 720);
  const scale = clampFloat(input.scale ?? fallback.scale, 0.25, 4, 1);

  const waitUntil = VALID_WAIT_UNTIL.has(input.waitUntil)
    ? input.waitUntil
    : (VALID_WAIT_UNTIL.has(fallback.waitUntil) ? fallback.waitUntil : 'settled');

  const animations = VALID_ANIMATIONS.has(input.animations)
    ? input.animations
    : (VALID_ANIMATIONS.has(fallback.animations) ? fallback.animations : 'finish');

  const blockRaw = Array.isArray(input.block) ? input.block : (Array.isArray(fallback.block) ? fallback.block : []);
  const block = [...new Set(blockRaw.map((b) => String(b).toLowerCase()).filter((b) => VALID_BLOCKS.has(b)))];

  const headers = {};
  const rawHeaders = input.headers && typeof input.headers === 'object' ? input.headers : (fallback.headers || {});
  for (const [k, v] of Object.entries(rawHeaders)) {
    const name = String(k || '').trim();
    const val = String(v ?? '').replace(/[\r\n]/g, '');
    if (name && val !== '' && /^[A-Za-z0-9-]+$/.test(name)) headers[name] = val;
  }

  return {
    viewport: { width, height },
    scale,
    dark: Boolean(input.dark ?? fallback.dark ?? false),
    javascript: (input.javascript ?? fallback.javascript ?? true) !== false,
    waitUntil,
    waitFor: String(input.waitFor ?? fallback.waitFor ?? '').trim().slice(0, 500),
    waitFunction: String(input.waitFunction ?? fallback.waitFunction ?? '').trim().slice(0, 4000),
    delayMs: clampInt(input.delayMs ?? fallback.delayMs, 0, 60000, 0),
    advanceMs: clampInt(input.advanceMs ?? fallback.advanceMs, 0, 60000, 0),
    settleMs: clampInt(input.settleMs ?? fallback.settleMs, 1, 60000, 5000),
    timeoutMs: clampInt(input.timeoutMs ?? fallback.timeoutMs, 500, 300000, 30000),
    animations,
    block,
    userAgent: String(input.userAgent ?? fallback.userAgent ?? '').replace(/[\r\n]/g, '').slice(0, 500),
    language: String(input.language ?? fallback.language ?? '').replace(/[\r\n]/g, '').slice(0, 120),
    proxy: String(input.proxy ?? fallback.proxy ?? '').trim().slice(0, 500),
    noProxy: String(input.noProxy ?? fallback.noProxy ?? '').trim().slice(0, 500),
    insecure: Boolean(input.insecure ?? fallback.insecure ?? false),
    headers,
    clockMs: input.clockMs === '' || input.clockMs == null ? '' : String(clampInt(input.clockMs, 0, 8e15, 0)),
    seed: String(input.seed ?? fallback.seed ?? '').slice(0, 200),
    timezone: String(input.timezone ?? fallback.timezone ?? '').slice(0, 80),
    noLinks: Boolean(input.noLinks ?? fallback.noLinks ?? false),
    noImages: Boolean(input.noImages ?? fallback.noImages ?? false),
    mainOnly: Boolean(input.mainOnly ?? fallback.mainOnly ?? false),
    preferMarkdown: Boolean(input.preferMarkdown ?? fallback.preferMarkdown ?? false),
  };
}

export function sanitizeActions(actions) {
  if (!Array.isArray(actions)) return [];
  const allowedKeys = new Set([
    'click', 'type', 'fill', 'press', 'select', 'check', 'hover',
    'scroll', 'wait_for', 'wait-for', 'wait_function', 'delay_ms', 'evaluate',
    'text', 'value', 'checked',
  ]);
  const out = [];
  for (const raw of actions.slice(0, 1000)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const clean = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!allowedKeys.has(k)) continue;
      if (k === 'scroll' && v && typeof v === 'object') {
        const s = {
          x: Number.isFinite(Number(v.x)) ? Math.round(Number(v.x)) : 0,
          y: Number.isFinite(Number(v.y)) ? Math.round(Number(v.y)) : 0,
        };
        if (v.selector) s.selector = String(v.selector);
        clean.scroll = s;
      } else {
        clean[k] = v;
      }
    }
    if (Object.keys(clean).length > 0) out.push(clean);
  }
  return out;
}

export function buildCliArgs({ command = 'render', url = '', html = '', options = {}, actions = [], extraArgs = [], forPreview = false } = {}) {
  const args = [command];

  if (options.viewport) {
    args.push('--viewport', `${options.viewport.width}x${options.viewport.height}`);
  }
  if (options.scale && options.scale !== 1) args.push('--scale', String(options.scale));
  if (options.dark) args.push('--dark');
  if (options.javascript === false) args.push('--no-javascript');
  if (options.waitUntil && options.waitUntil !== 'settled') args.push('--wait-until', options.waitUntil);
  if (options.waitFor) args.push('--wait-for', options.waitFor);
  if (options.waitFunction) args.push('--wait-function', options.waitFunction);
  if (options.delayMs > 0) args.push('--delay-ms', String(options.delayMs));
  if (options.advanceMs > 0) args.push('--advance-ms', String(options.advanceMs));
  if (options.settleMs && options.settleMs !== 5000) args.push('--settle-ms', String(options.settleMs));
  if (options.timeoutMs && options.timeoutMs !== 30000) args.push('--timeout', String(options.timeoutMs));
  if (options.animations && options.animations !== 'finish') args.push('--animations', options.animations);
  if (options.userAgent) args.push('--user-agent', options.userAgent);
  if (options.language) args.push('--language', options.language);
  if (options.proxy) args.push('--proxy', options.proxy);
  if (options.noProxy) args.push('--no-proxy', options.noProxy);
  if (options.insecure) args.push('--insecure');
  if (options.clockMs !== '' && options.clockMs != null) args.push('--clock-ms', String(options.clockMs));
  if (options.seed) args.push('--seed', options.seed);
  if (options.timezone) args.push('--timezone', options.timezone);

  if (Array.isArray(options.block)) {
    for (const b of options.block) args.push('--block', b);
  }
  if (options.headers && typeof options.headers === 'object') {
    for (const [k, v] of Object.entries(options.headers)) {
      args.push('-H', `${k}: ${v}`);
    }
  }
  if (command === 'markdown' || command === 'render') {
    if (options.noLinks) args.push('--no-links');
    if (options.noImages) args.push('--no-images');
    if (options.mainOnly) args.push('--main-only');
  }
  if (command === 'markdown' && options.preferMarkdown) {
    args.push('--prefer-markdown');
  }

  args.push(...extraArgs);

  if (actions.length > 0 && forPreview) {
    args.push('--actions', JSON.stringify(actions));
  }
  if (html) {
    args.push('--html', html);
  }
  if (url && url !== 'about:blank') {
    args.push(url);
  }
  return args;
}

function shellQuote(value) {
  const s = String(value);
  if (/^[a-zA-Z0-9_./:=,@+-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, "'\\''")}'`;
}

export function formatCliPreview({ command = 'render', url = '', html = '', options = {}, actions = [] }) {
  const extra = command === 'render' ? ['--outputs', 'screenshot,markdown,html,text', '--timings', '--json'] : [];
  const args = buildCliArgs({ command, url, html, options, actions, extraArgs: extra, forPreview: true });
  return `blood-browser ${args.map(shellQuote).join(' ')}`;
}

export function formatCurlPreview({ command = 'render', url = '', html = '', options = {}, actions = [] }) {
  const payload = {
    url: url && url !== 'about:blank' ? url : undefined,
    html: html || undefined,
    viewport: options.viewport,
    scale: options.scale !== 1 ? options.scale : undefined,
    dark: options.dark || undefined,
    javascript: options.javascript === false ? false : undefined,
    wait_until: options.waitUntil !== 'settled' ? options.waitUntil : undefined,
    wait_for: options.waitFor || undefined,
    wait_function: options.waitFunction || undefined,
    delay_ms: options.delayMs > 0 ? options.delayMs : undefined,
    settle_ms: options.settleMs !== 5000 ? options.settleMs : undefined,
    timeout_ms: options.timeoutMs !== 30000 ? options.timeoutMs : undefined,
    block: options.block?.length ? options.block : undefined,
    actions: actions.length ? actions : undefined,
    outputs: command === 'render' ? ['screenshot', 'markdown', 'html', 'text'] : undefined,
    timings: true,
  };
  const body = JSON.stringify(payload, null, 2);
  return `curl -fsS http://127.0.0.1:9222/v1/${command} \\\n  -H 'Content-Type: application/json' \\\n  -d '${body.replace(/'/g, "'\\''")}'`;
}
