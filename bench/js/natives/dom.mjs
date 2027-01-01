// Writes dom.js: one kernel per native that a library's mount and update use, on a tree outside the document and on
// one inside it. `node dom.mjs > dom.js`, then run.py as for ops.js. Pairs are counted as one operation.
const ops = {
  // reads that give a number, a node with a wrapper or a name
  nodeType: ['', 'u = el.nodeType;'],
  ownerDocument: ['', 'u = el.ownerDocument;'],
  firstChild: ['', 'u = el.firstChild;'],
  nextSibling: ['', 'u = el.nextSibling;'],
  parentNode: ['', 'u = el.parentNode;'],
  isConnected: ['', 'u = el.isConnected;'],
  nodeName: ['', 'u = el.nodeName;'],
  tagName: ['', 'u = el.tagName;'],
  localName: ['', 'u = el.localName;'],
  namespaceURI: ['', 'u = el.namespaceURI;'],
  'nodeValue of text': ['const t1 = el.firstChild.firstChild', 'u = t1.nodeValue;'],
  id: ['', 'u = el.id;'],
  className: ['', 'u = el.className;'],
  'getAttribute hit': ['', "u = el.getAttribute('data-k');"],
  'getAttribute miss': ['', "u = el.getAttribute('title');"],
  hasAttribute: ['', "u = el.hasAttribute('data-k');"],
  'style object': ['', 'u = el.style;'],
  childNodes: ['', 'u = el.childNodes;'],
  'childNodes.length': ['const n = el.childNodes', 'u = n.length;'],
  'childNodes[1]': ['const n = el.childNodes', 'u = n[1];'],
  'NodeList length': ["const n = root.querySelectorAll('b')", 'u = n.length;'],
  'value of input': ["const f = root.querySelector('input'); f.value = 'abc'", 'u = f.value;'],
  'checked of input': ["const f = root.querySelector('input')", 'u = f.checked;'],
  'document.activeElement': ['', 'u = document.activeElement;'],
  contains: ['const c = el.firstChild', 'u = root.contains(c);'],
  // writes
  createElement: ['', "u = document.createElement('div');"],
  createTextNode: ['', "u = document.createTextNode('abc');"],
  createElementNS: ['', "u = document.createElementNS('http://www.w3.org/2000/svg', 'path');"],
  'createElement + appendChild': ['let p = document.createElement("div"); root.appendChild(p)', "if (i % 50 === 0) { root.removeChild(p); p = document.createElement('div'); root.appendChild(p); } u = p.appendChild(document.createElement('div'));"],
  'appendChild, moving': ['const a = root.appendChild(document.createElement("p")), b = root.appendChild(document.createElement("p")), c = document.createElement("i")', 'u = (i & 1 ? a : b).appendChild(c);'],
  'insertBefore, moving': ['const c = document.createElement("i"), x = el.firstChild, y = el.lastChild', 'u = el.insertBefore(c, i & 1 ? x : y);'],
  'removeChild + appendChild': ['const c = el.appendChild(document.createElement("i"))', 'el.removeChild(c); u = el.appendChild(c);'],
  'setAttribute data-': ['const v = ["a", "b"]', "el.setAttribute('data-k', v[i & 1]);"],
  'setAttribute title': ['const v = ["a", "b"]', "el.setAttribute('title', v[i & 1]);"],
  'setAttribute class': ['const v = ["a", "b"]', "el.setAttribute('class', v[i & 1]);"],
  'setAttribute, same': ['', "el.setAttribute('data-k', 'v');"],
  'set + removeAttribute': ['', "el.setAttribute('hidden', ''); el.removeAttribute('hidden');"],
  'className write': ['const v = ["a", "b"]', 'el.className = v[i & 1];'],
  'id write': ['const v = ["a", "b"]', 'el.id = v[i & 1];'],
  'style.width write': ['const s = el.style, v = ["1px", "2px"]', 's.width = v[i & 1];'],
  'style.color write, same': ['const s = el.style; s.color = "red"', 's.color = "red";'],
  'style.setProperty': ['const s = el.style, v = ["1px", "2px"]', "s.setProperty('--a', v[i & 1]);"],
  'textContent write': ['const c = el.firstChild, v = ["abc", "def"]', 'c.textContent = v[i & 1];'],
  'nodeValue write': ['const c = el.firstChild.firstChild, v = ["abc", "def"]', 'c.nodeValue = v[i & 1];'],
  'value write': ["const f = root.querySelector('input'), v = ['abc', 'def']", 'f.value = v[i & 1];'],
  'add + removeEventListener': ['const f = () => 1', "el.addEventListener('click', f); el.removeEventListener('click', f);"],
  'focus, two inputs': ["const f = root.querySelector('input'), g = root.querySelectorAll('input')[1]", '(i & 1 ? f : g).focus();'],
};
const tree = '<p id="x" class="one two" data-k="v"><b>1</b><i>2</i><u>3</u></p><input><input><b></b>';
const out = [`const F = {}; const html = ${JSON.stringify(tree)};
const made = (inside) => { const root = document.createElement('div'); root.innerHTML = html; if (inside) document.body.appendChild(root); return root; };`];
const add = (name, inside, [setup, turn]) => out.push(`F[${JSON.stringify(name)}] = () => { const root = made(${inside}), el = root.firstChild; let u; ${setup}; return () => { for (let i = 0; i < 10000; i++) { ${turn} } return u === null || typeof u !== 'object' ? String(u) : 'object'; }; };`);
add('empty', false, ['', '']);
for (const [name, op] of Object.entries(ops)) { add(name + ' / out', false, op); add(name + ' / in', true, op); }
out.push('const ready = {}; globalThis.__tg = { prepare: (n) => { ready[n] = F[n](); return 1; }, once: (n, k) => { let v; for (let i = 0; i < k; i++) v = ready[n](); return [0, v]; } };');
console.log(out.join('\n'));
