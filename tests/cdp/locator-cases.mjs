// Compare node identities in order, not just counts or the first match.
// Always build the expected query through the public Playwright API.
const pattern = v => typeof v === 'object' && v !== null ? new RegExp(v.regex, v.flags) : v;

export function reference(page, steps) {
  let query = page;
  for (const step of steps) {
    const { kind, value, exact } = step;
    switch (kind) {
      case 'css': case 'xpath':
        query = query.locator(kind + '=' + value);
        break;
      case 'role': {
        const { kind, role, name, description, ...options } = step;
        query = query.getByRole(role, { ...options, name: pattern(name), description: pattern(description) });
        break;
      }
      case 'text': query = query.getByText(pattern(value), { exact }); break;
      case 'label': query = query.getByLabel(pattern(value), { exact }); break;
      case 'attr': {
        const method = { title: 'getByTitle', alt: 'getByAltText', placeholder: 'getByPlaceholder', 'data-testid': 'getByTestId' }[step.attribute];
        query = query[method](pattern(value), { exact });
        break;
      }
      case 'filter':
        query = query.filter({
          visible: step.visible,
          hasText: pattern(step.hasText), hasNotText: pattern(step.hasNotText),
          has: step.has && reference(page, step.has), hasNot: step.hasNot && reference(page, step.hasNot),
        });
        break;
      case 'nth': query = query.nth(step.index); break;
      case 'and': case 'or': query = query[kind](reference(page, step.steps)); break;
      case 'within': query = query.locator(reference(page, step.steps)); break;
      default: throw new Error('Missing reference for ' + kind);
    }
  }
  return query;
}

const css = value => ({ kind: 'css', value });
const xpath = value => ({ kind: 'xpath', value });
const nth = index => ({ kind: 'nth', index });
const role = (role, options = {}) => ({ kind: 'role', role, ...options });
const filter = options => ({ kind: 'filter', ...options });
const text = value => ({ kind: 'text', value });
const nested = (kind, ...steps) => ({ kind, steps });
const attr = (attribute, value, exact = false) => ({ kind: 'attr', attribute, value, exact });

