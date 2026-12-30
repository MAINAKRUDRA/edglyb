import assert from 'node:assert/strict';

// The expected IDs come from stock Playwright running on the same document.
// IDs are unique even when more than one element has the same accessible name.
export const cases = [];
function probe(label, html, role, options = {}) {
    cases.push({ label, html, steps: [{ kind: 'role', role, ...options }] });
}
const named = name => ({ name, exact: true });

const landmarks = `
<header id="site">Site</header><main><header id="inner">Inner</header></main>
<div id="regionParent" role="region"><header id="region">Region</header></div>
<article><footer id="author">Author</footer></article><footer id="page">Page</footer>
<aside id="outer"><aside id="nested">Nested</aside></aside>
<form id="emptyForm"></form><form id="namedForm" aria-label="Order"></form>
<section id="titleOnly" title="Title"></section><section id="namedSection" aria-labelledby="heading"></section>
<span id="heading">Orders</span><section id="explicit" role="region"></section>`;
probe('only page-level headers are banners', landmarks, 'banner');
probe('only page-level footers are contentinfo', landmarks, 'contentinfo');
probe('nested complementary landmarks', landmarks, 'complementary');
probe('implicit forms require a name', landmarks, 'form');
probe('explicit regions and labelled sections', landmarks, 'region');

const semantics = `
<button id="go" role="presentation">Go</button><button id="inactive" role="presentation" disabled>Inert</button>
<div id="override" role="fake BUTTON link">Submit</div><div id="fallback" role="image button">More</div>
<details id="more"><summary id="summary">More</summary></details>
<a id="anchor" onclick="void 0">Action</a><a id="url" href="">Home</a>
<img id="icon" alt="Icon"><img id="ornament" alt=""><img id="title" alt="" title="Caption">
<svg id="vector"><title>Vector</title></svg><div id="logo" role="img" aria-label="Logo"></div>
<ul role="none" id="list"><li id="item">One</li></ul><div id="orphan" role="listitem">Two</div>`;
probe('presentation conflicts, token fallback and summary', semantics, 'button');
probe('link requires href', semantics, 'link');
probe('img covers SVG and explicit img', semantics, 'img');
probe('SVG title names an image', semantics, 'img', named('Vector'));
probe('empty alt with title', semantics, 'img', named('Caption'));
probe('decorative images and non-focusable presentation', semantics, 'presentation');
probe('list items inherit role none', semantics, 'none');
probe('explicit ARIA listitem need not be owned', semantics, 'listitem');

const fields = `
<input id="plain" placeholder="Search"><input id="pass" type="password" placeholder="Passphrase">
<input id="day" type="date"><input id="color" type="color"><input id="hidden" type="hidden">
<input id="search" type="search" list="missing"><input id="choices" type="search" list="choicesList">
<datalist id="choicesList"><option id="suggestion">Green</option></datalist>
<input id="qty" type="number" placeholder="Quantity"><textarea id="notes" placeholder="Notes"></textarea>
<select id="pick"><option id="one" label="First">One</option><option id="two">Two</option></select>
<select id="multi" multiple><option id="three">Three</option></select>
<input id="send" type="submit" value=""><input id="file" type="file"><input id="photo" type="image" alt="Upload">
<script>document.getElementById('pick').selectedIndex = 1</script>`;
probe('inputs with textbox semantics', fields, 'textbox', { includeHidden: true });
probe('password placeholder', fields, 'textbox', named('Passphrase'));
probe('unresolved datalist', fields, 'searchbox');
probe('resolved datalist and single select', fields, 'combobox');
probe('multiple select and datalist', fields, 'listbox', { includeHidden: true });
probe('spinbutton placeholder', fields, 'spinbutton', named('Quantity'));
probe('option label supersedes option text', fields, 'option', named('First'));
probe('live option selection', fields, 'option', { selected: true });
probe('submit default value', fields, 'button', named('Submit'));
probe('file input button', fields, 'button', named('Choose File'));
probe('image input button', fields, 'button', named('Upload'));

