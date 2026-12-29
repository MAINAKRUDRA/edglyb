#!/usr/bin/env node
import { HELP_TEXT, parseArgs } from '../lib/args.mjs';
import { findBinary, probeBinary } from '../lib/binary.mjs';
import { openGuiWindow } from '../lib/browser-open.mjs';
import { createGuiServer } from '../lib/server.mjs';

const VERSION = '0.1.0';

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`blood-browser-gui: ${err.message}\nRun with --help for usage.\n`);
    process.exit(2);
  }

  if (opts.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }
  if (opts.version) {
    process.stdout.write(`blood-browser-gui ${VERSION}\n`);
    return;
  }

  const binPath = findBinary(opts.bin);
  if (!binPath) {
    process.stderr.write(
      'blood-browser-gui: could not find blood-browser executable.\n' +
      'Pass --bin <path> or set BLOOD_BROWSER_BIN.\n',
    );
    process.exit(2);
  }

  const probe = probeBinary(binPath);
  if (!probe.found) {
    process.stderr.write(`blood-browser-gui: executable failed to respond: ${binPath}\n`);
    process.exit(2);
  }

  const defaults = {
    viewport: opts.viewport,
    dark: opts.dark,
    timeoutMs: opts.timeoutMs,
  };

  const gui = await createGuiServer({
    binPath,
    probe,
    mode: opts.mode,
    host: opts.host,
    port: opts.port,
    initialUrl: opts.url,
    defaults,
    allowFile: opts.allowFile,
  });

  const info = gui.engine.getInfo();
  process.stdout.write(
    `Blood Browser GUI running at ${gui.url}\n` +
    `Engine: ${info.label} (${probe.version || 'blood-browser'})\n` +
    `Binary: ${binPath}\n` +
    `Press Ctrl+C to stop.\n`,
  );

  if (opts.open) {
    const opened = openGuiWindow(gui.url, { appMode: opts.appMode });
    if (!opened.opened) {
      process.stderr.write(`Note: could not open browser automatically (${opened.error}). Visit ${gui.url}\n`);
    }
  }

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    process.stdout.write('\nShutting down Blood Browser GUI...\n');
    await gui.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  process.stderr.write(`blood-browser-gui: ${err.message}\n`);
  process.exit(1);
});
