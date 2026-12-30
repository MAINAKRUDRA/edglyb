import assert from 'node:assert/strict';

// Compare the native selector results with the unmodified Playwright client.
// Every possible hit has an id, including the shadow descendants.
export const cases = [];
const probe = (label, html, ...steps) => cases.push({ label, html, steps });
const text = (value, exact = false) => ({ kind: 'text', value, exact });
const label = (value, exact = false) => ({ kind: 'label', value, exact });
const title = (value, exact = false) => ({ kind: 'attr', attribute: 'title', value, exact });
const css = value => ({ kind: 'css', value });
const filter = options => ({ kind: 'filter', ...options });
const re = (regex, flags = '') => ({ regex, flags });

const tree = '<main id="shop"><article id="first">Buy <b id="red">Red</b> shoes</article>'
    + '<article id="second" hidden>Buy <span id="blue">Blue</span> shoes</article>'
    + '<article id="third"><span id="buy">Buy</span> again</article></main>';
probe('text chooses the smallest matching elements', tree, text('buY'));
probe('exact text spans element boundaries', tree, text(' Buy  Red shoes ', true));
probe('exact text remains case sensitive', tree, text('buy Red shoes', true));
probe('text includes hidden descendants', tree, text('Blue', true));
probe('hasText keeps matching ancestors', tree, css('article'), filter({ hasText: 'buy' }));
probe('hasNotText sees raw text for regex', tree, css('article'), filter({ hasNotText: re('^buy (red|blue)', 'i') }));
probe('empty literal hasNotText adds no filter', tree, css('article'), filter({ hasNotText: '' }));
probe('whitespace hasNotText is normalized and applied', tree, css('article'), filter({ hasNotText: ' ' }));
probe('text can match its own scope', tree, css('#first'), text('Buy Red shoes', true));
probe('overlapping scopes deduplicate text matches', tree, css('main, article'), text('Buy'));
probe('text-is checks immediate runs', tree, css('article:text-is("Buy")'));
probe('text-is after element children', tree, css('article:text-is("shoes")'));
probe('has-text spans tags', tree, css('article:has-text("red shoes")'));
probe('text-matches accepts flags', tree, css('article:text-matches("^buy blue", "i")'));
probe('text takes CSS escapes', tree, css(':text("B\\75 y")'));

const spacing = '<article id="literal">  Buy\u00a0\n NEW\u200b\u00ad  </article>'
    + '<article id="normal">Buy NEW</article><article id="comment">Bu<!-- gap -->y</article>';
probe('normalize whitespace and remove soft hyphen and zero-width space', spacing, text('Buy\u2002NEW', true));
probe('regex preserves original whitespace', spacing, text(re('^Buy NEW$')));
probe('regex can see formatting characters', spacing, text(re('NEW\u200b\u00ad')));
probe('filters normalize strings', spacing, css('article'), filter({ hasText: '  buy  new   ' }));
probe('text-is joins text across comments', spacing, css('article:text-is("Buy")'));

const unicode = '<button id="german" title="Straße" aria-label="Straße">Straße</button>'
    + '<button id="caps" title="STRASSE" aria-label="STRASSE">STRASSE</button>'
    + '<button id="accent">ÉTÉ</button><button id="astral">😀</button>';
probe('text uses Unicode lowercase', unicode, text('été'));
probe('text lowercasing differs from role uppercasing', unicode, text('strasse'));
probe('labels use Unicode lowercase', unicode, label('strasse'));
probe('attributes use Unicode lowercase', unicode, title('strasse'));
probe('role uses Unicode uppercase', unicode, { kind: 'role', role: 'button', name: 'strasse' });
probe('regex without u counts UTF-16 code units', unicode, text(re('^..$')));
probe('regex with u counts code points', unicode, text(re('^.$', 'u')));
probe('regex supports Unicode properties', unicode, text(re('^\\p{Lu}+$', 'u')));

// A final Greek sigma depends on the letters that follow it. A substring
// query prunes at the parent. CSS :text tests the candidate independently.
const sigma = '<article id="end">ΩΣ</article><article id="middle">ΩΣΑ</article>';
probe('substring query skips a failed ancestor', sigma, text('ΩΣ'));
probe('CSS text tests the candidate in isolation', sigma, css('article:text("ΩΣ")'));
probe('exact text does not prune failed ancestors', sigma, text('ΩΣ', true));

const identical = '<div id="one">Item</div><div id="two">Item</div><div id="three">An Item</div>';
probe('global regex starts fresh for each candidate', identical, text(re('Item', 'g')));
probe('sticky regex starts at the beginning', identical, text(re('Item', 'y')));

const captures = '<article id="umlaut">Äa</article><article id="ring">Åb</article>'
    + '<article id="ascii">Ab</article><article id="absent">Zo</article>';