const visible = `
<button id="on">On</button><button id="alpha" style="opacity:0">Alpha</button>
<button id="inert" inert>Inert</button><button id="override" hidden style="display:block">Override</button>
<div hidden><button id="display">Display</button></div><div aria-hidden="TRUE"><button id="hidden">Hidden</button></div>
<div style="visibility:hidden"><button id="off">Off</button><button id="restored" style="visibility:visible">Visible</button></div>
<div style="content-visibility:hidden"><button id="skipped">Skipped</button></div>
<details><summary><button id="first">First</button></summary><button id="closed">Closed</button></details>
<button id="contents" style="display:contents">Contents</button><button id="empty" style="display:contents"></button>
<button id="parent">Save <span hidden>now</span></button>`;
probe('role visibility uses the composed subtree', visible, 'button');
probe('includeHidden returns all role matches', visible, 'button', { includeHidden: true });
probe('name omits a hidden descendant', visible, 'button', named('Save'));
probe('includeHidden also includes descendant text', visible, 'button', { ...named('Save now'), includeHidden: true });

const labels = `
<label for="user" hidden>Account <b hidden>name</b></label><label for="user">here</label>
<input id="user" title="Other">
<label>New <span>password</span><input id="pw" type="password" placeholder="Ignore"></label>
<label for="amount">Count <input id="value" value="old"> total</label><input id="amount" type="number">
<button id="ref" aria-labelledby="first first second" aria-label="Ignore">Other</button>
<span id="first" hidden>Use <b aria-hidden="true">this</b></span><span id="second" aria-labelledby="first">one</span>
<button id="self" aria-labelledby="self second" aria-label="Own">Other</button>
<button id="missing" aria-labelledby="absent">Fallback</button>
<button id="owned" aria-owns="extra">Own</button><span id="extra">ed</span>
<fieldset id="fieldset"><legend hidden>Address</legend></fieldset>
<figure id="figure"><figcaption>Map</figcaption></figure>
<script>document.getElementById('value').value = 'new'</script>`;
probe('all associated labels including hidden ones', labels, 'textbox', named('Account name here'));
probe('wrapping label does not include its control', labels, 'textbox', named('New password'));
probe('embedded control uses its live value', labels, 'spinbutton', named('Count new total'));
probe('IDREF order, deduplication and hidden targets', labels, 'button', named('Use this one'));
probe('self reference uses aria-label', labels, 'button', named('Own one'));
probe('unresolved reference falls back to contents', labels, 'button', named('Fallback'));
probe('aria-owns contributes inline text', labels, 'button', named('Owned'));
probe('hidden legend names a fieldset', labels, 'group', named('Address'));
probe('figcaption names a figure', labels, 'figure', named('Map'));

const words = `
<style>
.before::before { content: "Save "; }
.before::after { content: "!"; display:block; }
.attr::before { content:attr(data-prefix); }
.upper { text-transform:uppercase; }
</style>
<button id="pseudo" class="before">file</button><button id="attr" class="attr" data-prefix="Re">try</button>
<button id="raw" class="upper">Original</button><button id="inline">A<img alt="B">C</button>
<button id="block">A<span style="display:block">B</span>C</button><button id="break">A<br>C</button>
<button id="locale">Straße</button><button id="thin">  Buy&nbsp;\n  red\u200b\u00ad </button>`;
probe('generated content and block spacing', words, 'button', named('Save file !'));
probe('generated attribute content', words, 'button', named('Retry'));
probe('text-transform does not rename a control', words, 'button', named('Original'));
probe('inline alternatives stay inline', words, 'button', named('ABC'));
probe('block boundaries introduce a space', words, 'button', named('A B C'));
probe('br introduces a space', words, 'button', named('A C'));
probe('role case folding is Unicode uppercase', words, 'button', { name: 'STRASSE' });
probe('normalized role whitespace', words, 'button', named('Buy red'));

