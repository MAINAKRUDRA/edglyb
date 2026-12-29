import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { CliEngine } from './cli-engine.mjs';
import { formatCliPreview, formatCurlPreview, sanitizePageOptions } from './hitmap.mjs';
import { normalizeTargetUrl } from './security.mjs';

const MAX_LOG_ENTRIES = 250;

// Full interactive live engine backed by `blood-browser serve --cdp` + native WebSocket.
// Available on Linux, macOS, and WSL builds where multi-process CDP server support is compiled in.
export class CdpEngine extends EventEmitter {
  constructor({ binPath, probe, defaults = {}, allowFile = false }) {
    super();
    this.mode = 'cdp';
    this.binPath = binPath;
    this.probe = probe;
    this.allowFile = allowFile;
    this.defaults = sanitizePageOptions(defaults);
    this.token = randomBytes(24).toString('base64url');
    this.child = null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.sessionToTab = new Map();
    this.tabs = new Map();
    this.activeTabId = null;
    this.started = false;
    this.startPromise = null;
    // Reuse CLI helper for single-shot inspector extracts (markdown/links/metadata/tables/extract) if requested.
    this.cliHelper = new CliEngine({ binPath, probe, defaults, allowFile });
  }

  getInfo() {
    return {
      mode: 'cdp',
      label: 'Live CDP',
      description: 'Persistent page process per tab with live screencast frames, real mouse/keyboard input, console stream, and network log.',
      capabilities: {
        ...this.probe?.capabilities,
        liveScreencast: true,
        networkLog: true,
        consoleStream: true,
        actionReplay: false,
        cookieJar: false,
      },
    };
  }

