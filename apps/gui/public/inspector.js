import { clear, el, makeCodeWindow, renderMarkdownSafe, safeHref } from './ui.js';

export function renderInspector({ container, panel, state, handlers }) {
  clear(container);
  const res = state.activeResult;
  const tab = state.getActiveTab();
  const isCdp = state.status?.engine?.mode === 'cdp';

  if (panel === 'timings') {
    renderTimingsPanel(container, res, state, handlers);
    return;
  }

  if (panel === 'network') {
    renderNetworkPanel(container, res, state, isCdp, handlers);
    return;
  }

  if (panel === 'console') {
    renderConsolePanel(container, res, state, isCdp, handlers);
    return;
  }

  if (panel === 'actions') {
    renderActionsPanel(container, res, tab, state, isCdp, handlers);
    return;
  }

  if (!res) {
    container.append(el('div', { class: 'panel-empty', text: 'Load a URL or HTML document to inspect its output.' }));
    return;
  }

  switch (panel) {
    case 'markdown':
      renderMarkdownPanel(container, res, state, handlers);
      break;
    case 'html':
      renderHtmlPanel(container, res, state, handlers);
      break;
    case 'text':
      renderTextPanel(container, res, state, handlers);
      break;
    case 'links':
      renderLinksPanel(container, state, handlers);
      break;
    case 'metadata':
      renderMetadataPanel(container, state, handlers);
      break;
    case 'tables':
      renderTablesPanel(container, state, handlers);
      break;
    case 'extract':
      renderExtractPanel(container, state, handlers);
      break;
    default:
      break;
  }
}

function renderMarkdownPanel(container, res, state, handlers) {
  const mode = state.ui.mdView;
  const toolbar = el('div', { class: 'panel-toolbar' }, [
    el('button', {
      class: `pill-btn pill-sm ${mode === 'preview' ? 'pill-primary' : 'pill-outline'}`,
      type: 'button',
      text: 'Preview',
      onClick: () => { state.ui.mdView = 'preview'; handlers.rerenderInspector(); },
    }),
    el('button', {
      class: `pill-btn pill-sm ${mode === 'raw' ? 'pill-primary' : 'pill-outline'}`,
      type: 'button',
      text: 'Raw',
      onClick: () => { state.ui.mdView = 'raw'; handlers.rerenderInspector(); },
    }),
    el('label', { class: 'check-label' }, [
      el('input', {
        type: 'checkbox',
        checked: state.ui.mdMainOnly,
        onChange: (e) => { state.ui.mdMainOnly = e.target.checked; handlers.inspect('markdown', { mainOnly: state.ui.mdMainOnly, noLinks: state.ui.mdNoLinks, noImages: state.ui.mdNoImages }); },
      }),
      'Main only',
    ]),
    el('label', { class: 'check-label' }, [
      el('input', {
        type: 'checkbox',
        checked: state.ui.mdNoLinks,
        onChange: (e) => { state.ui.mdNoLinks = e.target.checked; handlers.inspect('markdown', { mainOnly: state.ui.mdMainOnly, noLinks: state.ui.mdNoLinks, noImages: state.ui.mdNoImages }); },
      }),
      'No links',
    ]),
    el('label', { class: 'check-label' }, [
      el('input', {
        type: 'checkbox',
        checked: state.ui.mdNoImages,
        onChange: (e) => { state.ui.mdNoImages = e.target.checked; handlers.inspect('markdown', { mainOnly: state.ui.mdMainOnly, noLinks: state.ui.mdNoLinks, noImages: state.ui.mdNoImages }); },
      }),
      'No images',
    ]),
  ]);

  const md = state.inspectCache.markdown ?? res.markdown ?? '';
  container.append(toolbar);
  if (!md) {
    container.append(el('button', {
      class: 'pill-btn pill-secondary pill-sm',
      type: 'button',
      text: 'Extract Markdown',
      onClick: () => handlers.inspect('markdown', { mainOnly: state.ui.mdMainOnly, noLinks: state.ui.mdNoLinks, noImages: state.ui.mdNoImages }),
    }));
    return;
  }

  if (mode === 'raw') {
    container.append(makeCodeWindow('markdown', md, handlers.copy));
  } else {
    container.append(renderMarkdownSafe(md, handlers.openUrl));
  }
}