const states = `
<input id="mixed" type="checkbox" checked><input id="checked" type="checkbox"><input id="off" type="checkbox" checked>
<input id="override" role="checkbox" aria-checked="true">
<div id="ariaMixed" role="checkbox" aria-checked="mixed">Maybe</div><div id="unset" role="checkbox">No</div>
<div id="sw" role="switch" aria-checked="TRUE">On</div>
<button id="pressed" aria-pressed="true" aria-expanded="TRUE">Yes</button>
<button id="partial" aria-pressed="mixed" aria-expanded="false">Maybe</button><button id="plain">Plain</button>
<div role="tab" id="tab" aria-selected="true">Tab</div><div role="tab" id="other">Other</div>
<h2 id="native" aria-level="4">Native</h2><div id="aria" role="heading" aria-level="4">ARIA</div>
<fieldset id="fieldset" disabled><legend><button id="legend">Available</button></legend><button id="control">Off</button></fieldset>
<select id="choices" multiple>
  <option id="selectedDisabled" selected disabled>One</option>
  <optgroup id="disabledGroup" disabled label="Other"><option id="selectedInGroup" selected>Two</option><option id="offInGroup">Three</option></optgroup>
  <option id="available">Four</option>
</select>
<div aria-disabled="true"><button id="inherited">Off</button><button id="enabled" aria-disabled="false">On</button></div>
<div id="notNative" role="button" disabled>On</div>
<script>
document.getElementById('mixed').indeterminate = true;
document.getElementById('override').indeterminate = true;
document.getElementById('checked').checked = true;
document.getElementById('off').checked = false;
</script>`;
probe('checked reads current IDL properties', states, 'checkbox', { checked: true });
probe('indeterminate is distinct from unchecked', states, 'checkbox', { checked: false });
probe('mixed native and custom controls', states, 'checkbox', { checked: 'mixed' });
probe('switch checked state', states, 'switch', { checked: true });
probe('pressed state and expanded state combine', states, 'button', { pressed: true, expanded: true });
probe('mixed is distinct from not pressed', states, 'button', { pressed: false });
probe('expanded false requires an attribute', states, 'button', { expanded: false });
probe('aria selected state', states, 'tab', { selected: true });
probe('selection survives disabled options and groups', states, 'option', { selected: true, disabled: true });
probe('unselected option in a disabled group', states, 'option', { selected: false, disabled: true });
probe('enabled options outside the disabled group', states, 'option', { disabled: false });
probe('group states distinguish fieldsets from optgroups', states, 'group', { disabled: true });
probe('a labelled option group has a name', states, 'group', { ...named('Other'), includeHidden: true });
const options = `
<select><optgroup id="collapsed" label="Items"><option id="inside">A</option></optgroup></select>
<select size="2"><optgroup id="shown" label="Items"><option id="outside">B</option></optgroup></select>
<option id="standalone" style="visibility:hidden">Hidden</option>`;
probe('a collapsed select does not expose an option group box', options, 'group', named('Items'));
probe('hidden groups still have a label', options, 'group', { ...named('Items'), includeHidden: true });
probe('only options inside selects skip the visibility check', options, 'option');
probe('native level wins over ARIA', states, 'heading', { level: 2 });
probe('ARIA level on a custom heading', states, 'heading', { level: 4 });
probe('fieldset exception, inheritance and overrides', states, 'button', { disabled: true });

