import fs from 'node:fs';
import path from 'node:path';
import { decode } from '../lab/png.mjs';

const flag = '--protect-fingerprinting';
const html = `<!doctype html><body style="margin:0"><canvas width=8 height=8 style="display:block"></canvas>
<iframe></iframe><script>
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#123456';
  ctx.fillRect(0, 0, 8, 8);
  const other = new OffscreenCanvas(2, 2);
  const gl = document.createElement('canvas').getContext('webgl');
  const gl2 = new OffscreenCanvas(2, 2).getContext('webgl2');
  const bytes = new Uint8Array([1, 2, 3, 4]);
  function read(g) { g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, bytes); }
  function result(fn) { try { fn(); return 'ok'; } catch (e) { return e.name; } }
  window.results = [
    result(() => ctx.getImageData(0, 0, 1, 1)),
    result(() => canvas.toDataURL()),
    result(() => canvas.toBlob(() => {})),
    result(() => other.getContext('2d').getImageData(0, 0, 1, 1)),
    result(() => read(gl)), result(() => read(gl2)),
    result(() => frames[0].document.createElement('canvas').toDataURL())
  ];
  other.convertToBlob().then(() => results.push('ok'), e => results.push(e.name));
</script>`;

export async function fingerprint(run, check, base, dir) {
  for (const enabled of [false, true]) {
    const r = await run('eval', '--html', html, '--wait-function', 'window.results?.length === 8',
      '--script', '[results, bytes.join()]', ...(enabled ? [flag] : []));
    const expected = Array(8).fill(enabled ? 'SecurityError' : 'ok');
    check(`pixel reads with protection ${enabled ? 'on' : 'off'}`,
      r.code === 0 && r.out.toString().trim() === JSON.stringify([expected, enabled ? '1,2,3,4' : '0,0,0,0']),
      r.out + r.err);
  }
  const shot = await run('screenshot', '--html', html, '--viewport', '64x64', flag);
  check('protected canvas still draws in screenshots', shot.code === 0 &&
    decode(shot.out).data.subarray(0, 4).join() === '18,52,86,255', shot.err);

  if (process.platform === 'win32') return;
  const probe = `() => { try { document.createElement('canvas').toDataURL(); return 'allowed'; } catch (e) { return e.name; } }`;
  const agent = await run('agent', '--no-llm', flag, '--allow-private-networks', '--url', `${base}/start`,
    '--task', `!(${probe})()`);
  check('agent applies fingerprint protection after redirect', agent.code === 0 &&
    agent.out.includes('SecurityError'), agent.out + agent.err);
  const file = path.join(dir, 'protected.js');
  fs.writeFileSync(file, `await page.goto(${JSON.stringify(base + '/start')}); return page.evaluate(${probe});`);
  const script = await run('run', file, flag, '--allow-private-networks');
  check('saved script uses launch policy', script.code === 0 &&
    script.out.toString().trim() === 'SecurityError', script.out + script.err);
}