  async ensureStarted() {
    if (this.started && this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.#start().finally(() => {
      this.startPromise = null;
    });
    return this.startPromise;
  }

  async #start() {
    const args = [
      'serve',
      '--cdp',
      '--host=127.0.0.1',
      '--port=0',
      '--no-first-page',
      `--window-size=${this.defaults.viewport.width},${this.defaults.viewport.height}`,
    ];
    if (this.allowFile) args.push('--allow-local-files');
    if (this.defaults.insecure) args.push('--ignore-certificate-errors');
    if (this.defaults.userAgent) args.push(`--user-agent=${this.defaults.userAgent}`);
    if (this.defaults.language) args.push(`--lang=${this.defaults.language}`);
    if (this.defaults.proxy) args.push(`--proxy-server=${this.defaults.proxy}`);
    if (this.defaults.noProxy) args.push(`--proxy-bypass-list=${this.defaults.noProxy}`);

    const child = spawn(this.binPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, BLOOD_BROWSER_TOKEN: this.token },
      windowsHide: true,
    });
    this.child = child;

    const wsUrl = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => {
        try { child.kill(); } catch {}
        reject(new Error('Timed out waiting for blood-browser serve --cdp to start'));
      }, 15000);

      const onData = (chunk) => {
        buf += chunk.toString('utf8');
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      };
      child.stdout.on('data', onData);
      child.stderr.on('data', onData);
      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`blood-browser serve --cdp exited early (code ${code}): ${buf.trim()}`));
      });
    });

    const authedUrl = `${wsUrl}${wsUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(authedUrl);
    this.ws = ws;

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket connection timed out')), 10000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', (ev) => { clearTimeout(timer); reject(new Error(ev?.message || 'CDP WebSocket error')); }, { once: true });
    });

    ws.addEventListener('message', (ev) => this.#onMessage(ev.data));
    ws.addEventListener('close', () => {
      this.started = false;
      for (const [, waiter] of this.pending) waiter.reject(new Error('CDP connection closed'));
      this.pending.clear();
      this.emit('event', { type: 'engine_closed' });
    });
    this.started = true;
  }

  #send(method, params = {}, sessionId = undefined) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP socket is not connected'));
    }
    const id = this.nextId++;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout waiting for ${method}`));
      }, 30000);
      this.pending.set(id, {
        resolve: (res) => { clearTimeout(timer); resolve(res); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      this.ws.send(JSON.stringify(msg));
    });
  }

  #onMessage(raw) {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (typeof msg.id === 'number') {
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      if (msg.error) waiter.reject(new Error(msg.error.message || `CDP error ${msg.error.code}`));
      else waiter.resolve(msg.result || {});
      return;
    }

    const tabId = msg.sessionId ? this.sessionToTab.get(msg.sessionId) : null;
    const tab = tabId ? this.tabs.get(tabId) : null;
    if (!tab) return;

    const p = msg.params || {};
    switch (msg.method) {
      case 'Page.screencastFrame': {
        this.#send('Page.screencastFrameAck', { sessionId: p.sessionId }, tab.sessionId).catch(() => {});
        tab.lastFrame = {
          content_type: 'image/jpeg',
          base64: p.data,
          width: p.metadata?.deviceWidth || tab.options.viewport.width,
          height: p.metadata?.deviceHeight || tab.options.viewport.height,
          scrollX: p.metadata?.scrollOffsetX || 0,
          scrollY: p.metadata?.scrollOffsetY || 0,
          timestamp: p.metadata?.timestamp || Date.now() / 1000,
        };
        tab.scroll = { x: tab.lastFrame.scrollX, y: tab.lastFrame.scrollY };
        this.emit('event', { type: 'frame', tabId: tab.id, frame: tab.lastFrame });
        break;
      }
      case 'Page.frameNavigated': {
        if (!p.frame?.parentId) {
          tab.url = p.frame.url || tab.url;
          tab.frameId = p.frame.id || tab.frameId;
          this.#syncHistory(tab).catch(() => {});
          this.emit('event', { type: 'tab', tab: this.serializeTabSummary(tab) });
        }
        break;
      }
      case 'Page.loadEventFired': {
        tab.loading = false;
        this.#refreshTitle(tab).catch(() => {});
        this.emit('event', { type: 'tab', tab: this.serializeTabSummary(tab) });
        break;
      }
      case 'Page.javascriptDialogOpening': {
        tab.dialog = p;
        this.emit('event', { type: 'dialog', tabId: tab.id, dialog: p });
        break;
      }
      case 'Runtime.consoleAPICalled': {
        const entry = {
          ts: Date.now(),
          level: p.type || 'log',
          text: (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' '),
        };
        tab.consoleLogs.push(entry);
        if (tab.consoleLogs.length > MAX_LOG_ENTRIES) tab.consoleLogs.shift();
        this.emit('event', { type: 'console', tabId: tab.id, entry });
        break;
      }
      case 'Runtime.exceptionThrown': {
        const d = p.exceptionDetails || {};
        const entry = {
          ts: Date.now(),
          level: 'error',
          text: d.exception?.description || d.text || 'Uncaught exception',
        };
        tab.consoleLogs.push(entry);
        if (tab.consoleLogs.length > MAX_LOG_ENTRIES) tab.consoleLogs.shift();
        this.emit('event', { type: 'console', tabId: tab.id, entry });
        break;
      }
      case 'Network.requestWillBeSent': {
        const entry = {
          id: p.requestId,
          url: p.request?.url || '',
          method: p.request?.method || 'GET',
          type: p.type || 'other',
          status: null,
          mimeType: '',
          size: 0,
          ts: Date.now(),
        };
        tab.network.set(entry.id, entry);
        if (tab.network.size > MAX_LOG_ENTRIES) {
          const oldest = tab.network.keys().next().value;
          tab.network.delete(oldest);
        }
        this.emit('event', { type: 'network', tabId: tab.id, entry });
        break;
      }
      case 'Network.responseReceived': {
        const entry = tab.network.get(p.requestId) || { id: p.requestId, url: p.response?.url || '', method: 'GET', type: p.type || 'other', ts: Date.now() };
        entry.status = p.response?.status ?? null;
        entry.mimeType = p.response?.mimeType || '';
        tab.network.set(entry.id, entry);
        this.emit('event', { type: 'network', tabId: tab.id, entry });
        break;
      }
      case 'Network.loadingFinished': {
        const entry = tab.network.get(p.requestId);
        if (entry) {
          entry.size = p.encodedDataLength || 0;
          this.emit('event', { type: 'network', tabId: tab.id, entry });
        }
        break;
      }
      case 'Network.loadingFailed': {
        const entry = tab.network.get(p.requestId);
        if (entry) {
          entry.error = p.errorText || 'Failed';
          this.emit('event', { type: 'network', tabId: tab.id, entry });
        }
        break;
      }
      case 'Inspector.targetCrashed': {
        tab.loading = false;
        tab.crashed = true;
        this.emit('event', { type: 'tab', tab: this.serializeTabSummary(tab) });
        break;
      }
      default:
        break;
    }
  }

  async #syncHistory(tab) {
    const h = await this.#send('Page.getNavigationHistory', {}, tab.sessionId);
    const entries = Array.isArray(h.entries) ? h.entries : [];
    const idx = Number(h.currentIndex ?? -1);
    tab.historyEntries = entries;
    tab.historyIndex = idx;
    if (entries[idx]?.title) tab.title = entries[idx].title;
  }

  async #refreshTitle(tab) {
    const res = await this.#send('Runtime.evaluate', { expression: 'document.title', returnByValue: true }, tab.sessionId);
    if (typeof res?.result?.value === 'string' && res.result.value) {
      tab.title = res.result.value;
    }
  }

  async #applyEmulation(tab) {
    await this.#send('Emulation.setDeviceMetricsOverride', {
      width: tab.options.viewport.width,
      height: tab.options.viewport.height,
      deviceScaleFactor: 1,
      mobile: tab.options.viewport.width <= 500,
    }, tab.sessionId);
    await this.#send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: tab.options.dark ? 'dark' : 'light' }],
    }, tab.sessionId);
    await this.#send('Emulation.setScriptExecutionDisabled', {
      value: tab.options.javascript === false,
    }, tab.sessionId);
  }

  async #startCast(tab) {
    await this.#send('Page.startScreencast', {
      format: 'jpeg',
      quality: 82,
      maxWidth: tab.options.viewport.width,
      maxHeight: tab.options.viewport.height,
      maxFramesInFlight: 2,
    }, tab.sessionId);
  }

  async createTab({ options = {} } = {}) {
    await this.ensureStarted();
    const cleanOpts = sanitizePageOptions(options, this.defaults);
    const { targetId } = await this.#send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.#send('Target.attachToTarget', { targetId, flatten: true });
    const id = randomUUID();
    const tab = {
      id,
      targetId,
      sessionId,
      frameId: '',
      title: 'New tab',
      url: '',
      html: '',
      favicon: '',
      options: cleanOpts,
      historyEntries: [],
      historyIndex: -1,
      actions: [],
      scroll: { x: 0, y: 0 },
      lastFrame: null,
      consoleLogs: [],
      network: new Map(),
      dialog: null,
      loading: false,
      crashed: false,
    };
    this.tabs.set(id, tab);
    this.sessionToTab.set(sessionId, id);
    this.activeTabId = id;

    await Promise.all([
      this.#send('Page.enable', {}, sessionId),
      this.#send('Runtime.enable', {}, sessionId),
      this.#send('Network.enable', {}, sessionId),
    ]);
    const tree = await this.#send('Page.getFrameTree', {}, sessionId);
    tab.frameId = tree?.frameTree?.frame?.id || '';
    await this.#applyEmulation(tab);
    await this.#startCast(tab);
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
      crashed: tab.crashed,
      canGoBack: tab.historyIndex > 0,
      canGoForward: tab.historyIndex >= 0 && tab.historyIndex < tab.historyEntries.length - 1,
      actionCount: 0,
      scroll: tab.scroll,
      options: tab.options,
    };
  }

  closeTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return false;
    this.sessionToTab.delete(tab.sessionId);
    this.tabs.delete(tabId);
    this.#send('Target.closeTarget', { targetId: tab.targetId }).catch(() => {});
    if (this.activeTabId === tabId) this.activeTabId = this.tabs.keys().next().value || null;
    return true;
  }

  stopTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    this.#send('Page.stopLoading', {}, tab.sessionId).catch(() => {});
    tab.loading = false;
  }

  async #snapshotPayload(tab) {
    const shot = await this.#send('Page.captureScreenshot', { format: 'png' }, tab.sessionId).catch(() => null);
    const titleRes = await this.#send('Runtime.evaluate', { expression: 'document.title', returnByValue: true }, tab.sessionId).catch(() => null);
    if (typeof titleRes?.result?.value === 'string') tab.title = titleRes.result.value;
    const htmlRes = await this.#send('Runtime.evaluate', { expression: 'document.documentElement ? document.documentElement.outerHTML : ""', returnByValue: true }, tab.sessionId).catch(() => null);
    const textRes = await this.#send('Runtime.evaluate', { expression: 'document.body ? document.body.innerText : ""', returnByValue: true }, tab.sessionId).catch(() => null);
    await this.#syncHistory(tab).catch(() => {});
    return {
      tab: this.serializeTabSummary(tab),
      url: tab.url,
      status: 200,
      title: tab.title,
      contentType: 'text/html',
      requestId: '',
      notes: [],
      timings: {},
      screenshot: shot?.data ? {
        content_type: 'image/png',
        width: tab.options.viewport.width,
        height: tab.options.viewport.height,
        base64: shot.data,
      } : tab.lastFrame,
      markdown: '',
      html: htmlRes?.result?.value || '',
      text: textRes?.result?.value || '',
      probe: null,
      actions: [],
      consoleLogs: tab.consoleLogs,
      network: [...tab.network.values()],
      commands: {
        cli: formatCliPreview({ command: 'render', url: tab.url, html: tab.html, options: tab.options }),
        curl: formatCurlPreview({ command: 'render', url: tab.url, html: tab.html, options: tab.options }),
      },
    };
  }

  async navigate(tabId, { url, html, options } = {}) {
    await this.ensureStarted();
    const tab = this.requireTab(tabId);
    if (options) {
      tab.options = sanitizePageOptions(options, tab.options);
      await this.#applyEmulation(tab);
      await this.#startCast(tab);
    }
    tab.loading = true;
    tab.crashed = false;
    tab.consoleLogs = [];
    tab.network.clear();

    if (html) {
      tab.html = String(html);
      tab.url = url || 'about:blank';
      await this.#send('Page.setDocumentContent', { frameId: tab.frameId, html: tab.html }, tab.sessionId);
    } else {
      const checked = normalizeTargetUrl(url, { allowFile: this.allowFile });
      if (!checked.ok) {
        tab.loading = false;
        const err = new Error(checked.error);
        err.status = 400;
        throw err;
      }
      tab.html = '';
      tab.url = checked.url;
      const res = await this.#send('Page.navigate', { url: checked.url }, tab.sessionId);
      if (res.errorText) {
        tab.loading = false;
        const err = new Error(res.errorText);
        err.status = 502;
        throw err;
      }
    }
    tab.loading = false;
    return this.#snapshotPayload(tab);
  }

  async reload(tabId) {
    const tab = this.requireTab(tabId);
    tab.loading = true;
    await this.#send('Page.reload', {}, tab.sessionId);
    tab.loading = false;
    return this.#snapshotPayload(tab);
  }

  async goBack(tabId) {
    const tab = this.requireTab(tabId);
    await this.#syncHistory(tab);
    if (tab.historyIndex <= 0) {
      const err = new Error('No earlier history entry.');
      err.status = 400;
      throw err;
    }
    const target = tab.historyEntries[tab.historyIndex - 1];
    await this.#send('Page.navigateToHistoryEntry', { entryId: target.id }, tab.sessionId);
    return this.#snapshotPayload(tab);
  }

  async goForward(tabId) {
    const tab = this.requireTab(tabId);
    await this.#syncHistory(tab);
    if (tab.historyIndex < 0 || tab.historyIndex >= tab.historyEntries.length - 1) {
      const err = new Error('No forward history entry.');
      err.status = 400;
      throw err;
    }
    const target = tab.historyEntries[tab.historyIndex + 1];
    await this.#send('Page.navigateToHistoryEntry', { entryId: target.id }, tab.sessionId);
    return this.#snapshotPayload(tab);
  }

  async sendInput(tabId, event = {}) {
    const tab = this.requireTab(tabId);
    switch (event.kind) {
      case 'mouse':
        await this.#send('Input.dispatchMouseEvent', {
          type: event.type,
          x: Number(event.x) || 0,
          y: Number(event.y) || 0,
          button: event.button || 'left',
          clickCount: Number(event.clickCount) || 1,
          deltaX: Number(event.deltaX) || 0,
          deltaY: Number(event.deltaY) || 0,
        }, tab.sessionId);
        break;
      case 'key':
        await this.#send('Input.dispatchKeyEvent', {
          type: event.type || 'keyDown',
          key: event.key || '',
          code: event.code || '',
          text: event.text || '',
        }, tab.sessionId);
        break;
      case 'insertText':
        await this.#send('Input.insertText', { text: String(event.text || '') }, tab.sessionId);
        break;
      case 'dialog':
        await this.#send('Page.handleJavaScriptDialog', {
          accept: Boolean(event.accept),
          promptText: event.promptText !== undefined ? String(event.promptText) : '',
        }, tab.sessionId);
        tab.dialog = null;
        break;
      default: {
        const err = new Error(`Unsupported input event: ${event.kind}`);
        err.status = 400;
        throw err;
      }
    }
    return { ok: true };
  }

  async updateOptions(tabId, options = {}, { rerun = false } = {}) {
    const tab = this.requireTab(tabId);
    tab.options = sanitizePageOptions(options, tab.options);
    await this.#applyEmulation(tab);
    await this.#startCast(tab);
    if (rerun && tab.url) return this.reload(tabId);
    return { tab: this.serializeTabSummary(tab) };
  }

  async inspect(tabId, kind, params = {}) {
    const tab = this.requireTab(tabId);
    if (kind === 'eval') {
      const res = await this.#send('Runtime.evaluate', {
        expression: String(params.script || ''),
        returnByValue: true,
        awaitPromise: true,
      }, tab.sessionId);
      const val = res.exceptionDetails
        ? { error: res.exceptionDetails.exception?.description || res.exceptionDetails.text }
        : (res.result?.value ?? res.result?.description ?? null);
      return { kind: 'eval', data: val, raw: JSON.stringify(val, null, 2) };
    }
    if (kind === 'console') return { kind, data: tab.consoleLogs, raw: JSON.stringify(tab.consoleLogs, null, 2) };
    if (kind === 'network') {
      const list = [...tab.network.values()];
      return { kind, data: list, raw: JSON.stringify(list, null, 2) };
    }

    // Use CLI helper on current live HTML/URL for rich structured extractors.
    const htmlRes = await this.#send('Runtime.evaluate', { expression: 'document.documentElement ? document.documentElement.outerHTML : ""', returnByValue: true }, tab.sessionId);
    const liveHtml = htmlRes?.result?.value || tab.html;
    const tempTab = this.cliHelper.createTab({ url: tab.url, html: liveHtml, options: tab.options });
    try {
      return await this.cliHelper.inspect(tempTab.id, kind, params);
    } finally {
      this.cliHelper.closeTab(tempTab.id);
    }
  }

  async exportOutput(tabId, format, params = {}) {
    const tab = this.requireTab(tabId);
    if (format === 'png' || format === 'jpeg') {
      const res = await this.#send('Page.captureScreenshot', {
        format,
        quality: format === 'jpeg' ? Math.min(100, Math.max(1, Math.round(Number(params.quality) || 80))) : undefined,
        captureBeyondViewport: Boolean(params.fullPage),
      }, tab.sessionId);
      return {
        filename: `page.${format === 'jpeg' ? 'jpg' : 'png'}`,
        contentType: format === 'jpeg' ? 'image/jpeg' : 'image/png',
        body: Buffer.from(res.data || '', 'base64'),
      };
    }
    if (format === 'pdf') {
      const res = await this.#send('Page.printToPDF', {
        landscape: Boolean(params.landscape),
        printBackground: Boolean(params.printBackground),
        displayHeaderFooter: Boolean(params.headerFooter),
        pageRanges: params.pageRanges || '',
        generateTaggedPDF: Boolean(params.taggedPdf),
      }, tab.sessionId);
      return {
        filename: 'page.pdf',
        contentType: 'application/pdf',
        body: Buffer.from(res.data || '', 'base64'),
      };
    }
    const htmlRes = await this.#send('Runtime.evaluate', { expression: 'document.documentElement ? document.documentElement.outerHTML : ""', returnByValue: true }, tab.sessionId);
    const tempTab = this.cliHelper.createTab({ url: tab.url, html: htmlRes?.result?.value || tab.html, options: tab.options });
    try {
      return await this.cliHelper.exportOutput(tempTab.id, format, params);
    } finally {
      this.cliHelper.closeTab(tempTab.id);
    }
  }

  async dispose() {
    try { this.ws?.close(); } catch {}
    try { this.child?.kill(); } catch {}
    await this.cliHelper.dispose();
  }
}
