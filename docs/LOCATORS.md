# Native locators

A client can ask for a count, text, form state or accessible name without
installing a selector script in the page. The browser resolves the query
against the current document each time. It keeps no locator handles between
requests. The client decides when to wait, retry, assert or act.

## Query a page

Use a page CDP session. Check `locatorVersion === 1` in the result of
`Browser.getVersion` on the browser connection. Here `page` is a Playwright
page connected to Blood Browser.

```js
const session = await page.context().newCDPSession(page);
const steps = [
  { kind: 'role', role: 'listitem' },
  { kind: 'filter', hasText: 'Large' },
  { kind: 'role', role: 'button', name: 'Buy', exact: true },
];
const result = await session.send('Blood.locate', { steps, operation: 'count' });
console.log(result.value);
```

`Blood.locate` is an extension. Stock Playwright still runs its own
injected selectors through standard CDP. Existing `DOM.querySelector` and
`DOM.querySelectorAll` commands retain their DOM semantics.

By default, the scope is the main document of this target. Give either
`frameId` or `executionContextId` to select another live document in the
target. A removed frame or destroyed context produces an error. Frame
elements are ordinary matches. Queries never enter a frame implicitly.

## Steps

Each step takes the matches of the previous one as its scopes. The first
step starts in the document. Ordinary queries visit light DOM first and
then open shadow trees. Closed roots are excluded. Results are unique
within a step. Each `steps` array is nonempty.

| `kind` | Fields | Meaning |
| --- | --- | --- |
| `role` | `role`, optional `name`, `description`, `exact`, `includeHidden` and state filters | ARIA role, including implicit HTML roles |
| `text` | `value`, optional `exact` | Smallest elements with matching text, including an element scope itself |
| `label` | `value`, optional `exact` | Control by label, `aria-label` or `aria-labelledby` |
| `attr` | `attribute`, `value`, optional `exact` | Attribute such as `alt`, `placeholder`, `title` or a test ID |
| `css` | `value` | CSS string with the extensions below |
| `xpath` | `value` | Element results in the current tree. A leading slash is relative in an element scope |
| `nth` | `index` | Zero-based position. Negative values count from the end |
| `filter` | Optional `hasText`, `hasNotText`, `has`, `hasNot`, `visible` | Keep matches that satisfy every condition |
| `within` | `steps` | Apply a whole subquery separately inside each match |
| `and`, `or` | `steps` | Intersect with or add the results of a query starting at the original scope |

Filters `has` and `hasNot` take step arrays relative to each candidate.
Within a filter the browser checks text first, then `has`, then `hasNot`,
then visibility. Each stage finishes for all candidates before the next
stage begins. This matters when a custom selector changes the document.
Use `or` for a union in document order. For example, the following query
selects a row containing a button whose accessible name starts with “Pay”.

```json
[
  { "kind": "role", "role": "row" },
  { "kind": "filter", "has": [
    { "kind": "role", "role": "button", "name": { "regex": "^Pay", "flags": "i" } }
  ] }
]
```

Names, descriptions, text, labels, attribute values and text filters
accept strings or `{"regex":"…","flags":"…"}`. A string defaults to
a case-insensitive substring. `exact: true` requires case-sensitive
equality. Use it for literal test IDs. Attribute values preserve whitespace.
Text and label strings normalize whitespace, while their regular expressions
match raw text. Role expressions match the normalized accessible string.
Every regex starts at index zero for each candidate.

The raw role selector syntax also allows independent comparisons for
`name` and `description`. Pass all three fields of
`{"value":"STRASSE","operator":"=","caseSensitive":false}` to match
both “Straße” and “STRASSE” by equality. The operators are `=`, `*=`,
`^=`, `$=`, `|=` and `~=`. An explicit comparison overrides `exact`
for that field only.

By default role matching excludes elements hidden from accessibility.
`includeHidden: true` includes them. Boolean filters are `checked`,
`pressed`, `disabled`, `selected` and `expanded`. `checked` and `pressed`
also accept `"mixed"`. `level` is an integer. Incompatible role filters
are errors. Visibility for `filter` and `isVisible` depends on layout,
so a transparent element with a box can be visible.