export const cases = [];
function probe(html, label, ...steps) { cases.push({ label, html, steps }); }
const list = `<ul id="tasks">
  <li id="a"><span id="one">Open</span><button id="run" data-testid="run" aria-describedby="hint">Start</button></li>
  <li id="b"><span id="two">Paused</span><button id="resume" disabled>Start</button></li>
  <li id="c" hidden><span id="three">Done</span></li>
</ul><i id="hint">Bill to card</i><img id="photo" alt="Cover">
<input id="search" placeholder="Find tasks"><div id="x" data-testid="Run"></div>`;
const rows = css('li');
const buttons = role('button', { name: { regex: '^start$', flags: 'i' } });
probe(list, 'test id is exact and case sensitive', attr('data-testid', 'run', true));
probe(list, 'test id regexp', attr('data-testid', { regex: 'run', flags: 'i' }, true));
probe(list, 'alt attribute', attr('alt', 'cov'));
probe(list, 'placeholder regexp', attr('placeholder', { regex: '^Find' }));
probe(list, 'role description', role('button', { description: 'to card' }));
probe(list, 'role description regexp', role('button', { description: { regex: '^bill', flags: 'i' } }));
probe(list, 'multiple filters with relative has', rows, filter({ has: [buttons], hasNotText: { regex: 'open', flags: 'i' } }));
probe(list, 'relative hasNot', rows, filter({ hasNot: [buttons] }));
probe(list, 'nested filter', css('ul'), filter({ has: [rows, filter({ has: [role('button', { disabled: true })] })] }));
probe(list, 'visible filter', rows, filter({ visible: true }));
probe(list, 'hidden filter', rows, filter({ visible: false }));
probe(list, 'empty positive text filter', rows, filter({ hasText: '' }));
probe(list, 'empty negative text filter', rows, filter({ hasNotText: '' }));
probe(list, 'existing locator relative to each match', rows, nested('within', buttons, nth(0)));
probe(list, 'different paths to one element', css('li, ul'), buttons);
probe(list, 'text includes its scope', css('#run'), text('Start'));
probe(list, 'role excludes its scope', css('#run'), buttons);
probe(list, 'intersection keeps left order', rows, nested('and', css('#b')));
probe(list, 'union removes overlaps and uses DOM order', rows, nth(-1), nested('or', rows, nth(0)), nested('or', css('#c')));
probe(list, 'union after a miss', rows, nth(20), nested('or', css('#a')));
probe(list, 'negative index', rows, nth(-2));
probe(list, 'negative index out of bounds', rows, nth(-20));
probe(list, 'relative child XPath', rows, nth(0), xpath('//button'));
probe(list, 'XPath drops text nodes', xpath('//li/node()'));
probe(list, 'XPath can ascend', text('Paused'), xpath('ancestor::ul'));
probe(list, 'XPath parent after nth', rows, nth(1), text('Paused'), xpath('..'));
probe(list, 'native before and after text pseudo', css('li:has-text("Paused") > button:disabled'));
probe(list, 'visibility and text', css('li:visible:has-text("Open") > button'));
probe(list, 'scoped has', css('li:has(> button:disabled)'));
probe(list, 'compound and logical pseudo', css('li:is(#a, #b):not(:has(button:disabled))'));
probe(list, 'combined CSS list', css('button:visible, li:last-child'));
probe(list, 'one-based CSS nth-match', css(':nth-match(button:visible, 2)'));
probe(list, 'a nested nth-match preserves both matches', css('button:is(:nth-match(button, 1), #resume)'));
probe(list, 'nth-match inside a condition', css('button:not(:nth-match(button, 1))'));
probe(list, 'nested nth-match uses its own index', css(':nth-match(:nth-match(button, 2), 1)'));
probe(list, 'nth-match on a parent compound', css('li:nth-match(li, 2) > button'));
probe(list, 'a different nth-match result per scope', rows, css('button:nth-match(button, 1)'));
probe(list, 'nth-match in a list', css(':nth-match(li, 1), :nth-match(li, 3)'));
probe(list, 'nth-match is empty when out of bounds', css('li:nth-match(li, 4)'));
probe(list, 'a nested condition can match the explicit scope', rows, css(':scope > button:not(#b > button)'));
probe(list, 'a nested condition cannot match an implicit scope', rows, css('button:not(#b > button)'));
probe(list, 'a nested condition keeps the ancestor boundary', rows, css(':scope > button:is(ul #b > button)'));
probe(list, 'scope influences nested matching of siblings', css('#a'), css(':scope + li:is(#a + li)'));
probe(list, 'a CSS ancestor must be within scope', css('#tasks'), css('ul span'));
probe(list, 'cannot use ancestors outside scope', css('#tasks'), css('body span'));
probe(list, 'relative combinator', css('#tasks'), css('> li'));
probe(list, 'scope prefix', rows, css(':scope:has-text("Open") > button'));
probe(list, 'the document element has no parent element', css(':scope:has(:scope)'));
probe(list, 'relative adjacent sibling', css('#a'), css('+ li'));
probe(list, 'relative general sibling', css('#a'), css('~ li'));
probe(list, 'scope inside a positive list', css('#a'), css(':is(:scope, #one)'));
probe(list, 'nested scope with another condition', css('#a'), css(':where(:scope):visible'));
probe(list, 'CSS condition on the scope itself', css('#a'), css(':scope:is(li):not(#b)'));
probe(list, 'negative condition on the scope', css('#a'), css(':scope:not(:visible)'));
probe(list, 'relative sibling in a list', css('#a'), css(':is(:scope + li, :scope #one)'));
probe(list, 'explicit sibling and descendant', css('#a'), css(':scope + li > button'));
probe(list, 'sibling visibility', css('#a'), css(':scope ~ li:visible'));
probe(list, 'grouped scope and siblings', css('#a'), css(':scope ~ li, :scope, span, :scope + li'));
probe(list, 'escaped pseudo text is literal', css('[title=":scope, :visible"], #a'));