function renderHtmlPanel(container, res, state, handlers) {
  const selInput = el('input', {
    class: 'filter-input mono',
    type: 'text',
    placeholder: 'Optional CSS selector (e.g. main)',
    value: state.ui.htmlSelector || '',
  });
  const toolbar = el('div', { class: 'panel-toolbar' }, [
    selInput,
    el('button', {
      class: 'pill-btn pill-primary pill-sm',
      type: 'button',
      text: 'Filter',
      onClick: () => {
        state.ui.htmlSelector = selInput.value.trim();
        handlers.inspect('html', { selector: state.ui.htmlSelector });
      },
    }),
    el('button', {
      class: 'pill-btn pill-outline pill-sm',
      type: 'button',
      text: 'Download',
      onClick: () => handlers.exportFile('html', { selector: selInput.value.trim() }),
    }),
  ]);
  const html = state.inspectCache.html ?? res.html ?? '';
  container.append(toolbar, makeCodeWindow('post-js html', html, handlers.copy));
}

function renderTextPanel(container, res, state, handlers) {
  const selInput = el('input', {
    class: 'filter-input mono',
    type: 'text',
    placeholder: 'Optional CSS selector',
    value: state.ui.textSelector || '',
  });
  const toolbar = el('div', { class: 'panel-toolbar' }, [
    selInput,
    el('label', { class: 'check-label' }, [
      el('input', {
        type: 'checkbox',
        checked: state.ui.textMainOnly,
        onChange: (e) => {
          state.ui.textMainOnly = e.target.checked;
          handlers.inspect('text', { selector: selInput.value.trim(), mainOnly: state.ui.textMainOnly });
        },
      }),
      'Main only',
    ]),
    el('button', {
      class: 'pill-btn pill-primary pill-sm',
      type: 'button',
      text: 'Apply',
      onClick: () => {
        state.ui.textSelector = selInput.value.trim();
        handlers.inspect('text', { selector: state.ui.textSelector, mainOnly: state.ui.textMainOnly });
      },
    }),
  ]);
  const text = state.inspectCache.text ?? res.text ?? '';
  container.append(toolbar, makeCodeWindow('plain text', text, handlers.copy));
}

function renderLinksPanel(container, state, handlers) {
  const links = state.inspectCache.links;
  const resultsWrap = el('div');

  const drawResults = () => {
    clear(resultsWrap);
    if (!Array.isArray(links)) {
      resultsWrap.append(el('div', { class: 'panel-empty', text: 'Click “Load Links” to extract every link from this page.' }));
      return;
    }

    const q = (state.ui.linksFilter || '').toLowerCase();
    const filtered = links.filter((l) => !q || String(l.url || '').toLowerCase().includes(q) || String(l.text || '').toLowerCase().includes(q));
    resultsWrap.append(el('div', { class: 'mono-dim', text: `${filtered.length} of ${links.length} links` }));

    const tbody = el('tbody');
    for (const item of filtered.slice(0, 300)) {
      const href = safeHref(item.url);
      const linkCell = href
        ? el('button', {
            class: 'data-link',
            type: 'button',
            text: item.url,
            title: 'Click to open, Ctrl+Click for new tab',
            onClick: (ev) => handlers.openUrl(href, ev.ctrlKey || ev.metaKey),
          })
        : el('span', { class: 'mono-dim', text: item.url || '' });

      tbody.append(el('tr', {}, [
        el('td', { text: item.text || '—' }),
        el('td', {}, [linkCell]),
        el('td', { text: item.internal ? 'internal' : 'external' }),
      ]));
    }
    resultsWrap.append(el('div', { class: 'data-table-wrap' }, [
      el('table', { class: 'data-table' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: 'Text' }), el('th', { text: 'URL' }), el('th', { text: 'Scope' })])]),
        tbody,
      ]),
    ]));
  };

  const filterInput = el('input', {
    class: 'filter-input',
    type: 'text',
    placeholder: 'Filter links by text or URL…',
    value: state.ui.linksFilter || '',
    onInput: (e) => { state.ui.linksFilter = e.target.value; drawResults(); },
  });
  const toolbar = el('div', { class: 'panel-toolbar' }, [
    filterInput,
    el('button', {
      class: 'pill-btn pill-secondary pill-sm',
      type: 'button',
      text: links ? 'Refresh' : 'Load Links',
      onClick: () => handlers.inspect('links', {}),
    }),
  ]);
  container.append(toolbar, resultsWrap);
  drawResults();
}