CSS accepts selector lists, `:scope`, relative combinators, `:visible`,
`:text`, `:text-is`, `:has-text`, `:text-matches` and nested conditions
with `:has`, `:is`, `:where` or `:not`. For example, use
`li:has-text("Large") > button:visible`. Use `:light(…)` to query the
light tree or `:nth-match(…, 2)` to take the second result. These can be
nested, as in `button:is(:nth-match(button, 1), #other)`. Custom script
engines remain the client's responsibility.

Two cases differ from Playwright 1.66.1. In `:scope > li:has(> button)`,
the child inside `:has` is relative to each `li`, not the outer scope.
`span:light(span)` excludes shadow descendants just like `:light(span)`,
even though the first `span` can find them.

The spatial selectors `:near`, `:above`, `:below`, `:left-of` and `:right-of`
use the current bounding boxes and return closer matches first. An optional
last argument limits the distance in CSS pixels. For example,
`button:right-of(label, 30)` looks for buttons up to 30 pixels to the
right of a label. `:near` defaults to 50 pixels. Ties keep their original
order. A comma-separated selector list still produces a union in document
order. Prefer semantic locators when the layout may change.

## Results

A successful operation returns `{"value":…}`. Always check the envelope.
A missing attribute is `{"value":null}`.

| Operation | Value |
| --- | --- |
| `count` | Number of matches, including zero |
| `allTextContents`, `allInnerTexts`, `allTexts`, `allAttributes` | One value per element, including an empty array for zero matches |
| `textContent`, `innerText`, `innerHTML` | DOM property |
| `text` | Selector text including open shadow descendants, excluding script, style, noscript and the document head |
| `getAttribute`, `allAttributes` | Pass the attribute name as the string `arg` |
| `attached`, `isVisible`, `isEnabled`, `isEditable`, `isChecked` | Boolean |
| `checkedState` | Boolean or `"mixed"`, including indeterminate checkboxes |
| `inputValue` | Current input, select or textarea value |
| `role`, `accessibleName`, `accessibleDescription`, `accessibleErrorMessage` | ARIA string |

All scalar reads except `count` are strict. Zero matches return
`{"missing":true}`. Multiple matches return `{"count":3,"samples":[…]}`
with up to three short HTML samples. Unsupported features return
`{"unsupported":true}`. A client can choose a different implementation
for that case. Malformed queries, invalid regular expressions and invalid
reads produce parameter errors. CSS text conditions check their argument
types and regular expressions when a candidate reaches the condition.
For example, `button:text-matches("[")` gives zero matches on a page
without buttons and an error on a page with a button. A failed operation
never returns a partial set of results. Requests allow 128 steps and 16 levels of nested step
arrays. A single CSS expression allows 64 KiB, 12 levels of nested
conditions, 128 groups and 64 compounds per group. The browser checks a
five-second traversal deadline and a budget of 20 million visits. Text
range comparisons share a 128 MiB budget and array replies are limited to
16 MiB. Regular expressions and recursive name references have their own
work limits. Crossing a limit returns an error.

## Pass fresh elements to an action

A `Runtime.callFunctionOn` argument can be `{ bloodLocator: { steps } }`.
The browser resolves it in the function's execution context and supplies
an ordinary array of elements. Resolution and the start of the callback
share one turn. The callback owns strictness, actionability and side
effects. An unsupported selector produces `undefined`, a valid miss
produces `[]` and an invalid selector raises a JavaScript exception before
the callback runs. Resolve again after a wait or navigation.

```js
const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
  executionContextId,
  functionDeclaration: `function (elements) {
    if (elements === undefined) return { unsupported: true };
    return elements.map(el => el.id);
  }`,
  arguments: [{ bloodLocator: { steps } }],
  returnByValue: true,
});
if (exceptionDetails) throw new Error(exceptionDetails.text);
console.log(result.value);
```