const table = `
<table id="table"><caption>Invoices</caption><thead id="head"><tr id="labels"><th id="item">Item</th><th id="price">Price</th></tr></thead>
<tbody id="body"><tr id="data"><th id="product">Pen</th><td id="cost">3</td></tr></tbody></table>
<table id="grid" role="grid"><tbody id="gridbody"><tr id="gridrow"><td id="gridcell">Value</td></tr></tbody></table>
<table id="simple"><tbody id="simplebody"><tr id="simplerow"><td id="simplecell">Text</td></tr></tbody></table>`;
probe('table names use captions', table, 'table', named('Invoices'));
probe('table row names include cells', table, 'row', named('Pen 3'));
probe('row headers have adjacent data cells', table, 'rowheader');
probe('column headers by default', table, 'columnheader');
probe('layout tables still have cells', table, 'cell');
probe('grid cells inherit table role', table, 'gridcell');
probe('tbody and thead are rowgroups', table, 'rowgroup');

const inherited = `
<dl id="catalog" role="presentation"><div><dt id="key">Color</dt><dd id="value">Red</dd></div></dl>
<dl><div><dt id="plain">Size</dt><dd id="number">12</dd></div></dl>
<table id="layout" role="presentation"><tbody id="rows" role="rowgroup">
<tr id="row"><td id="cell">Price</td><td id="explicit" role="cell">10</td></tr></tbody></table>`;
for (const role of ['term', 'definition', 'presentation', 'rowgroup', 'row', 'cell'])
    probe('presentation through div and explicit rowgroup: ' + role, inherited, role);

const headers = `
<table><tr><th id="empty">Empty</th><td> </td></tr>
<tr><th id="child">Child</th><td><span></span></td></tr>
<tr><th id="single">Single</th></tr></table>
<table><tr><th id="alone">Alone</th></tr></table>
<table><tr><th id="explicit" scope="row">Explicit</th></tr></table>`;
probe('row headers need a nonempty data cell or an explicit scope', headers, 'rowheader');
probe('a solitary header in a one-row table has no implied role', headers, 'columnheader');

const nativeLabels = `
<span id="source">Alternative</span><label for="control" aria-labelledby="source">Visible</label>
<input id="control"><fieldset id="group"><legend aria-labelledby="source">Visible</legend></fieldset>
<table id="named"><caption aria-labelledby="source">Visible</caption></table>
<button id="direct" aria-labelledby="caption">Text</button><span id="caption" aria-labelledby="source">Direct</span>`;
probe('an associated label can reference another element', nativeLabels, 'textbox', named('Alternative'));
probe('a legend can reference another element', nativeLabels, 'group', named('Alternative'));
probe('a caption can reference another element', nativeLabels, 'table', named('Alternative'));
probe('direct ARIA references do not chain', nativeLabels, 'button', named('Direct'));

const shadow = `
<div id="host" role="button"><span slot="word">Joe</span><button id="unassigned">Light</button></div>
<div id="closed" role="button"></div>
<script>
document.getElementById('host').attachShadow({mode:'open'}).innerHTML =
    '<span>Hello</span><slot name="word">Fallback</slot>!<button id="open" aria-label="Go">Inside</button>';
document.getElementById('closed').attachShadow({mode:'closed'}).innerHTML = '<button id="secret">Secret</button>';
</script>`;
probe('unassigned children and closed shadow trees', shadow, 'button');
probe('open shadows and hidden light children', shadow, 'button', { includeHidden: true });
probe('assigned slot text contributes to host name', shadow, 'button', { name: 'Hello Joe' });
probe('role in an open shadow root', shadow, 'button', named('Go'));


const reordered = `
<label id="labelBefore" for="ordered">First</label>
<input id="ordered">
<label id="labelAfter" for="ordered">Second</label>
<script>document.body.prepend(document.getElementById('labelAfter'))</script>`;
probe('labels in DOM order after script edits', reordered, 'textbox', named('Second First'));

const overrides = `
<button id="fromIds">Default</button><span id="one">One</span><span id="two">Two</span>
<x-toggle id="custom"></x-toggle>
<script>
document.getElementById('fromIds').ariaLabelledByElements = [
    document.getElementById('two'), document.getElementById('one')
];
customElements.define('x-toggle', class extends HTMLElement {
    constructor() {
        super();
        const internals = this.attachInternals();
        internals.role = 'button';
        internals.ariaLabel = 'Custom';
    }
});
</script>`;
probe('labelledBy elements assigned by script', overrides, 'button', named('Two One'));
probe('only roles exposed as DOM attributes count', overrides, 'button');