function renderMetadataPanel(container, state, handlers) {
  const meta = state.inspectCache.metadata;
  container.append(el('div', { class: 'panel-toolbar' }, [
    el('button', {
      class: 'pill-btn pill-secondary pill-sm',
      type: 'button',
      text: meta ? 'Refresh Metadata' : 'Load Metadata',
      onClick: () => handlers.inspect('metadata', {}),
    }),
  ]));
  if (!meta) {
    container.append(el('div', { class: 'panel-empty', text: 'Extract title, Open Graph, Twitter cards, JSON-LD, icons, and feeds.' }));
    return;
  }

  const kv = el('div', { class: 'kv-grid' });
  const coreKeys = ['title', 'description', 'canonical', 'language', 'author', 'published', 'modified', 'robots'];
  for (const k of coreKeys) {
    if (meta[k]) {
      kv.append(el('div', { class: 'kv-k', text: k }), el('div', { class: 'kv-v', text: meta[k] }));
    }
  }
  container.append(kv, makeCodeWindow('metadata json', JSON.stringify(meta, null, 2), handlers.copy));
}

function renderTablesPanel(container, state, handlers) {
  const fmt = state.ui.tablesFormat || 'json';
  const result = state.inspectCache.tables;
  container.append(el('div', { class: 'panel-toolbar' }, [
    el('button', {
      class: `pill-btn pill-sm ${fmt === 'json' ? 'pill-primary' : 'pill-outline'}`,
      type: 'button',
      text: 'JSON',
      onClick: () => { state.ui.tablesFormat = 'json'; handlers.inspect('tables', { format: 'json' }); },
    }),
    el('button', {
      class: `pill-btn pill-sm ${fmt === 'csv' ? 'pill-primary' : 'pill-outline'}`,
      type: 'button',
      text: 'CSV',
      onClick: () => { state.ui.tablesFormat = 'csv'; handlers.inspect('tables', { format: 'csv' }); },
    }),
    el('button', {
      class: 'pill-btn pill-secondary pill-sm',
      type: 'button',
      text: 'Extract Tables',
      onClick: () => handlers.inspect('tables', { format: fmt }),
    }),
  ]));

  if (!result) {
    container.append(el('div', { class: 'panel-empty', text: 'Run table extraction to view structured HTML tables as JSON or CSV.' }));
    return;
  }

  if (fmt === 'csv' || typeof result === 'string') {
    container.append(makeCodeWindow('tables.csv', String(result), handlers.copy));
    return;
  }

  if (Array.isArray(result) && result.length > 0) {
    for (let idx = 0; idx < result.length; idx += 1) {
      const rows = result[idx];
      if (!Array.isArray(rows) || rows.length === 0) continue;
      container.append(el('div', { class: 'mono-dim', text: `Table ${idx + 1} (${rows.length} rows)` }));
      const tbody = el('tbody');
      for (const r of rows) {
        const tr = el('tr');
        for (const cell of Array.isArray(r) ? r : [r]) {
          tr.append(el('td', { text: String(cell ?? '') }));
        }
        tbody.append(tr);
      }
      container.append(el('div', { class: 'data-table-wrap' }, [el('table', { class: 'data-table' }, [tbody])]));
    }
  } else {
    container.append(el('div', { class: 'panel-empty', text: 'No HTML tables found on this page.' }));
  }
  container.append(makeCodeWindow('tables.json', JSON.stringify(result, null, 2), handlers.copy));
}

