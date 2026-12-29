import { isIP } from 'node:net';

export const HELP_TEXT = `blood-browser-gui — Visual browser & inspector for Blood Browser

Usage:
  node apps/gui/bin/blood-browser-gui.mjs [OPTIONS] [URL]

Options:
  --bin <PATH>          Path to blood-browser executable (auto-detected if omitted)
  --mode <MODE>         Engine mode: auto (default), cli, or cdp
  --host <HOST>         Bind address (default: 127.0.0.1)
  --port <PORT>         Bind port, 0 picks a free port (default: 0)
  --url <URL>           Initial URL to open
  --viewport <WxH>      Initial viewport size, e.g. 1280x720 (default: 1280x720)
  --dark                Start pages in prefers-color-scheme: dark
  --allow-file          Allow opening file:// URLs (disabled by default)
  --timeout-ms <MS>     Default page timeout in ms (default: 30000)
  --app                 Try launching UI in an app-mode desktop window (Edge/Chrome)
  --no-open             Do not open a browser window automatically
  -h, --help            Show this help message
  -v, --version         Print version

Environment:
  BLOOD_BROWSER_BIN     Default path to the blood-browser executable
`;

export function parseViewport(raw) {
  if (typeof raw !== 'string') throw new Error('Viewport must be WIDTHxHEIGHT');
  const m = raw.trim().match(/^(\d{2,5})[xX,](\d{2,5})$/);
  if (!m) throw new Error(`Invalid viewport "${raw}". Expected WIDTHxHEIGHT (e.g. 1280x720).`);
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width < 200 || width > 4096 || height < 200 || height > 4096) {
    throw new Error(`Viewport ${width}x${height} out of supported range (200..4096).`);
  }
  return { width, height };
}

export function isLoopbackHost(host) {
  const clean = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === 'localhost' || clean === '::1') return true;
  if (isIP(clean) === 4 && clean.startsWith('127.')) return true;
  return false;
}

export function parseArgs(argv, env = process.env) {
  const opts = {
    bin: env.BLOOD_BROWSER_BIN || '',
    mode: 'auto',
    host: '127.0.0.1',
    port: 0,
    url: '',
    viewport: { width: 1280, height: 720 },
    dark: false,
    allowFile: false,
    timeoutMs: 30000,
    open: true,
    appMode: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
      continue;
    }
    if (arg === '-v' || arg === '--version') {
      opts.version = true;
      continue;
    }
    if (arg === '--dark') {
      opts.dark = true;
      continue;
    }
    if (arg === '--allow-file') {
      opts.allowFile = true;
      continue;
    }
    if (arg === '--no-open') {
      opts.open = false;
      continue;
    }
    if (arg === '--open') {
      opts.open = true;
      continue;
    }
    if (arg === '--app') {
      opts.appMode = true;
      opts.open = true;
      continue;
    }

    const eq = arg.indexOf('=');
    const hasEq = eq !== -1 && arg.startsWith('--');
    const name = hasEq ? arg.slice(0, eq) : arg;
    const takeValue = () => {
      if (hasEq) return arg.slice(eq + 1);
      if (i + 1 >= argv.length) throw new Error(`Option ${name} requires a value`);
      i += 1;
      return argv[i];
    };

    switch (name) {
      case '--bin':
        opts.bin = takeValue();
        break;
      case '--mode': {
        const mode = takeValue().toLowerCase();
        if (!['auto', 'cli', 'cdp'].includes(mode)) {
          throw new Error(`Invalid --mode "${mode}". Use auto, cli, or cdp.`);
        }
        opts.mode = mode;
        break;
      }
      case '--host':
        opts.host = takeValue().trim() || '127.0.0.1';
        break;
      case '--port': {
        const raw = takeValue();
        const port = Number(raw);
        if (!Number.isInteger(port) || port < 0 || port > 65535) {
          throw new Error(`Invalid --port "${raw}". Expected 0..65535.`);
        }
        opts.port = port;
        break;
      }
      case '--url':
        opts.url = takeValue();
        break;
      case '--viewport':
        opts.viewport = parseViewport(takeValue());
        break;
      case '--timeout-ms': {
        const raw = takeValue();
        const ms = Number(raw);
        if (!Number.isInteger(ms) || ms < 500 || ms > 300000) {
          throw new Error(`Invalid --timeout-ms "${raw}". Expected 500..300000.`);
        }
        opts.timeoutMs = ms;
        break;
      }
      default:
        if (arg.startsWith('-')) {
          throw new Error(`Unknown option: ${arg}`);
        }
        if (!opts.url) {
          opts.url = arg;
        } else {
          throw new Error(`Unexpected extra argument: ${arg}`);
        }
        break;
    }
  }

  return opts;
}
