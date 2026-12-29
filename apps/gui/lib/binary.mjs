import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(APP_ROOT, '..', '..');

export function resolveBinaryCandidates(explicitBin = '', env = process.env, cwd = process.cwd()) {
  const isWin = process.platform === 'win32';
  const exe = isWin ? 'blood-browser.exe' : 'blood-browser';
  const list = [];

  if (explicitBin) list.push(resolve(explicitBin));
  if (env.BLOOD_BROWSER_BIN) list.push(resolve(env.BLOOD_BROWSER_BIN));

  // Common local development and checkout locations.
  list.push(
    join(REPO_ROOT, 'out', exe),
    join(REPO_ROOT, exe),
    resolve(REPO_ROOT, '..', exe),
    join(cwd, exe),
    join(cwd, 'out', exe),
  );

  if (isWin && env.LOCALAPPDATA) {
    list.push(join(env.LOCALAPPDATA, 'Programs', 'Blood Browser', exe));
  } else if (env.HOME) {
    list.push(join(env.HOME, '.local', 'bin', exe));
  }

  // Fallback to PATH lookup.
  const pathEnv = env.PATH || '';
  const sep = isWin ? ';' : ':';
  for (const dir of pathEnv.split(sep)) {
    if (dir) list.push(join(dir, exe));
  }

  return [...new Set(list)];
}

export function findBinary(explicitBin = '', env = process.env, cwd = process.cwd()) {
  if (explicitBin) {
    const abs = resolve(explicitBin);
    if (existsSync(abs)) return abs;
    return null;
  }
  const candidates = resolveBinaryCandidates('', env, cwd);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function probeBinary(binPath) {
  if (!binPath) {
    return {
      found: false,
      path: '',
      version: '',
      doctor: '',
      platform: process.platform,
      arch: process.arch,
      capabilities: {
        cli: false,
        cdp: false,
        serve: false,
        mcp: false,
        taggedPdf: false,
        preferMarkdown: false,
        windowsExperimental: false,
      },
    };
  }

  const versionRun = spawnSync(binPath, ['--version'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const version = (versionRun.stdout || versionRun.stderr || '').trim().split(/\r?\n/)[0] || '';

  const helpRun = spawnSync(binPath, ['--help'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const helpText = `${helpRun.stdout || ''}\n${helpRun.stderr || ''}`;

  const doctorRun = spawnSync(binPath, ['doctor'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const doctor = (doctorRun.stdout || doctorRun.stderr || '').trim();

  // Check whether `serve` / `serve --cdp` is actually compiled in this build.
  const serveRun = spawnSync(binPath, ['serve', '--help'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const serveText = `${serveRun.stdout || ''}\n${serveRun.stderr || ''}`;
  const windowsExperimental =
    /not available in the experimental Windows build/i.test(serveText) ||
    /experimental build/i.test(doctor);
  const serveSupported = serveRun.status === 0 && !windowsExperimental;
  const cdpSupported = serveSupported && typeof globalThis.WebSocket === 'function';

  const mcpRun = spawnSync(binPath, ['mcp', '--help'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const mcpText = `${mcpRun.stdout || ''}\n${mcpRun.stderr || ''}`;
  const mcpSupported =
    mcpRun.status === 0 && !/not available in the experimental Windows build/i.test(mcpText);

  // Older releases (e.g. 0.1.12) do not support @FILE syntax for --script/--actions/--spec.
  const atFileProbe = spawnSync(binPath, ['eval', '--html', '<p>x</p>', '--script', '@'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const atFileText = `${atFileProbe.stdout || ''}\n${atFileProbe.stderr || ''}`;
  const atFileSupported = /needs a file name after @/i.test(atFileText);

  // Older releases (e.g. 0.1.12) predate the native `fill` and `check` action verbs.
  const fillProbe = spawnSync(binPath, ['text', '--html', '<input id="q">', '--actions', '[{"fill":"#q","value":"a"}]'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  const fillSupported = fillProbe.status === 0;

  return {
    found: versionRun.status === 0 || helpRun.status === 0,
    path: binPath,
    version,
    doctor,
    platform: process.platform,
    arch: process.arch,
    capabilities: {
      cli: versionRun.status === 0 || helpRun.status === 0,
      cdp: cdpSupported,
      serve: serveSupported,
      mcp: mcpSupported,
      atFile: atFileSupported,
      fillAction: fillSupported,
      taggedPdf: helpText.includes('--tagged-pdf'),
      preferMarkdown: helpText.includes('--prefer-markdown'),
      windowsExperimental,
    },
  };
}