probe('alternating global and sticky regexes reset captures and input buffers', captures, css('article'),
    filter({ hasText: re('^((Ä)|(Å)|(A))([ab])$', 'gu'), hasNotText: re('Å(.)', 'yu') }));

const attrs = '<button id="raw" title="  Buy   NOW  " aria-label="  Buy   NOW  ">Buy now</button>'
    + '<button id="plain" title="Buy NOW" aria-label="Buy NOW">Buy now</button>';
probe('attribute literals preserve whitespace', attrs, title('buy now'));
probe('attribute exact compares untrimmed text', attrs, title('  Buy   NOW  ', true));
probe('attribute regex preserves whitespace', attrs, title(re('^  buy   now  $', 'i')));
probe('aria-label literals normalize spaces', attrs, label('Buy NOW', true));
probe('aria-label regex preserves whitespace', attrs, label(re('^Buy NOW$')));
probe('role name regex normalizes whitespace', attrs, { kind: 'role', role: 'button', name: re('^Buy NOW$') });

const forms = '<input id="submit" type="submit" value="Pay"><input id="reset" type="RESET" value="Pay">'
    + '<input id="button" type="button" value="Pay"><input id="image" type="image" value="Pay">'
    + '<input id="field" value="Pay"><select id="select"><option id="option">Pay</option></select>'
    + '<textarea id="area">Pay</textarea>';
probe('text sees button values and DOM text only', forms, text('Pay', true));
probe('text-is sees button-like input values', forms, css('input:text-is("Pay")'));
const changed = '<input id="reset" type="reset" value="Old"><input id="button" type="button">'
    + '<textarea id="area">Original</textarea><script>'
    + 'for (const id of ["reset", "button", "area"]) document.getElementById(id).value = "Current"</script>';
probe('button-like inputs use the live value', changed, text('Current', true));
probe('textarea text remains its DOM content', changed, text('Original', true));
probe('text skips head, scripts, styles and noscript',
    '<title>Skip me</title><article id="content"><script type="application/json">Skip me</script>'
    + '<style>/* Skip me */</style><noscript>Skip me</noscript><span id="right">Skip me</span></article>', text('Skip me'));

probe('script and style exclusion is HTML-specific',
    '<svg id="icon"><script id="data" type="text/plain">Marker</script><style id="style">Marker</style></svg>',
    text('Marker', true));

const labels = '<span id="one" aria-label="Other">First</span><span id="two" hidden>Last</span>'
    + '<label for="name">Fallback</label><input id="name" aria-labelledby="one two" aria-label="Fallback">'
    + '<input id="missing" aria-labelledby="absent" aria-label="Fallback">'
    + '<input id="mixed" aria-labelledby="absent&#xC;two">'
    + '<label for="email">E<span hidden>mail</span></label><label for="email">Address</label><input id="email">'
    + '<label>Address <input id="wrapped" aria-label="  "></label>'
    + '<label for="hidden">Address</label><input id="hidden" type="hidden">'
    + '<label for="wrong">Address</label><div id="wrong"></div>';
probe('label references use target text', labels, label('First', true));
probe('label references match separately', labels, label('First Last', true));
probe('label references include hidden elements', labels, label('Last', true));
probe('label reference fallback requires all ids to be missing', labels, label('Fallback', true));
probe('native labels include hidden descendant text', labels, label('Email', true));
probe('multiple and wrapping labels only select controls', labels, label('Address', true));
const references = '<span id="blank"></span><input id="target" aria-labelledby="blank" aria-label="Fallback">'
    + '<button id="self" aria-labelledby="self" aria-label="Fallback">Self</button>';
probe('resolved empty label wins over fallback', references, label(re('^$')));
probe('label can reference its own DOM text', references, label('Self', true));
probe('aria-labelledby supplied as elements',
    '<span id="msg">Message</span><input id="entry" aria-label="Fallback">'
    + '<script>document.getElementById("entry").ariaLabelledByElements = [document.getElementById("msg")]</script>',
    label('Message', true));

const shadow = '<article id="wrap"><div id="host"><span slot="x" id="light">Light</span></div>'
    + '<div id="closed"></div></article><script>'
    + 'document.getElementById("host").attachShadow({mode:"open"}).innerHTML = '
    + '\'<span id="shadow">Before<slot id="slot" name="x">Fallback</slot>After</span>'
    + '<label for="item">Shadow label</label><input id="item">\';'
    + 'document.getElementById("closed").attachShadow({mode:"closed"}).innerHTML = "Secret";</script>';
probe('slot fallback text is searchable', shadow, text('Fallback', true));
probe('text includes light then open shadow content', shadow, text('LightBeforeFallbackAfterShadow label', true));
probe('hasText uses DOM text, including slot fallback', shadow, css('article'), filter({ hasText: 'LightBeforeFallback' }));
probe('closed shadow text stays private', shadow, text('Secret'));
probe('labels resolve within their own shadow root', shadow, label('Shadow label', true));