const alternatives = `
<div id="unvalued" role="button">A<input type="range">Z</div>
<div id="valued" role="button">A<input type="range" value="12" aria-valuenow="42">Z</div>
<div id="select" role="button">A<select multiple><option label="One">First</option></select>Z</div>
<input id="unknown" type="unknown" placeholder="Type here">
<blockquote id="quote" aria-label="Quotation">Text</blockquote>
<form id="empty" aria-label=""></form>`;
probe('embedded ranges do not invent values', alternatives, 'button', named('A Z'));
probe('ARIA value overrides range markup', alternatives, 'button', named('A 42 Z'));
probe('embedded selects use option names', alternatives, 'button', named('A One Z'));
probe('unknown input types fall back to text', alternatives, 'textbox', named('Type here'));
probe('blockquote may have an explicit name', alternatives, 'blockquote', named('Quotation'));
probe('an empty aria-label still gives a form its role', alternatives, 'form');

const described = `
<button id="description" aria-description="Note">Note</button>
<button id="help" aria-describedby="hint detail" title="Other">OK</button>
<span id="hint" hidden>Help <em hidden>via</em></span><span id="detail">Others</span>
<button id="title" title="Hint">OK</button><button id="empty" aria-describedby="missing" title="Hint">OK</button>
<button id="nested" aria-describedby="fromLabel suffix">OK</button>
<span id="fromLabel" aria-labelledby="suffix">Ignored</span><span id="suffix">Suffix</span>
<button id="controlDescription" aria-describedby="field">OK</button>
<input id="field" placeholder="Field name" value="Value">`;
probe('aria-description string', described, 'button', { description: 'Note', exact: true });
probe('describedby order and hidden targets', described, 'button', { description: 'Help via Others', exact: true });
probe('unresolved describedby blocks title fallback', described, 'button', { description: 'Hint', exact: true });
probe('describedby targets can have their own labels', described, 'button', { description: 'Suffix Suffix', exact: true });
probe('control descriptions use the name of the referenced control', described, 'button', { description: 'Field name', exact: true });

const displayContents = `
<div aria-hidden="true"><button style="display:contents" id="text">Shown text</button>
<button style="display:contents" id="element"><span>Excluded element</span></button></div>
<button style="display:contents" id="emptyChild"><span></span></button>
<select style="content-visibility:hidden"><option id="option">Choice</option></select>`;
probe('display contents considers text boxes and child visibility', displayContents, 'button');
probe('options have no principal visibility box', displayContents, 'option');

// DOM depth is independent of ARIA reference depth. Use more than 64
// wrappers for each path, including a display:contents chain with no box.
const wrap = (text, depth = 96, attrs = '') =>
    ('<span' + attrs + '>').repeat(depth) + text + '</span>'.repeat(depth);
const deep = `
<style>.marker::before { content: 'pre '; } .marker::after { content: ' post'; }</style>
<button id="outer">${wrap('Deep', 180)}</button>
<button id="generated">A${wrap('<span style="display:inline-block" class="marker">inside</span>')}Z</button>
<button id="display" style="display:contents">${wrap('<span>Contents</span>', 80, ' style="display:contents"')}</button>
<button id="hidden" style="display:contents">${wrap('<span hidden>Absent</span>', 80, ' style="display:contents"')}</button>
<span id="label" hidden>${wrap('Hidden label')}</span><button aria-labelledby="label" id="referred">Fallback</button>
<button id="title">${wrap('<span title="Fallback"></span>')}</button>
<button id="cycle" aria-owns="cycle">Cycle</button>
<div id="host" role="button"><span slot="word">Slot</span></div>
<script>document.getElementById('host').attachShadow({mode:'open'}).innerHTML =
    ${JSON.stringify(wrap('<slot name="word"></slot>'))}</script>`;