const shadow = `<main id="box"><p id="host"><em id="light">Light</em></p><em id="later">Else</em>
  <p id="closed"></p></main><script>
  const root = document.querySelector('#host').attachShadow({ mode: 'open' });
  root.innerHTML = '<em id="shadow">Shadow</em><div id="nested"></div>';
  root.getElementById('nested').attachShadow({ mode: 'open' }).innerHTML = '<em id="deep">Deep</em>';
  document.querySelector('#closed').attachShadow({ mode: 'closed' }).innerHTML = '<em id="private">Secret</em>';
</script>`;
for (const value of ['em', 'em, #light', '#host > em', 'main em', 'main:has(em:text("Deep"))', ':nth-match(em, 2)', ':light(em)']) {
  probe(shadow, 'shadow CSS ' + value, css(value));
}
probe(shadow, 'query from a shadow host', css('#host'), css('em'));
probe(shadow, 'a bare positive list orders by document', css(':is(#later, #shadow)'));
probe(shadow, 'a light selector in a list', css(':light(em), #deep'));
probe(shadow, 'a light selector can test an ancestor', css('em:light(#host > em)'));
probe(shadow, 'a nested list can use the light tree', css(':is(:light(em), #deep)'));
probe(shadow, 'nth-match can select an open shadow descendant', css('em:nth-match(em, 3)'));
probe(shadow, 'a positive list filtering an element keeps query order', css('em:is(#later, #shadow)'));
probe(shadow, 'XPath never pierces roots', xpath('//em'));
probe(shadow, 'union orders shadow children', css('#later'), nested('or', css('#deep')), nested('or', css('#shadow')));

const layout = `<div id="hidden" style="visibility:hidden"><b id="visible" style="visibility:visible">Yes</b></div>
<div id="contents" style="display:contents"><i id="item">Inside</i></div>
<div id="text" style="display:contents">Text</div><div id="empty" style="display:contents"></div>
<span id="zero" style="display:inline-block;width:0;height:0"></span>
<details id="details"><summary id="summary">More</summary><span id="collapsed">No</span></details>
<span id="transparent" style="opacity:0">Transparent</span>`;
probe(layout, 'visibility uses layout, independent from ARIA', css('[id]'), filter({ visible: true }));
probe(layout, 'non-visible nodes', css('[id]:not(:visible)'));

// Distances, ties and overlapping boxes are independent of font metrics.
const positions = `<style>
  body { margin: 0 }
  main > * { position: absolute; width: 20px; height: 20px }
</style>
<main id="panel">
  <i id="center" style="left:100px;top:100px"></i>
  <b id="far" style="left:200px;top:100px"></b>
  <b id="left" style="left:70px;top:100px"></b>
  <b id="top" style="left:110px;top:75px"></b>
  <b id="bottom" style="left:90px;top:125px"></b>
  <b id="edge" style="left:120px;top:100px"></b>
  <b id="diagonal" style="left:130px;top:140px"></b>
  <b id="adjacent" style="left:130px;top:100px"></b>
  <b id="overlap" style="left:104px;top:100px"></b>
  <b id="tied" style="left:130px;top:100px"></b>
  <i id="other" title="a, b" style="left:224px;top:100px"></i>
</main>`;
for (const value of [
  ...['above', 'below', 'left-of', 'right-of', 'near'].flatMap(op => [
    'b:' + op + '(#center)', 'b:' + op + '(#center, 10)', 'b:' + op + '(#center, 0)',
  ]),
  'b:near(#center, #other)', 'b:near([title="a, b"], 4)', 'b:near(#center, 9.5)',
  'b:near(:is(#center, #other), 5)', 'b:near(#absent)', 'i:near(#center)',
  ':nth-match(b:right-of(#center), 2)', 'b:near(#center):not(#edge)', 'b:not(:near(#center))',
  'b:right-of(#center):left-of(#other)', 'b:near(#center), b:near(#other)',
  'main:has(b:above(#center, 5))', 'b:is(:near(#center), #far)', 'b:near(#other):visible',
]) probe(positions, 'layout ' + value, css(value));
probe(positions, 'layout relative to element', css('main'), css('b:near(#center)'));
probe(positions, 'a geometric query starts fresh in a filter', css('main'), filter({ has: [css('b:near(#center)')] }));
