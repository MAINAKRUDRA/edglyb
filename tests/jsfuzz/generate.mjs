// Fixed 32-bit stream: no dependence on worker count or previous programs.
export const defaults = {
  arithmetic: 23, branch: 12, shape: 14, array: 12, text: 5, flow: 6,
  closure: 6, call: 7, construct: 4, unwind: 6, iterate: 5
};

export function generate(seed, weights = {}, heat = 96) {
  let state = seed >>> 0;
  function int(n) {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ state >>> 15, state | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) % n;
  }
  const pick = a => a[int(a.length)];
  const coin = () => int(2);
  const dist = Object.entries({...defaults, ...weights});
  const total = dist.reduce((n, [, w]) => n + w, 0);
  if (!Number.isSafeInteger(total) || total < 1 ||
      dist.some(([k,w]) => !Object.hasOwn(defaults,k) || !Number.isSafeInteger(w) || w < 0))
    throw Error('bad weights');
  function choose() {
    let v = int(total);
    return dist.find(([,w]) => (v -= w) < 0)[0];
  }
  const edge = ['0','-0','1','-1','31','32','33','-32','-2147483648','2147483647',
    '2147483648','-2147483649','4294967295','4294967296','9007199254740991',
    '0.5','-1.25','1e-310','1e308','NaN','Infinity','-Infinity',String(int(100)-50)];
  const mixed = edge.concat(['null','undefined','true','false','""','"0"','"-1"','"foo"','"1.2"']);
  const cmp = ['==','!=','===','!==','<','>','<=','>='];
  const ops = ['+','-','*','/','%','+','-','*','|','&','^','<<','>>','>>>',...cmp];
  const lit = () => pick(mixed);
  const op = () => pick(ops);
  const key = pick(['x','field','k'+int(9)]);
  // Touch the actual value, not just its truthiness or low 32 bits.
  const fold = x => `{ let v = ${x};
    s = (s * 33 + (v !== v ? 83 : v === 0 && 1/v < 0 ? 97 :
      typeof v === "string" ? v.length * 31 + (v.charCodeAt(0)|0) :
      v === undefined ? 53 : v === null ? 59 : (+v * 17)|0)) | 0; }`;
  function expr(depth) {
    if (!depth || !int(4)) return pick(['x','y','i','s', lit(), 'x','y']);
    const a=expr(depth-1), b=expr(depth-1);
    return pick([`(${a} ${op()} ${b})`, `(${a} ${op()} ${b})`,
      `(${a} ${op()} ${b})`, `(${pick(['~','!','-','+'])}(${a}))`,
      `(${a} ${pick(cmp)} ${b} ? x : y)`, `(${a} ${pick(['&&','||','??'])} ${b})`]);
  }
  function block(kind) {
    let init='', body='', end='';
    const change = 1+int(8), n = heat+int(17), k=int(13)+1;
    const mutation = `if (i === ${change})`;
    const a=lit(), b=lit();
    switch(kind) {
      case 'arithmetic':
      case 'branch': {
        init=`let x = ${pick(edge)}, y = ${b};`;
        const update=pick(['x++;','--x;','y = i - 4;',`x = ${a};`,`y = ${a};`,'x = (s ^ i);','']);
        const test=pick([`x ${pick(cmp)} ${pick(['y',a,'null','undefined','0'])}`,
          'x','!x','x ?? y',`typeof x === "${pick(['number','string','object','boolean'])}"`]);
        body=`${mutation} { ${update} }
          ${coin()?'y = i % 3 ? y : '+b+';':''}
          ${kind==='branch' ? `if (${test}) ${fold(expr(2))} else ${fold(expr(1))}` :
            fold(coin()?expr(2+int(3)):`x ${op()} y`)}
          ${pick(['x++;','y--;','x = s;', 'x = (x | 0) + 1;', ''])}`;
        end=fold('x');
        break;
      }
      case 'shape': {
        const d = `{configurable:true,get(){hits++;return i+${k}},set(v){hits+=v|0}}`;
        init=`let hits=0, p={${key}:${k}}, o=${pick([`{${key}:1}`,`{a:3,${key}:4}`,'Object.create(p)',`{__proto__:p,${key}:5}`])};`;
        const edit=pick(['o.more=i;',`delete o.${key};`,`delete o.${key}; o.more=3; o.${key}=i;`,
          `Object.defineProperty(o,"${key}",${d});`,`delete o.${key}; Object.setPrototypeOf(o,p); Object.defineProperty(p,"${key}",${d});`,
          `Object.setPrototypeOf(o,{${key}:i}); delete o.${key};`,'Object.freeze(o);',
          `o={z:i,${key}:${a}};`,`Object.defineProperty(o,"${key}",{value:3,writable:false});`]);
        body=`${mutation} { ${edit} }
          ${coin()?`o.${key} ${pick(['=','+=','^='])} i;`:''}
          ${fold(pick([`o.${key}`,`o.${key} + hits`,`o["${key}"]`,`"${key}" in o`]))}`;
        end=fold(`hits + (o.${key}|0)`);
        break;
      }
      case 'array': {
        const typed = !int(3);
        const array=typed ? `new ${pick(['Int8','Uint8Clamped','Uint16','Int32','Uint32','Float32','Float64'])}Array([1,2,3,4])` :
          pick(['[1,2,3,4]','[1,,3,4]','Array(4)','[1,2.5,"3",false]']);
        init=`let arr=${array};`;
        const index=pick(['i&3','i%7','i-3','-1','"-0"','"01"','"2"','String(i&3)','arr.length','i&1 ? -1 : 2','1.5']);
        const edit=typed?'arr[2]=i;':pick(['arr.push(i);','delete arr[1];','arr.length=1;','arr[12]=i;',
          'Object.freeze(arr);','Object.seal(arr);','Object.defineProperty(arr,"1",{get(){return 42}});']);
        body=`let j=${index};
          ${mutation} { ${edit} }
          ${coin()?`arr[j] = ${pick(['i',a,'s+0.5','i*1000'])};`:''}
          ${fold(pick(['arr[j]','arr[j]','arr[j] + arr.length','j in arr']))}`;
        end=fold('arr.length');
        break;
      }
      case 'text': {
        init=`let t=${pick(['"abc"','"ß"','""','"😀"','"a\\u0000b"'])};`;
        body=`let u=t + ${pick(['i','""','(i&1)','t',a])};
          ${mutation} t=u;
          ${fold(pick(['u.length','u.charCodeAt(i%7)','u[i%5]',`u ${pick(cmp)} ${pick(['t','"abc"','t+""','String(i)'])}`,'u.slice(1)']))}`;
        break;
      }
      case 'flow':
        // A table SWITCH in the entry is refused in stage 2a. Exercise it across a call instead.
        init=`function select(x){switch(x){case 0:return 9;case 1:case 2:return x;case 3:return -1;default:return ${k}}}`;
        body=`inner: for(let j=0;j<${k};j++){
          if(j===${int(k)} && (i&1)) ${pick(['continue outer','break outer','continue inner','break'])};
          if(j===i) continue;
          s=(s + select((i+j)%5))|0;
        }`;
        break;
      case 'closure':
        init=`let x=${pick(edge)}, y=1;
          let f=()=>++x, g=v=>{y=v; return x+y};`;
        body=`${mutation} { x=${a}; f=()=>y++; }
          ${fold(pick(['f()+g(i)','g(f())','(x=i,f())','g(i)+f()+x','(()=>{let z=i;return ()=>z+x})()()']))}`;
        end=fold('y');
        break;
      case 'call': {
        const strict=coin();
        init=`function f(x${strict?'':',y=3,...zs'}){${strict?'"use strict";':''}
          return (this===undefined?13:this===globalThis?7:this.k)+(x|0)+${strict?'arguments.length':'y+zs.length'};}
          function r(n){return n>0?n+r(n-1):0}
          let p={m:f},o=Object.create(p);o.k=${k};`;
        body=`${mutation} p.m=${coin()?'r':'f'};
          ${fold(pick(['f()','f(i)','f(i,1,2,3)','f.call(o,i)','o.m(i%6)','r(i%7)','o.m(i%4,2,3)']))}`;
        break;
      }
      case 'construct':
        init=coin()?`class A{constructor(x){this.x=x} m(){return this.x}}
          class B extends A{constructor(x){super(x+${k})} m(){return super.m()+1}}`:
          `function A(x){this.x=x} A.prototype.m=function(){return this.x}; function B(x){A.call(this,x)} B.prototype=Object.create(A.prototype);`;
        body=`let o = i&1 ? new A(i) : new B(i);
          ${fold(pick(['o.m()','o instanceof A','o instanceof B','o.x+o.m()']))}`;
        break;
      case 'unwind':
        init=`let hits=0; function leaf(x){if(x% ${k}===0) throw x+1; return x}
          function mid(x){return leaf(x)+1}
          let o={get x(){hits++; return mid(hits)}};`;
        body=`try {
          ${coin()?'try { s+=mid(i); } finally { hits++; }':''}
          s=(s+${pick(['o.x','mid(i)','leaf(i)'])})|0;
          ${coin()?'if(i&1) continue;':''}
        } catch(e) { s=(s*3+(e|0))|0; } finally { s^=++hits; }`;
        break;
      case 'iterate':
        init=`function* gen(x){try{yield x;yield* [x+1,x+2]}finally{s++}}`;
        body=`let arr=[i,${a},i+2,i+3], j=0;
          for(let item of ${pick(['arr','arr','gen(i)','"xy"','new Set(arr)'])}){
            j++;
            if(j===2){${pick(['arr.length=1;','delete arr[2];','arr.push(i);','break;','continue;'])}}
            ${fold('item')}
          }`;
        break;
    }
    const loop = pick([`outer: for(let i=0;i<${n};i++){${body}}`,
      `outer: for(let i=${n};i>0;i--){${body}}`,
      `let i=-1; outer: while(++i<${n}){${body}}`,
      `let i=-1; outer: do{++i; ${body}}while(i<${n});`]);
    return `{\n${init}\n${loop}\n${end}\n}`;
  }
  const kinds = [choose()];
  if (!int(3)) kinds.push(choose());
  const src = `(function hot(){\nlet s=${int(257)};\n${kinds.map(block).join('\n')}\nreturn s|0;\n})`;
  return {seed, kinds, src};
}