For a synchronous guard use `{ bloodLocator: { steps, withState: true } }`.
When `Browser.getVersion` reports `locatorActions: 1`, the callback receives
`{ elements, controls, states }` with aligned arrays. Each
state contains `visible`, `enabled`, `editable` and `checked`. Visibility
describes the matched element. Form state follows its associated control,
including through a label. A non-editable target reports `editable: false`.
`checked` is null for a target without a checked state, otherwise it follows
`isChecked`. For a select element `disabledOptions` lists the disabled
zero-based option indices, including options inside disabled groups.
Use `elements[i]` to hit-test a pointer and `controls[i]` to edit the
associated form field. After scrolling or waiting for stable geometry,
ask for a fresh result before performing the action.

## Extend a locator in a JavaScript realm

With `locatorActions: 1`, a caller can supply a synchronous custom selector
as part of a `Runtime.callFunctionOn` argument. Install a function in the
chosen execution context and pass its global property name as `queryAll`.
The function receives an engine name, a Document or Element scope and the
engine's string argument. Return an array of live elements belonging to
that document. Exceptions propagate to the caller.

```js
await page.evaluate(() => {
  globalThis.queryByKey = (engine, root, value) => {
    if (engine !== 'key') throw Error('Unknown engine ' + engine);
    return [...root.querySelectorAll('[data-key]')].filter(e => e.dataset.key === value);
  };
});
const locator = {
  queryAll: 'queryByKey',
  steps: [
    { kind: 'engine', engine: 'key', value: 'cart' },
    { kind: 'role', role: 'button', name: 'Pay' },
  ],
  operation: 'accessibleName',
};
const reply = await session.send('Runtime.callFunctionOn', {
  executionContextId,
  functionDeclaration: 'observation => observation',
  arguments: [{ bloodLocator: locator }],
  returnByValue: true,
});
```

In this example only the `engine` step calls the supplied function. The
browser refreshes its per-query indexes and runs the remaining steps
natively. An optional `operation` and `arg` supply the same result envelope
as `Blood.locate` to the callback. Omit `operation` to receive elements,
optionally with `withState`. The two options are mutually exclusive.
Frame and world selection belongs to `Runtime.callFunctionOn`.

`Blood.locate` never invokes custom engines. It reports `unsupported`
for `queryAll` or an `engine` step.

## Implementation and tests

The page adapter in `pkg/app/cdp_locator.blood` selects a live document.
`locator_plan.blood` checks the entire request, including branches after a
miss. `locator.blood` evaluates the plan. CSS uses the browser's tokenizer
and cached DOM matchers. XPath reuses the native evaluator. ARIA and text
share the document's labels, live form state and a lazy text index for the
duration of one query. `locator_read.blood` applies strictness and formats
the requested property. `cdp_locator_argument.blood` instead wraps matched
nodes in the receiving realm.

Install the [CDP test dependencies](CDP.md#tests), then run

```sh
node tests/cdp/locators.mjs out/blood-browser
node tests/cdp/locator-argument.mjs out/blood-browser
```

The first script compares element IDs and counts against public Playwright
locators on the same document. It also checks the ordered elements passed
to `Runtime.callFunctionOn`. An optional second executable runs the reference
queries in another browser. The second script checks frame and realm
isolation, stale contexts and replacement of nodes between calls.

## Measure locator reads

Use a release build and the same test dependencies. The arguments after
the executable are row count and measured rounds per path. An optional
last argument specifies a second browser for stock Playwright.

```sh
node tests/cdp/locator-bench.mjs out/blood-browser 500 60 > timings.json
```

Each case starts with a fresh page. The public Playwright locator and
`session.send('Blood.locate', request)` share that page and the same
Playwright connection. The script compares the ordered IDs before timing,
then interleaves calls, varies their order and checks every result. It
reports median, nearest-rank p95 and all measured samples in milliseconds,
along with the platform, versions and SHA-256 hashes of the executables.
The benchmark covers counts, misses, scoped queries, text and attribute
reads, open shadow DOM, spatial selection and list reads.

The exact role/name hit and miss also time `Accessibility.queryAXTree`.
The script checks the returned backend nodes against the reference IDs.
This path returns complete accessibility nodes and counts them in the
client. The other count calls return a number. The optional second browser
uses the public Playwright API and its own copy of the fixture.

The timer includes the client call, protocol round trip and result
delivery. It excludes setup, locator construction, warmup and validation.
These are end-to-end times on a stable document. They do not measure
actionability waits, raw engine CPU time or the duration of a full test.