function renderExtractPanel(container, state, handlers) {
  const presets = [
    { label: 'Headings & intro', spec: '{\n  "title": "h1",\n  "intro": "p"\n}' },
    { label: 'Links', spec: '{\n  "links": { "selector": "a[href]", "all": true, "attr": "href" }\n}' },
    { label: 'Images', spec: '{\n  "images": { "selector": "img[src]", "all": true, "attr": "src" }\n}' },
  ];
  const textarea = el('textarea', {
    class: 'code-textarea',
    rows: 6,
    spellcheck: 'false',
    onInput: (e) => { state.ui.extractSpec = e.target.value; },
  });
  textarea.value = state.ui.extractSpec;

  const presetRow = el('div', { class: 'panel-toolbar' }, presets.map((p) =>
    el('button', {
      class: 'sample-pill',
      type: 'button',
      text: p.label,
      onClick: () => { state.ui.extractSpec = p.spec; textarea.value = p.spec; },
    }),
  ));

  container.append(
    el('div', { class: 'mono-dim', text: 'CSS selector JSON specification (--spec):' }),
    presetRow,
    textarea,
    el('div', { class: 'panel-toolbar' }, [
      el('button', {
        class: 'pill-btn pill-primary pill-sm',
        type: 'button',
        text: 'Run Extract',
        onClick: () => handlers.inspect('extract', { spec: textarea.value }),
      }),
    ]),
  );

  if (state.inspectCache.extract !== undefined) {
    const out = typeof state.inspectCache.extract === 'string'
      ? state.inspectCache.extract
      : JSON.stringify(state.inspectCache.extract, null, 2);
    container.append(makeCodeWindow('extract result', out, handlers.copy));
  }
}

function renderConsolePanel(container, res, state, isCdp, handlers) {
  const input = el('input', {
    class: 'text-input mono',
    type: 'text',
    placeholder: 'Evaluate JS expression (e.g. document.title)',
    value: state.ui.evalDraft || '',
    onInput: (e) => { state.ui.evalDraft = e.target.value; },
    onKeyDown: (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const expr = input.value.trim();
        if (!expr) return;
        state.ui.evalHistory.push(expr);
        state.ui.evalHistoryIdx = state.ui.evalHistory.length;
        state.ui.evalDraft = '';
        handlers.evalJs(expr);
      } else if (e.key === 'ArrowUp' && state.ui.evalHistory.length > 0) {
        e.preventDefault();
        state.ui.evalHistoryIdx = Math.max(0, state.ui.evalHistoryIdx - 1);
        input.value = state.ui.evalHistory[state.ui.evalHistoryIdx] || '';
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.ui.evalHistoryIdx = Math.min(state.ui.evalHistory.length, state.ui.evalHistoryIdx + 1);
        input.value = state.ui.evalHistory[state.ui.evalHistoryIdx] || '';
      }
    },
  });

  container.append(
    el('div', { class: 'panel-toolbar' }, [
      input,
      el('button', {
        class: 'pill-btn pill-primary pill-sm',
        type: 'button',
        text: 'Run',
        onClick: () => {
          const expr = input.value.trim();
          if (!expr) return;
          state.ui.evalHistory.push(expr);
          state.ui.evalHistoryIdx = state.ui.evalHistory.length;
          state.ui.evalDraft = '';
          handlers.evalJs(expr);
        },
      }),
      el('button', {
        class: 'pill-btn pill-outline pill-sm',
        type: 'button',
        text: 'Clear',
        onClick: () => { state.consoleEntries = []; handlers.rerenderInspector(); },
      }),
    ]),
  );

  const log = el('div', { class: 'console-log' });
  const entries = isCdp && res?.consoleLogs ? [...res.consoleLogs, ...state.consoleEntries] : state.consoleEntries;
  if (entries.length === 0) {
    log.append(el('div', { class: 'panel-empty', text: 'Run JavaScript in the current page context. Use ↑/↓ for history.' }));
  } else {
    for (const entry of entries.slice().reverse()) {
      log.append(el('div', { class: `console-entry ${entry.level === 'error' ? 'is-error' : ''}` }, [
        entry.expr ? el('div', { class: 'console-prompt', text: `> ${entry.expr}` }) : null,
        el('div', { text: entry.text }),
      ]));
    }
  }
  container.append(log);
}

