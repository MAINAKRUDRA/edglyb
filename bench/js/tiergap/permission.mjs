// Run from the repository root against an instrumented executable.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
const { chromium } = createRequire(new URL('../../../tests/cdp/package.json', import.meta.url))('playwright-core');
const [, , executablePath, mapping] = process.argv;
const sites = JSON.parse(fs.readFileSync(mapping));
const server = http.createServer((req, res) => {
  const name = req.url.slice(1);
  if (name === 'jquery' || name === 'react') {
    const scripts = name === 'jquery' ? ['jquery'] : ['react', 'react-dom', 'kernels'];
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><body>' + scripts.map(s => '<script src="/' + s + '.js"></script>').join(''));
  } else if (['react.js', 'react-dom.js', 'jquery.js', 'kernels.js'].includes(name)) {
    res.setHeader('content-type', 'text/javascript');
    res.end(fs.readFileSync('bench/js/' + (name === 'kernels.js' ? 'tiergap/' : 'fixtures/') + name));
  } else res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath });
try {
  for (const name of ['react_mount', 'react_update', 'jquery']) {
    const page = await browser.newPage();
    const session = await page.context().newCDPSession(page);
    const counts = async () => (await session.send('Blood.counts')).counts;
    await page.goto('http://127.0.0.1:' + server.address().port + '/' + name.split('_')[0]);
    const before = await counts();
    const value = await page.evaluate(n => {
      if (n !== 'jquery') {
        __tg.prepare(n);
        return __tg.once(n, 1)[1];
      }
      const root = $('<ul>').appendTo('body');
      for (let i = 0; i < 40; ++i) {
        $('<li>').addClass(i % 2 ? 'odd' : 'even').append($('<span>').text(i)).appendTo(root);
      }
      return root.find('li.even > span').map(function () { return $(this).text(); }).get().join(',');
    }, name);
    const delta = (await counts()).map((x, i) => x - (before[i] || 0));
    console.log(name, value, Object.fromEntries(delta.flatMap((x, i) => x ? [[sites[i], x]] : [])));
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