probe('deep inline contents retain the leaf text', deep, 'button', named('Deep'));
probe('deep contents preserve pseudo text and inline-block boundaries', deep, 'button', named('A pre inside post Z'));
probe('display contents can be nested beyond 64 wrappers', deep, 'button', named('Contents'));
probe('deep hidden contents stay excluded', deep, 'button');
probe('deep references to hidden labels', deep, 'button', named('Hidden label'));
probe('a deep empty leaf can contribute its title', deep, 'button', named('Fallback'));
probe('an ownership cycle contributes its text only once', deep, 'button', named('Cycle'));
probe('a deeply nested slot names its host', deep, 'button', named('Slot'));

// Direct reads preserve interior non-breaking spaces. Matching subsequently
// normalizes them, e.g. getByRole('button', { name: 'Buy red' }).
export async function checkAriaReads(page, send) {
    const read = async (id, operation, expected) => {
        const reply = await send([{ kind: 'css', value: '#' + id }], operation);
        assert.equal(reply.value, expected, operation + ' on #' + id);
    };
    await page.setContent(states);
    for (const id of ['mixed', 'override']) {
        await read(id, 'isChecked', await page.locator('#' + id).isChecked());
        await read(id, 'checkedState', 'mixed');
    }
    await read('selectedInGroup', 'isEnabled', false);
    await read('fieldset', 'isEnabled', true);
    await page.setContent(deep);
    await read('outer', 'accessibleName', 'Deep');
    await read('generated', 'accessibleName', 'A pre inside post Z');
    await read('display', 'accessibleName', 'Contents');
    await read('hidden', 'accessibleName', '');
    await page.setContent(reordered);
    await read('ordered', 'accessibleName', 'Second First');
    await page.evaluate(() => document.body.append(document.getElementById('labelAfter')));
    await read('ordered', 'accessibleName', 'First Second');
    await page.setContent(`
        <button id="word" title="Hint"> Buy&nbsp;\n red\u200b\u00ad </button>
        <button id="labelled" aria-describedby="hint detail" title="Other">OK</button>
        <span id="hint" hidden>Help <em hidden>via</em></span><span id="detail">Others</span>
        <input id="required" required aria-errormessage="error">
        <span id="error" hidden>Invalid <span>field.</span></span>
        <button id="missing" aria-describedby="absent" title="Other">OK</button>
        <button id="invisible" hidden aria-label="Hidden" aria-description="Note">OK</button>
        <input id="blank" aria-labelledby="nothing" placeholder="Ignored"><span id="nothing"></span>`);
    await read('word', 'accessibleName', 'Buy\u00a0 red');
    await read('word', 'accessibleDescription', 'Hint');
    await read('labelled', 'accessibleDescription', 'Help via Others');
    await read('missing', 'accessibleDescription', '');
    await read('invisible', 'accessibleName', '');
    await read('invisible', 'accessibleDescription', 'Note');
    await read('blank', 'accessibleName', '');
    await read('required', 'accessibleErrorMessage', 'Invalid field.');
    await page.evaluate(() => { document.getElementById('required').value = 'valid'; });
    await read('required', 'accessibleErrorMessage', '');

    // Each legend starts a separate naming algorithm. If a pathological
    // reference chain reaches the work limit, never mistake it for no name.
    await page.setContent('<fieldset id="limit"><legend>' + '<fieldset><legend>'.repeat(70)
        + 'Deep' + '</legend></fieldset>'.repeat(71));
    await assert.rejects(send([{ kind: 'css', value: '#limit' }], 'accessibleName'), /work limit/);
    await assert.rejects(send([{ kind: 'role', role: 'group', name: '', exact: true }], 'count'), /work limit/);
}