function renderActionsPanel(container, res, tab, state, isCdp, handlers) {
  if (isCdp) {
    container.append(el('div', { class: 'panel-empty', text: 'In Live CDP mode, mouse and keyboard interactions are sent directly to the persistent page process.' }));
    if (res?.commands?.cli) container.append(makeCodeWindow('CLI equivalent', res.commands.cli, handlers.copy));
    return;
  }

  const actions = tab?.actions || res?.actions || [];
  const typeSel = el('select', { class: 'text-input mono' }, [
    'click', 'fill', 'type', 'press', 'select', 'check', 'hover', 'scroll', 'wait_for', 'wait_function', 'delay_ms', 'evaluate',
  ].map((t) => el('option', { value: t, text: t })));
  const arg1 = el('input', { class: 'text-input mono', type: 'text', placeholder: 'Selector / key / JS / ms' });
  const arg2 = el('input', { class: 'text-input mono', type: 'text', placeholder: 'Value / text (for fill, type, select)' });

  const addBtn = el('button', {
    class: 'pill-btn pill-primary pill-sm',
    type: 'button',
    text: 'Add & Run',
    onClick: () => {
      const kind = typeSel.value;
      const a = arg1.value.trim();
      const b = arg2.value;
      let step = null;
      if (kind === 'click' || kind === 'hover' || kind === 'wait_for' || kind === 'wait_function' || kind === 'press' || kind === 'evaluate') {
        if (!a) return;
        step = { [kind]: a };
      } else if (kind === 'delay_ms') {
        step = { delay_ms: Math.max(0, Number(a) || 100) };
      } else if (kind === 'scroll') {
        const y = Number(a) || 300;
        step = { scroll: { x: 0, y } };
      } else if (kind === 'fill' || kind === 'select') {
        if (!a) return;
        step = { [kind]: a, value: b };
      } else if (kind === 'type') {
        if (!a) return;
        step = { type: a, text: b };
      } else if (kind === 'check') {
        if (!a) return;
        step = { check: a, checked: b.toLowerCase() !== 'false' };
      }
      if (step) handlers.runActions([step]);
    },
  });

  container.append(
    el('div', { class: 'mono-dim', text: 'Record or append Blood Browser actions. Clicking the viewport automatically records steps here.' }),
    typeSel,
    arg1,
    arg2,
    el('div', { class: 'panel-toolbar' }, [
      addBtn,
      el('button', {
        class: 'pill-btn pill-outline pill-sm',
        type: 'button',
        text: 'Clear All',
        onClick: () => handlers.replaceActions([]),
      }),
    ]),
  );

  if (actions.length === 0) {
    container.append(el('div', { class: 'panel-empty', text: 'No actions recorded yet.' }));
  } else {
    actions.forEach((step, idx) => {
      container.append(el('div', { class: 'action-card' }, [
        el('span', { text: `${idx + 1}. ${JSON.stringify(step)}` }),
        el('button', {
          class: 'pill-btn pill-outline pill-xs',
          type: 'button',
          text: '×',
          title: 'Remove step and replay',
          onClick: () => {
            const next = actions.filter((_, i) => i !== idx);
            handlers.replaceActions(next);
          },
        }),
      ]));
    });
  }

  if (res?.commands?.cli) container.append(makeCodeWindow('CLI command', res.commands.cli, handlers.copy));
  if (res?.commands?.curl) container.append(makeCodeWindow('HTTP API curl', res.commands.curl, handlers.copy));
}