const nested = '<article id="scope"><div id="host"><span id="light">Light</span></div><i id="tail">A</i></article>'
    + '<script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML = \'<span id="shadow">ΩΣ</span>\'</script>';
probe('substring pruning leaves open shadow queries independent', nested, text('ΩΣ'));
probe('overlapping scopes deduplicate shadow text', nested, css('#scope, #host'), text('ΩΣ'));
probe('host scope can match joined light and shadow text', nested, css('#host'), text('LightΩΣ'));

// Raw role selectors can request equality without case sensitivity and
// substring matching with it. getByRole's exact option couples those choices.
const rolePattern = (field, pattern) => ({ kind: 'role', role: 'button', [field]: pattern });
const equal = { value: 'STRASSE', operator: '=', caseSensitive: false };

export async function checkRolePatterns(page, send) {
  const values = ['Straße', 'STRASSE', 'Straße-Nord', 'Breite Straße', 'Hauptstraße',
    'Straße Büro', '  Straße\u00a0   Büro  ', 'Stra\u00adße-West', '-Ost', ''];
  // Rotate descriptions so an implementation using names for both fails.
  await page.setContent(values.map((name, i) =>
    '<button id="r' + i + '" aria-label="' + name + '" aria-description="'
      + values[(i + 2) % values.length] + '"></button>').join(''));
  const check = async (field, operator, value, caseSensitive) => {
    const selector = 'role=button[' + field + operator + JSON.stringify(value) + (caseSensitive ? ' s]' : ' i]');
    const ids = await page.locator(selector).evaluateAll(nodes => nodes.map(n => n.id));
    if (selector === 'role=button[name="STRASSE" i]') assert.deepEqual(ids, ['r0', 'r1']);
    const step = rolePattern(field, { value, operator, caseSensitive });
    assert.deepEqual(await send([step], 'allAttributes', 'id'), { value: ids }, selector);
  };
  for (const field of ['name', 'description']) {
    for (const op of ['=', '*=', '|=', '^=', '$=', '~=']) {
      await check(field, op, 'STRASSE', false);
      await check(field, op, 'Straße', true);
      await check(field, op, '', false);
    }
    await check(field, '=', '  STRASSE   BÜRO ', false);
    await check(field, '=', 'Straße\u200b  Büro', true);
    await check(field, '~=', 'Straße Büro', true);
  }
}

// Errors are detected while compiling the plan, even after an empty query.
export const invalid = [
  ['role operator requires a value', rolePattern('name', { operator: '=', caseSensitive: false })],
  ['role operator requires a string', rolePattern('name', { ...equal, value: 3 })],
  ['missing role operator', rolePattern('description', { value: 'A', caseSensitive: true })],
  ['unknown role operator', rolePattern('name', { ...equal, operator: '!=' })],
  ['role operator requires case sensitivity', rolePattern('description', { value: 'A', operator: '^=' })],
  ['role case sensitivity must be boolean', rolePattern('name', { ...equal, caseSensitive: 'i' })],
  ['mixed role regex and string pattern', rolePattern('name', { ...equal, regex: 'A' })],
  ['text rejects role operators', text(equal)],
  ['label rejects role operators', label(equal)],
  ['attribute rejects role operators', title(equal)],
  ['text filter rejects role operators', filter({ hasText: equal })],
  ['non-string text', text(5)],
  ['missing regex source', label({ flags: 'i' })],
  ['non-string regex flags', title(re('a', 1))],
  ['malformed regex', text(re('('))],
  ['duplicate regex flags', text(re('a', 'ii'))],
  ['unknown regex flag', text(re('a', 'z'))],
  ['incompatible Unicode flags', text(re('a', 'uv'))],
  ['malformed filter expression', filter({ hasText: re('[') })],
  ['missing CSS argument', css('article:text()')],
  ['trailing CSS comma', css('article:text-matches("a",)')],
].map(([label, step]) => ({ label, steps: [css('#no-such-id'), step] }));

export async function checkTextConditions(page, send) {
  for (const suffix of [':text-is(Buy)', ':has-text("yes", "no")', ':text-matches("(", "g")', ':text-matches("A", "gg")']) {
    const steps = [css('section'), filter({ has: [css('article' + suffix)] })];
    const reference = () => page.locator('section').filter({ has: page.locator('article' + suffix) }).count();
    await page.setContent('<section><i>text</i></section>');
    assert.equal(await reference(), 0);
    assert.deepEqual(await send(steps, 'count'), { value: 0 }, suffix);
    await page.setContent('<section><article>text</article></section>');
    await assert.rejects(reference());
    await assert.rejects(send(steps, 'count'), /Protocol error/);
  }
}
