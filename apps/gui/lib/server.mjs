import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBrandAsset } from './brand.mjs';
import { CdpEngine } from './cdp-engine.mjs';
import { CliEngine } from './cli-engine.mjs';
import {
  createToken,
  isAllowedHostHeader,
  isAllowedOrigin,
  readJsonBody,
  securityHeaders,
  tokensMatch,
} from './security.mjs';
import { isLoopbackHost } from './args.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...securityHeaders({ isApi: true }),
  });
  res.end(body);
}

function sendError(res, err) {
  const status = Number.isInteger(err?.status) ? err.status : 500;
  sendJson(res, status, { error: err?.message || 'Internal server error' });
}

export function chooseEngine({ mode = 'auto', binPath, probe, defaults, allowFile }) {
  const wantCdp = mode === 'cdp' || (mode === 'auto' && probe?.capabilities?.cdp);
  if (mode === 'cdp' && !probe?.capabilities?.cdp) {
    const reason = probe?.capabilities?.windowsExperimental
      ? 'This experimental Windows build does not support `serve --cdp`. Use `--mode cli` or run inside WSL.'
      : 'CDP mode requires `serve --cdp` support and Node.js with global WebSocket.';
    throw new Error(reason);
  }
  if (wantCdp) {
    return new CdpEngine({ binPath, probe, defaults, allowFile });
  }
  return new CliEngine({ binPath, probe, defaults, allowFile });
}