function renderNetworkPanel(container, res, state, isCdp, handlers) {
  if (!isCdp) {
    container.append(
      el('div', { class: 'panel-empty' }, [
        el('p', { text: 'Live request-by-request Network capture requires CDP mode (`blood-browser serve --cdp`).' }),
        el('p', { class: 'mono-dim', text: 'On Linux, macOS, or WSL, Blood Browser GUI enables Live CDP automatically. Open the Timings tab for stage timing breakdowns in CLI mode.' }),
        el('button', {
          class: 'pill-btn pill-secondary pill-sm',
          type: 'button',
          text: 'Open Timings',
          onClick: () => handlers.selectPanel('timings'),
        }),
      ]),
    );
    return;
  }

  const list = state.networkEntries || res?.network || [];
  if (list.length === 0) {
    container.append(el('div', { class: 'panel-empty', text: 'No network requests recorded for this tab yet.' }));
    return;
  }
  const tbody = el('tbody');
  for (const r of list.slice().reverse()) {
    tbody.append(el('tr', {}, [
      el('td', { class: 'mono-dim', text: r.method || 'GET' }),
      el('td', { class: 'mono-dim', text: r.error ? 'ERR' : (r.status ?? '…') }),
      el('td', { class: 'mono-dim', text: r.type || '' }),
      el('td', { class: 'mono-dim', text: r.size ? `${r.size} B` : '' }),
      el('td', { text: r.url }),
    ]));
  }
  container.append(el('div', { class: 'data-table-wrap' }, [
    el('table', { class: 'data-table' }, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'M' }), el('th', { text: 'Code' }), el('th', { text: 'Type' }), el('th', { text: 'Size' }), el('th', { text: 'URL' })])]),
      tbody,
    ]),
  ]));
}

function renderTimingsPanel(container, res, state) {
  const timings = res?.timings || {};
  const notes = res?.notes || [];
  const totalUs = Number(timings.total || 0);

  const cards = el('div', { class: 'stat-row' }, [
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: totalUs ? `${(totalUs / 1000).toFixed(1)}` : '—' }),
      el('span', { class: 'stat-cap', text: 'total ms' }),
    ]),
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: timings.layout ? `${(timings.layout / 1000).toFixed(1)}` : '—' }),
      el('span', { class: 'stat-cap', text: 'layout ms' }),
    ]),
    el('div', { class: 'stat-card' }, [
      el('span', { class: 'stat-num', text: timings.paint ? `${(timings.paint / 1000).toFixed(1)}` : '—' }),
      el('span', { class: 'stat-cap', text: 'paint ms' }),
    ]),
  ]);
  container.append(cards);

  if (notes.length > 0) {
    container.append(el('div', { class: 'console-entry is-error', text: `Notes: ${notes.join(' | ')}` }));
  }

  const stageKeys = ['parse', 'style', 'font index', 'layout', 'paint', 'encode', 'markdown', 'script', 'io start'];
  const maxVal = Math.max(1, ...stageKeys.map((k) => Number(timings[k] || 0)));
  if (totalUs > 0) {
    const bars = el('div', { class: 'timing-bars' });
    for (const k of stageKeys) {
      const v = Number(timings[k] || 0);
      if (!v) continue;
      const pct = Math.max(2, Math.round((v / maxVal) * 100));
      const fill = el('div', { class: 'timing-fill' });
      fill.style.width = `${pct}%`;
      bars.append(el('div', { class: 'timing-row' }, [
        el('span', { class: 'timing-name', text: k }),
        el('div', { class: 'timing-track' }, [fill]),
        el('span', { class: 'timing-val', text: `${(v / 1000).toFixed(2)} ms` }),
      ]));
    }
    container.append(bars);
  }

  const doctor = state.status?.binary?.doctor || '';
  if (doctor) {
    container.append(el('div', { class: 'code-window' }, [
      el('div', { class: 'code-window-head', text: 'blood-browser doctor' }),
      el('pre', { class: 'code-pre', text: `${state.status.binary.path}\n\n${doctor}` }),
    ]));
  }
}
