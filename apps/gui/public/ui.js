// Safe DOM helpers — never inject untrusted page HTML via innerHTML.
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) {
      node.setAttribute(k, '');
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === undefined || child === null || child === false) continue;
    node.append(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function safeHref(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {}
  return null;
}

export function makeCodeWindow(title, text, onCopy) {
  const head = el('div', { class: 'code-window-head' }, [
    el('span', {}, [
      el('span', { class: 'code-dots', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i')]),
      title,
    ]),
    el('button', {
      class: 'pill-btn pill-xs code-copy-btn',
      type: 'button',
      text: 'Copy',
      onClick: () => onCopy(text),
    }),
  ]);
  const pre = el('pre', { class: 'code-pre', text: text || '' });
  return el('div', { class: 'code-window' }, [head, pre]);
}

// Render simple Markdown safely using textContent and DOM nodes (no innerHTML).
export function renderMarkdownSafe(md, onOpenUrl) {
  const root = el('div', { class: 'md-preview' });
  const lines = String(md || '').split(/\r?\n/);
  let i = 0;

  const appendInline = (parent, text) => {
    const re = /(`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*)/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) parent.append(document.createTextNode(text.slice(last, m.index)));
      if (m[1].startsWith('`')) {
        parent.append(el('code', { text: m[1].slice(1, -1) }));
      } else if (m[2] && m[3]) {
        const href = safeHref(m[3]);
        if (href) {
          parent.append(el('a', {
            href,
            text: m[2],
            title: href,
            onClick: (ev) => {
              ev.preventDefault();
              onOpenUrl(href, ev.ctrlKey || ev.metaKey);
            },
          }));
        } else {
          parent.append(document.createTextNode(m[2]));
        }
      } else if (m[4]) {
        parent.append(document.createTextNode(m[4]));
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
  };

  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line.trim())) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      root.append(el('pre', {}, [el('code', { text: codeLines.join('\n') })]));
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      const tag = `h${h[1].length}`;
      const node = el(tag);
      appendInline(node, h[2]);
      root.append(node);
      i += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const bq = el('blockquote');
      appendInline(bq, line.replace(/^>\s?/, ''));
      root.append(bq);
      i += 1;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const ul = el('ul');
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const li = el('li');
        appendInline(li, lines[i].replace(/^\s*[-*+]\s+/, ''));
        ul.append(li);
        i += 1;
      }
      root.append(ul);
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const p = el('p');
    const para = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>\s?|\s*[-*+]\s+)/.test(lines[i])) {
      para.push(lines[i]);
      i += 1;
    }
    appendInline(p, para.join(' '));
    root.append(p);
  }
  return root;
}

export const HTML_TEMPLATES = {
  form: `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Blood Browser Action Demo</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 680px; margin: 40px auto; padding: 0 20px; color: #111; }
    h1 { color: #dc1f3a; font-weight: 400; }
    .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; }
    label { display: block; margin-top: 12px; font-size: 13px; color: #4d4d4d; }
    input[type=text], select { box-sizing: border-box; width: 100%; padding: 8px 10px; margin-top: 4px; border: 1px solid #d1d5db; border-radius: 8px; }
    button { margin-top: 16px; background: #000; color: #fff; border: 0; border-radius: 999px; padding: 9px 18px; cursor: pointer; }
    #out { margin-top: 16px; padding: 12px; border-radius: 8px; background: #fce9eb; color: #000; }
  </style>
</head>
<body>
  <h1>Interactive Demo</h1>
  <p>Click inputs, choose an option, toggle the checkbox, and press Apply.</p>
  <div class="card">
    <label>Name <input id="name" type="text" placeholder="Ada Lovelace"></label>
    <label>Mode
      <select id="mode">
        <option value="scrape">Scrape</option>
        <option value="crawl">Crawl</option>
        <option value="pdf">PDF Export</option>
      </select>
    </label>
    <label><input id="agree" type="checkbox"> Include timings</label>
    <button id="apply" type="button" onclick="update()">Apply</button>
    <div id="out">Waiting for input…</div>
  </div>
  <script>
    function update() {
      const name = document.querySelector('#name').value || 'Guest';
      const mode = document.querySelector('#mode').value;
      const agree = document.querySelector('#agree').checked;
      document.querySelector('#out').textContent = name + ' selected ' + mode + (agree ? ' (with timings)' : '');
    }
  </script>
</body>
</html>`,

  table: `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Benchmarks Snapshot</title>
  <meta name="description" content="Sample table and links document for Blood Browser inspection.">
  <style>
    body { font-family: Arial, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; }
    h1 { font-weight: 400; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border-bottom: 1px solid #e5e7eb; padding: 10px 8px; text-align: left; }
    th { background: #fce9eb; font-weight: 400; }
    a { color: #dc1f3a; }
  </style>
</head>
<body>
  <h1>Blood Browser Benchmarks</h1>
  <p>Inspect this page in the <strong>Tables</strong>, <strong>Links</strong>, <strong>Markdown</strong>, and <strong>Extract</strong> tabs.</p>
  <table>
    <thead><tr><th>Metric</th><th>Blood Browser</th><th>Headless Chromium</th></tr></thead>
    <tbody>
      <tr><td>Memory (933 pages)</td><td>29 MB</td><td>1,011 MB</td></tr>
      <tr><td>Crawl time</td><td>3.8 s</td><td>14.5 s</td></tr>
      <tr><td>Disk size</td><td>26 MB</td><td>273 MB</td></tr>
    </tbody>
  </table>
  <p>Learn more at <a href="https://example.com">Example.com</a> or <a href="https://github.com/context-dot-dev/blood-browser">GitHub</a>.</p>
</body>
</html>`,

  article: `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Why Write a Browser From Scratch</title>
  <meta name="description" content="A lightweight browser built for scraping and AI agents.">
  <style>
    body { font-family: Georgia, serif; max-width: 660px; margin: 48px auto; padding: 0 24px; line-height: 1.65; color: #191919; }
    h1 { font-family: Arial, sans-serif; font-weight: 400; font-size: 32px; letter-spacing: -0.02em; }
    .lead { color: #dc1f3a; font-family: Arial, sans-serif; }
    blockquote { border-left: 3px solid #dc1f3a; padding-left: 14px; color: #4d4d4d; margin: 20px 0; }
  </style>
</head>
<body>
  <p class="lead">Essay</p>
  <main>
    <article>
      <h1>One 26 MB file, no Chromium inside</h1>
      <p>Traditional automation stacks ship a full desktop browser just to fetch DOM markup, take a screenshot, or turn documentation into Markdown.</p>
      <blockquote>Pages hold no authority. All sockets, files, and policies live outside the rendering engine.</blockquote>
      <p>With flat arenas, lazy layout, and a single native executable, crawling stays small and fast.</p>
    </article>
  </main>
</body>
</html>`,
};