export async function createGuiServer({
  binPath,
  probe,
  mode = 'auto',
  host = '127.0.0.1',
  port = 0,
  initialUrl = '',
  defaults = {},
  allowFile = false,
  token = createToken(),
} = {}) {
  if (!probe?.found) {
    throw new Error('Could not find the `blood-browser` executable. Pass --bin PATH or set BLOOD_BROWSER_BIN.');
  }
  if (!isLoopbackHost(host)) {
    throw new Error(`Refusing to bind GUI to non-loopback host "${host}". Use 127.0.0.1 or ::1.`);
  }

  const engine = chooseEngine({ mode, binPath, probe, defaults, allowFile });
  const sseClients = new Set();

  if (engine.mode === 'cdp') {
    engine.on('event', (ev) => {
      const line = `data: ${JSON.stringify(ev)}\n\n`;
      for (const res of sseClients) {
        try { res.write(line); } catch { sseClients.delete(res); }
      }
    });
  }

  const serveStatic = (reqUrlPath, res) => {
    const brand = readBrandAsset(reqUrlPath);
    if (brand) {
      res.writeHead(200, {
        'Content-Type': brand.type,
        'Content-Length': brand.body.length,
        'Cache-Control': 'public, max-age=3600',
        ...securityHeaders(),
      });
      res.end(brand.body);
      return true;
    }

    if (reqUrlPath === '/' || reqUrlPath === '/index.html') {
      const raw = readFileSync(join(PUBLIC_DIR, 'index.html'), 'utf8');
      const html = raw.replace('__BB_GUI_TOKEN__', token);
      const body = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': body.length,
        ...securityHeaders({ isHtml: true }),
      });
      res.end(body);
      return true;
    }

    const safeRel = normalize(reqUrlPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
    const abs = resolve(PUBLIC_DIR, safeRel);
    if (!abs.startsWith(PUBLIC_DIR) || !existsSync(abs)) return false;

    const data = readFileSync(abs);
    const mime = MIME_TYPES[extname(abs).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': data.length,
      ...securityHeaders(),
    });
    res.end(data);
    return true;
  };

  const server = createServer(async (req, res) => {
    try {
      const hostHeader = req.headers.host || '';
      if (!isAllowedHostHeader(hostHeader, host)) {
        sendJson(res, 403, { error: 'Host header rejected' });
        return;
      }

      const urlObj = new URL(req.url || '/', `http://${hostHeader || '127.0.0.1'}`);
      const pathname = urlObj.pathname;

      if (!pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        if (!serveStatic(pathname, res)) {
          sendJson(res, 404, { error: 'Not found' });
        }
        return;
      }

      // Enforce Origin and ephemeral per-launch token on every API route.
      if (!isAllowedOrigin(req.headers.origin, hostHeader, host)) {
        sendJson(res, 403, { error: 'Origin rejected' });
        return;
      }
      const providedToken = req.headers['x-blood-gui-token'] || urlObj.searchParams.get('token') || '';
      if (!tokensMatch(token, String(providedToken))) {
        sendJson(res, 401, { error: 'Missing or invalid session token' });
        return;
      }

      // SSE event stream (live CDP frames, console logs, network events, dialogs).
      if (pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Connection': 'keep-alive',
          ...securityHeaders({ isApi: true }),
        });
        res.write(': connected\n\n');
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (pathname === '/api/status' && req.method === 'GET') {
        sendJson(res, 200, {
          engine: engine.getInfo(),
          binary: {
            path: probe.path,
            version: probe.version,
            doctor: probe.doctor,
            platform: probe.platform,
            arch: probe.arch,
            capabilities: probe.capabilities,
          },
          allowFile,
          initialUrl,
          tabs: engine.listTabs(),
          activeTabId: engine.activeTabId,
        });
        return;
      }

      if (pathname === '/api/tabs' && req.method === 'GET') {
        sendJson(res, 200, { tabs: engine.listTabs(), activeTabId: engine.activeTabId });
        return;
      }

      if (pathname === '/api/tabs' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const tab = await engine.createTab({ options: body.options });
        sendJson(res, 201, { tab, tabs: engine.listTabs() });
        return;
      }

      const tabMatch = pathname.match(/^\/api\/tabs\/([A-Za-z0-9-]+)(?:\/([a-z-]+)(?:\/([a-z]+))?)?$/);
      if (!tabMatch) {
        sendJson(res, 404, { error: 'Unknown API endpoint' });
        return;
      }
      const [, tabId, action, sub] = tabMatch;

      if (!action && req.method === 'DELETE') {
        const ok = engine.closeTab(tabId);
        if (!ok) {
          sendJson(res, 404, { error: 'Tab not found' });
          return;
        }
        sendJson(res, 200, { ok: true, tabs: engine.listTabs(), activeTabId: engine.activeTabId });
        return;
      }

      if (action === 'navigate' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = await engine.navigate(tabId, {
          url: body.url,
          html: body.html,
          options: body.options,
          actions: body.actions,
        });
        sendJson(res, 200, result);
        return;
      }

      if (action === 'reload' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = await engine.reload(tabId, { options: body.options });
        sendJson(res, 200, result);
        return;
      }

      if (action === 'back' && req.method === 'POST') {
        const result = await engine.goBack(tabId);
        sendJson(res, 200, result);
        return;
      }

      if (action === 'forward' && req.method === 'POST') {
        const result = await engine.goForward(tabId);
        sendJson(res, 200, result);
        return;
      }

      if (action === 'stop' && req.method === 'POST') {
        engine.stopTab(tabId);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (action === 'actions' && req.method === 'POST') {
        if (engine.mode !== 'cli') {
          sendJson(res, 400, { error: 'Action replay is only used in CLI mode; CDP mode sends live input.' });
          return;
        }
        const body = await readJsonBody(req);
        const result = await engine.runActions(tabId, {
          actions: body.actions,
          scroll: body.scroll,
          replace: Boolean(body.replace),
        });
        sendJson(res, 200, result);
        return;
      }

      if (action === 'input' && req.method === 'POST') {
        if (engine.mode !== 'cdp') {
          sendJson(res, 400, { error: 'Raw live input requires CDP mode.' });
          return;
        }
        const body = await readJsonBody(req);
        const result = await engine.sendInput(tabId, body);
        sendJson(res, 200, result);
        return;
      }

      if (action === 'options' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = await engine.updateOptions(tabId, body.options, { rerun: Boolean(body.rerun) });
        sendJson(res, 200, result);
        return;
      }

      if (action === 'inspect' && sub && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = await engine.inspect(tabId, sub, body);
        sendJson(res, 200, result);
        return;
      }

      if (action === 'export' && sub && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await engine.exportOutput(tabId, sub, body);
        res.writeHead(200, {
          'Content-Type': out.contentType,
          'Content-Disposition': `attachment; filename="${out.filename}"`,
          'Content-Length': out.body.length,
          ...securityHeaders({ isApi: true }),
        });
        res.end(out.body);
        return;
      }

      sendJson(res, 404, { error: 'Unknown tab endpoint' });
    } catch (err) {
      if (err?.code === 'ABORTED') {
        sendJson(res, 499, { error: 'Stopped', aborted: true });
        return;
      }
      sendError(res, err);
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  const url = `http://${host.includes(':') ? `[${host}]` : host}:${actualPort}`;

  const close = async () => {
    for (const res of sseClients) {
      try { res.end(); } catch {}
    }
    sseClients.clear();
    await engine.dispose();
    await new Promise((resolve) => server.close(() => resolve()));
  };

  return { server, engine, url, port: actualPort, token, close };
}
