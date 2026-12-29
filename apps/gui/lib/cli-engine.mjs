import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  HITMAP_SCRIPT,
  buildCliArgs,
  formatCliPreview,
  formatCurlPreview,
  sanitizeActions,
  sanitizePageOptions,
} from './hitmap.mjs';
import { normalizeTargetUrl } from './security.mjs';

const EXIT_CODE_MEANING = {
  2: 'Invalid usage or unsupported option',
  3: 'I/O error',
  4: 'Load or policy error',
  5: 'Timed out',
  6: 'Render or worker error',
};

const MAX_STDOUT_BYTES = 64 * 1024 * 1024;
const WINDOWS_HTML_ARGV_LIMIT = 24000;

export class CliEngine {
  constructor({ binPath, probe, defaults = {}, allowFile = false }) {
    this.mode = 'cli';
    this.binPath = binPath;
    this.probe = probe;
    this.allowFile = allowFile;
    this.defaults = sanitizePageOptions(defaults);
    this.tempDir = mkdtempSync(join(tmpdir(), 'blood-browser-gui-'));
    this.tabs = new Map();
    this.activeTabId = null;
  }

  getInfo() {
    return {
      mode: 'cli',
      label: 'CLI Interactive',
      description: this.probe?.capabilities?.windowsExperimental
        ? 'Single-process native CLI mode with interactive action replay and cookie jars.'
        : 'Subprocess CLI mode with interactive action replay and cookie jars.',
      capabilities: {
        ...this.probe?.capabilities,
        liveScreencast: false,
        networkLog: false,
        consoleStream: false,
        actionReplay: true,
        cookieJar: true,
      },
    };
  }

  createTab({ url = '', html = '', options = {} } = {}) {
    const id = randomUUID();
    const tab = {
      id,
      title: 'New tab',
      url: '',
      html: '',
      favicon: '',
      options: sanitizePageOptions(options, this.defaults),
      history: [],
      historyIndex: -1,
      actions: [],
      scroll: { x: 0, y: 0 },
      cookieJarPath: join(this.tempDir, `jar-${id}.json`),
      lastResult: null,
      loading: false,
      activeChild: null,
      queue: Promise.resolve(),
      seq: 0,
    };
    this.tabs.set(id, tab);
    this.activeTabId = id;
    if (url || html) {
      tab.url = url;
      tab.html = html;
    }
    return this.serializeTabSummary(tab);
  }

  listTabs() {
    return [...this.tabs.values()].map((t) => this.serializeTabSummary(t));
  }

  requireTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) {
      const err = new Error(`Tab not found: ${tabId}`);
      err.status = 404;
      throw err;
    }
    return tab;
  }

  serializeTabSummary(tab) {
    return {
      id: tab.id,
      title: tab.title || tab.url || (tab.html ? 'HTML Document' : 'New tab'),
      url: tab.url,
      isHtml: Boolean(tab.html),
      favicon: tab.favicon || '',
      loading: tab.loading,
      canGoBack: tab.historyIndex > 0,
      canGoForward: tab.historyIndex >= 0 && tab.historyIndex < tab.history.length - 1,
      actionCount: tab.actions.length,
      scroll: tab.scroll,
      options: tab.options,
    };
  }

  closeTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return false;
    this.stopTab(tabId);
    try { unlinkSync(tab.cookieJarPath); } catch {}
    this.tabs.delete(tabId);
    if (this.activeTabId === tabId) {
      this.activeTabId = this.tabs.keys().next().value || null;
    }
    return true;
  }

  stopTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    tab.seq += 1;
    if (tab.activeChild) {
      try { tab.activeChild.kill(); } catch {}
      tab.activeChild = null;
    }
    tab.loading = false;
  }

  // Serialize operations per tab so a tab's --cookie-jar is never read/written concurrently.
  runExclusive(tab, fn) {
    const run = tab.queue.then(fn, fn);
    tab.queue = run.catch(() => {});
    return run;
  }

  writeTempFile(prefix, content, ext = '.tmp') {
    const path = join(this.tempDir, `${prefix}-${randomUUID()}${ext}`);
    writeFileSync(path, content, 'utf8');
    return path;
  }

  // Pass option text directly via argv (no shell, safe on all versions including 0.1.12).
  // Only spill to an @FILE when payload is large and the binary supports @FILE syntax.
  // Older blood-browser releases (e.g. 0.1.12) lack native `fill` and `check` actions.
  compatActions(actions, jsEnabled = true) {
    if (this.probe?.capabilities?.fillAction || !jsEnabled) return actions;
    return actions.map((step) => {
      if ('fill' in step) {
        const sel = JSON.stringify(String(step.fill));
        const val = JSON.stringify(String(step.value ?? ''));
        return {
          evaluate: `(() => { const el = document.querySelector(${sel}); if (!el) return; el.focus(); el.value = ${val}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })()`,
        };
      }
      if ('check' in step) {
        const sel = JSON.stringify(String(step.check));
        const desired = step.checked !== false;
        return {
          evaluate: `(() => { const el = document.querySelector(${sel}); if (!el) return; if (Boolean(el.checked) !== ${desired}) el.click(); })()`,
        };
      }
      return step;
    });
  }

  encodeOptionArg(prefix, content, ext, tempFiles) {
    const text = String(content);
    const shouldSpill = text.length > 16000 && this.probe?.capabilities?.atFile;
    if (shouldSpill) {
      const p = this.writeTempFile(prefix, text, ext);
      tempFiles.push(p);
      return `@${p}`;
    }
    if (process.platform === 'win32' && text.length > WINDOWS_HTML_ARGV_LIMIT) {
      const err = new Error(`Option payload exceeds Windows CLI argument limit (${WINDOWS_HTML_ARGV_LIMIT} chars) and this binary does not support @FILE.`);
      err.status = 400;
      throw err;
    }
    return text;
  }

  async execBlood(tab, args, { timeoutMs = 35000, track = false } = {}) {
    const spawnSeq = tab ? tab.seq : 0;
    return await new Promise((resolve, reject) => {
      const child = spawn(this.binPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });

      if (track && tab) tab.activeChild = child;

      const stdoutChunks = [];
      const stderrChunks = [];
      let stdoutLen = 0;
      let killedForTimeout = false;

      const timer = setTimeout(() => {
        killedForTimeout = true;
        try { child.kill(); } catch {}
      }, timeoutMs + 5000);

      child.stdout.on('data', (chunk) => {
        stdoutLen += chunk.length;
        if (stdoutLen <= MAX_STDOUT_BYTES) stdoutChunks.push(chunk);
      });
      child.stderr.on('data', (chunk) => {
        if (stderrChunks.length < 64) stderrChunks.push(chunk);
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        if (track && tab && tab.activeChild === child) tab.activeChild = null;
        reject(new Error(`Failed to run blood-browser: ${err.message}`));
      });

      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (track && tab && tab.activeChild === child) tab.activeChild = null;
        if (track && tab && tab.seq !== spawnSeq) {
          const aborted = new Error('Navigation stopped');
          aborted.code = 'ABORTED';
          aborted.status = 499;
          reject(aborted);
          return;
        }
        const stdout = Buffer.concat(stdoutChunks);
        const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
        if (killedForTimeout) {
          const err = new Error(`blood-browser timed out after ${timeoutMs} ms`);
          err.status = 504;
          reject(err);
          return;
        }
        if (code !== 0) {
          const hint = EXIT_CODE_MEANING[code] || (signal ? `Terminated by ${signal}` : `Exit code ${code}`);
          const err = new Error(stderr || hint);
          err.exitCode = code;
          err.status = code === 5 ? 504 : (code === 2 ? 400 : 502);
          reject(err);
          return;
        }
        resolve({ stdout, stderr, exitCode: code });
      });
    });
  }

  validateHtmlArg(html) {
    if (process.platform === 'win32' && html.length > WINDOWS_HTML_ARGV_LIMIT) {
      const err = new Error(
        `Literal HTML exceeds Windows CLI argument limit (${WINDOWS_HTML_ARGV_LIMIT} characters). Serve it over localhost or use Linux/WSL CDP mode.`,
      );
      err.status = 400;
      throw err;
    }
  }

  async renderTab(tab, { url, html, options, actions, scroll, pushHistory = true, replaceHistory = false }) {
    const tempFiles = [];
    const targetOptions = sanitizePageOptions(options || {}, tab.options);
    const cleanActions = sanitizeActions(actions !== undefined ? actions : tab.actions);
    const effectiveScroll = scroll || { x: 0, y: 0 };

    let targetUrl = url !== undefined ? String(url).trim() : tab.url;
    let targetHtml = html !== undefined ? String(html) : (url !== undefined ? '' : tab.html);

    if (targetHtml) {
      this.validateHtmlArg(targetHtml);
      if (targetUrl && targetUrl !== 'about:blank') {
        const checked = normalizeTargetUrl(targetUrl, { allowFile: this.allowFile });
        if (!checked.ok) {
          const err = new Error(checked.error);
          err.status = 400;
          throw err;
        }
        targetUrl = checked.url;
      } else {
        targetUrl = 'about:blank';
      }
    } else {
      const checked = normalizeTargetUrl(targetUrl, { allowFile: this.allowFile });
      if (!checked.ok) {
        const err = new Error(checked.error);
        err.status = 400;
        throw err;
      }
      targetUrl = checked.url;
    }

    const extraArgs = ['--json', '--timings'];
    const outputs = targetOptions.javascript === false
      ? 'screenshot,markdown,html,text'
      : 'screenshot,markdown,html,text,data';
    extraArgs.push('--outputs', outputs);

    if (targetOptions.javascript !== false) {
      extraArgs.push('--script', this.encodeOptionArg('probe', HITMAP_SCRIPT, '.js', tempFiles));
    }

    const replayActions = [...this.compatActions(cleanActions, targetOptions.javascript !== false)];
    if (effectiveScroll.x || effectiveScroll.y) {
      replayActions.push({ scroll: { x: Math.round(effectiveScroll.x), y: Math.round(effectiveScroll.y) } });
    }
    if (replayActions.length > 0) {
      extraArgs.push('--actions', this.encodeOptionArg('actions', JSON.stringify(replayActions), '.json', tempFiles));
    }

    if (/^https?:\/\//i.test(targetUrl)) {
      extraArgs.push('--cookie-jar', tab.cookieJarPath);
    }

    const args = buildCliArgs({
      command: 'render',
      url: targetUrl,
      html: targetHtml,
      options: targetOptions,
      extraArgs,
    });

    tab.loading = true;
    tab.seq += 1;
    try {
      const { stdout, stderr } = await this.execBlood(tab, args, {
        timeoutMs: targetOptions.timeoutMs,
        track: true,
      });

      const envelope = JSON.parse(stdout.toString('utf8'));
      const data = envelope.data || {};
      const probe = (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) ? data.data : null;

      // Update tab state from final engine response (handles redirects / JS navigation).
      const finalUrl = targetHtml
        ? targetUrl
        : (envelope.url && envelope.url !== 'about:blank' ? envelope.url : targetUrl);

      tab.url = finalUrl;
      tab.html = targetHtml;
      tab.options = targetOptions;
      tab.actions = cleanActions;
      tab.scroll = probe?.scroll
        ? { x: Number(probe.scroll.x) || 0, y: Number(probe.scroll.y) || 0 }
        : { x: Math.round(effectiveScroll.x) || 0, y: Math.round(effectiveScroll.y) || 0 };
      tab.title = envelope.title || probe?.title || (targetHtml ? 'HTML Document' : finalUrl);
      tab.favicon = probe?.favicon || '';

      const entry = { url: tab.url, html: tab.html, title: tab.title, actions: cleanActions, scroll: tab.scroll };
      if (replaceHistory && tab.historyIndex >= 0) {
        tab.history[tab.historyIndex] = entry;
      } else if (pushHistory) {
        tab.history = tab.history.slice(0, tab.historyIndex + 1);
        tab.history.push(entry);
        if (tab.history.length > 50) tab.history.shift();
        tab.historyIndex = tab.history.length - 1;
      } else if (tab.historyIndex >= 0) {
        tab.history[tab.historyIndex] = entry;
      }

      tab.loading = false;
      const notes = Array.isArray(envelope.notes) ? [...envelope.notes] : [];
      if (stderr && !notes.includes(stderr)) notes.push(stderr);

      const response = {
        tab: this.serializeTabSummary(tab),
        url: tab.url,
        status: envelope.status ?? 0,
        title: tab.title,
        contentType: envelope.content_type || '',
        requestId: envelope.request_id || '',
        notes,
        timings: envelope.timings || {},
        screenshot: data.screenshot || null,
        markdown: data.markdown ?? '',
        html: data.html ?? '',
        text: data.text ?? '',
        probe,
        actions: tab.actions,
        commands: {
          cli: formatCliPreview({ command: 'render', url: tab.url, html: tab.html, options: targetOptions, actions: tab.actions }),
          curl: formatCurlPreview({ command: 'render', url: tab.url, html: tab.html, options: targetOptions, actions: tab.actions }),
        },
      };
      tab.lastResult = response;
      return response;
    } finally {
      tab.loading = false;
      for (const f of tempFiles) {
        try { unlinkSync(f); } catch {}
      }
    }
  }

  async navigate(tabId, { url, html, options, actions } = {}) {
    const tab = this.requireTab(tabId);
    return this.runExclusive(tab, () =>
      this.renderTab(tab, {
        url,
        html,
        options,
        actions: actions !== undefined ? actions : [],
        scroll: { x: 0, y: 0 },
        pushHistory: true,
      }),
    );
  }

  async reload(tabId, { options } = {}) {
    const tab = this.requireTab(tabId);
    if (!tab.url && !tab.html) {
      const err = new Error('Nothing to reload in this tab yet.');
      err.status = 400;
      throw err;
    }
    return this.runExclusive(tab, () =>
      this.renderTab(tab, {
        url: tab.url,
        html: tab.html,
        options: options || tab.options,
        actions: tab.actions,
        scroll: tab.scroll,
        pushHistory: false,
      }),
    );
  }

  async goBack(tabId) {
    const tab = this.requireTab(tabId);
    if (tab.historyIndex <= 0) {
      const err = new Error('No earlier history entry.');
      err.status = 400;
      throw err;
    }
    return this.runExclusive(tab, async () => {
      tab.historyIndex -= 1;
      const entry = tab.history[tab.historyIndex];
      return this.renderTab(tab, {
        url: entry.url,
        html: entry.html,
        options: tab.options,
        actions: entry.actions || [],
        scroll: entry.scroll || { x: 0, y: 0 },
        pushHistory: false,
      });
    });
  }

  async goForward(tabId) {
    const tab = this.requireTab(tabId);
    if (tab.historyIndex < 0 || tab.historyIndex >= tab.history.length - 1) {
      const err = new Error('No forward history entry.');
      err.status = 400;
      throw err;
    }
    return this.runExclusive(tab, async () => {
      tab.historyIndex += 1;
      const entry = tab.history[tab.historyIndex];
      return this.renderTab(tab, {
        url: entry.url,
        html: entry.html,
        options: tab.options,
        actions: entry.actions || [],
        scroll: entry.scroll || { x: 0, y: 0 },
        pushHistory: false,
      });
    });
  }

  async runActions(tabId, { actions, scroll, replace = false } = {}) {
    const tab = this.requireTab(tabId);
    if (!tab.url && !tab.html) {
      const err = new Error('Load a page before running actions.');
      err.status = 400;
      throw err;
    }
    const added = sanitizeActions(actions);
    return this.runExclusive(tab, () => {
      const nextActions = replace ? added : [...tab.actions, ...added];
      const nextScroll = scroll
        ? { x: Math.max(0, Number(scroll.x) || 0), y: Math.max(0, Number(scroll.y) || 0) }
        : tab.scroll;
      return this.renderTab(tab, {
        url: tab.url,
        html: tab.html,
        options: tab.options,
        actions: nextActions,
        scroll: nextScroll,
        pushHistory: false,
        replaceHistory: true,
      });
    });
  }

  async updateOptions(tabId, options = {}, { rerun = false } = {}) {
    const tab = this.requireTab(tabId);
    tab.options = sanitizePageOptions(options, tab.options);
    if (rerun && (tab.url || tab.html)) {
      return this.runExclusive(tab, () =>
        this.renderTab(tab, {
          url: tab.url,
          html: tab.html,
          options: tab.options,
          actions: tab.actions,
          scroll: tab.scroll,
          pushHistory: false,
        }),
      );
    }
    return { tab: this.serializeTabSummary(tab) };
  }

  async inspect(tabId, kind, params = {}) {
    const tab = this.requireTab(tabId);
    if (!tab.url && !tab.html) {
      const err = new Error('Load a page first.');
      err.status = 400;
      throw err;
    }

    return this.runExclusive(tab, async () => {
      const tempFiles = [];
      try {
        const extraArgs = [];
        const options = sanitizePageOptions(params.options || {}, tab.options);
        let command = kind;

        if (kind === 'links' || kind === 'metadata') {
          if (params.selector) extraArgs.push('--selector', String(params.selector));
        } else if (kind === 'tables') {
          extraArgs.push('--format', params.format === 'csv' ? 'csv' : 'json');
          if (params.selector) extraArgs.push('--selector', String(params.selector));
        } else if (kind === 'extract') {
          const specText = typeof params.spec === 'string' ? params.spec : JSON.stringify(params.spec || {});
          if (!specText.trim()) {
            const err = new Error('Provide a JSON extraction spec.');
            err.status = 400;
            throw err;
          }
          extraArgs.push('--spec', this.encodeOptionArg('spec', specText, '.json', tempFiles));
          if (params.selector) extraArgs.push('--selector', String(params.selector));
        } else if (kind === 'eval') {
          const script = String(params.script || '');
          if (!script.trim()) {
            const err = new Error('Enter a JavaScript expression to evaluate.');
            err.status = 400;
            throw err;
          }
          extraArgs.push('--script', this.encodeOptionArg('eval', script, '.js', tempFiles));
          extraArgs.push('--json', '--timings');
        } else if (kind === 'markdown' || kind === 'html' || kind === 'text') {
          if (params.selector) extraArgs.push('--selector', String(params.selector));
          if (kind === 'markdown' || kind === 'text') {
            if (params.mainOnly) extraArgs.push('--main-only');
          }
          if (kind === 'markdown') {
            if (params.noLinks) extraArgs.push('--no-links');
            if (params.noImages) extraArgs.push('--no-images');
            if (params.preferMarkdown) extraArgs.push('--prefer-markdown');
          }
        } else {
          const err = new Error(`Unknown inspect kind: ${kind}`);
          err.status = 400;
          throw err;
        }

        if (tab.html) this.validateHtmlArg(tab.html);
        if (tab.actions.length > 0) {
          extraArgs.push('--actions', this.encodeOptionArg('actions', JSON.stringify(this.compatActions(tab.actions, options.javascript !== false)), '.json', tempFiles));
        }
        if (/^https?:\/\//i.test(tab.url)) {
          extraArgs.push('--cookie-jar', tab.cookieJarPath);
        }

        const args = buildCliArgs({ command, url: tab.url, html: tab.html, options, extraArgs });
        const { stdout, stderr } = await this.execBlood(tab, args, { timeoutMs: options.timeoutMs });
        const text = stdout.toString('utf8');

        let data = text;
        if (kind === 'links' || kind === 'metadata' || kind === 'extract' || (kind === 'tables' && params.format !== 'csv') || kind === 'eval') {
          try { data = JSON.parse(text); } catch { data = text; }
        }
        return { kind, data, raw: text, note: stderr || '' };
      } finally {
        for (const f of tempFiles) {
          try { unlinkSync(f); } catch {}
        }
      }
    });
  }

  async exportOutput(tabId, format, params = {}) {
    const tab = this.requireTab(tabId);
    if (!tab.url && !tab.html) {
      const err = new Error('Load a page before exporting.');
      err.status = 400;
      throw err;
    }

    return this.runExclusive(tab, async () => {
      const tempFiles = [];
      try {
        const options = sanitizePageOptions(params.options || {}, tab.options);
        if (tab.html) this.validateHtmlArg(tab.html);

        if (format === 'json') {
          const body = JSON.stringify(tab.lastResult || {}, null, 2);
          return {
            filename: 'blood-browser-render.json',
            contentType: 'application/json; charset=utf-8',
            body: Buffer.from(body, 'utf8'),
          };
        }

        if (format === 'markdown' || format === 'html' || format === 'text') {
          const extra = [];
          if (params.selector) extra.push('--selector', String(params.selector));
          if (format === 'markdown' || format === 'text') {
            if (params.mainOnly ?? options.mainOnly) extra.push('--main-only');
          }
          if (format === 'markdown') {
            if (params.noLinks ?? options.noLinks) extra.push('--no-links');
            if (params.noImages ?? options.noImages) extra.push('--no-images');
          }
          if (tab.actions.length > 0) {
            extra.push('--actions', this.encodeOptionArg('actions', JSON.stringify(this.compatActions(tab.actions, options.javascript !== false)), '.json', tempFiles));
          }
          if (/^https?:\/\//i.test(tab.url)) extra.push('--cookie-jar', tab.cookieJarPath);
          const args = buildCliArgs({ command: format, url: tab.url, html: tab.html, options, extraArgs: extra });
          const { stdout } = await this.execBlood(tab, args, { timeoutMs: options.timeoutMs });
          const ext = format === 'markdown' ? 'md' : (format === 'html' ? 'html' : 'txt');
          const mime = format === 'markdown' ? 'text/markdown' : (format === 'html' ? 'text/html' : 'text/plain');
          return {
            filename: `page.${ext}`,
            contentType: `${mime}; charset=utf-8`,
            body: stdout,
          };
        }

        if (format === 'png' || format === 'jpeg') {
          const outFile = join(this.tempDir, `shot-${randomUUID()}.${format === 'jpeg' ? 'jpg' : 'png'}`);
          tempFiles.push(outFile);
          const extra = ['-o', outFile, '--format', format];
          if (params.fullPage) extra.push('--full-page');
          if (params.transparent && format === 'png') extra.push('--transparent');
          if (format === 'jpeg' && params.quality) {
            extra.push('--quality', String(Math.min(100, Math.max(1, Math.round(Number(params.quality) || 80)))));
          }
          if (params.selector) extra.push('--selector', String(params.selector));
          if (tab.actions.length > 0) {
            extra.push('--actions', this.encodeOptionArg('actions', JSON.stringify(this.compatActions(tab.actions, options.javascript !== false)), '.json', tempFiles));
          }
          if (/^https?:\/\//i.test(tab.url)) extra.push('--cookie-jar', tab.cookieJarPath);
          const args = buildCliArgs({ command: 'screenshot', url: tab.url, html: tab.html, options, extraArgs: extra });
          await this.execBlood(tab, args, { timeoutMs: options.timeoutMs });
          return {
            filename: `page.${format === 'jpeg' ? 'jpg' : 'png'}`,
            contentType: format === 'jpeg' ? 'image/jpeg' : 'image/png',
            body: readFileSync(outFile),
          };
        }

        if (format === 'pdf') {
          const outFile = join(this.tempDir, `page-${randomUUID()}.pdf`);
          tempFiles.push(outFile);
          const extra = ['-o', outFile];
          if (params.paper) extra.push('--paper', String(params.paper));
          if (params.margin) extra.push('--margin', String(params.margin));
          if (params.pageRanges) extra.push('--page-ranges', String(params.pageRanges));
          if (params.landscape) extra.push('--landscape');
          if (params.printBackground) extra.push('--print-background');
          if (params.headerFooter) extra.push('--header-footer');
          if (params.taggedPdf && this.probe?.capabilities?.taggedPdf) extra.push('--tagged-pdf');
          if (tab.actions.length > 0) {
            extra.push('--actions', this.encodeOptionArg('actions', JSON.stringify(this.compatActions(tab.actions, options.javascript !== false)), '.json', tempFiles));
          }
          if (/^https?:\/\//i.test(tab.url)) extra.push('--cookie-jar', tab.cookieJarPath);
          const args = buildCliArgs({ command: 'pdf', url: tab.url, html: tab.html, options, extraArgs: extra });
          await this.execBlood(tab, args, { timeoutMs: options.timeoutMs });
          return {
            filename: 'page.pdf',
            contentType: 'application/pdf',
            body: readFileSync(outFile),
          };
        }

        const err = new Error(`Unsupported export format: ${format}`);
        err.status = 400;
        throw err;
      } finally {
        for (const f of tempFiles) {
          try { unlinkSync(f); } catch {}
        }
      }
    });
  }

  async dispose() {
    for (const tabId of [...this.tabs.keys()]) {
      this.closeTab(tabId);
    }
    try { rmSync(this.tempDir, { recursive: true, force: true }); } catch {}
  }
}
