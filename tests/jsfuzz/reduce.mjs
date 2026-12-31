import {parse} from 'acorn';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {check} from './oracle.mjs';

export const ast = src => parse(src,{ecmaVersion:'latest',preserveParens:true});
function nodes(root, all=[]) {
  all.push(root);
  for(const field of Object.values(root)){
    if(Array.isArray(field)) { for(const child of field) if(child?.type)nodes(child,all); }
    else if(field?.type) nodes(field,all);
  }
  return all;
}
// Large statement chunks first, then singleton deletion, branch lifting,
// subexpression replacement and constants. Always reparse after acceptance.
export function* edits(src){
  const tree=nodes(ast(src));
  const text=n=>src.slice(n.start,n.end);
  const replace=(n,t)=>src.slice(0,n.start)+t+src.slice(n.end);
  for(const n of tree){
    const a=['BlockStatement','Program','ClassBody'].includes(n.type)?n.body:n.type==='SwitchStatement'?n.cases:
      n.type==='SwitchCase'?n.consequent:null;
    if(!a||!a.length)continue;
    for(let width=a.length; width; width=Math.floor(width/2)){
      for(let i=0;i<a.length;i+=width)
        yield src.slice(0,a[i].start)+src.slice(a[Math.min(i+width,a.length)-1].end);
    }
    if(a.length===1&&n.type==='BlockStatement')yield replace(n,text(a[0]));
  }
  // Members of a list go with their comma.
  for(const n of tree){
    for(const list of [n.params,n.arguments,n.properties,n.elements]){
      if(!Array.isArray(list)||list.some(x=>!x))continue;
      for(let i=list.length-1;i>=0;i--)
        yield i ? src.slice(0,list[i-1].end)+src.slice(list[i].end) : src.slice(0,list[0].start)+src.slice(list.length>1?list[1].start:list[0].end);
    }
    if(n.type==='FunctionDeclaration'&&(n.async||n.generator))yield replace(n,text(n).replace(/^async /,'').replace('*',''));
    if(n.type==='AssignmentPattern')yield replace(n,text(n.left));
  }
  for(const n of tree){
    const choices=[];
    if(n.type==='VariableDeclaration' && n.declarations.length>1){
      for(const d of n.declarations)
        choices.push(n.kind+' '+n.declarations.filter(q=>q!==d).map(text).join(',')+';');
    }
    if(n.type==='IfStatement'||n.type==='ConditionalExpression') choices.push(text(n.consequent),n.alternate?text(n.alternate):';');
    if(n.type==='TryStatement'){
      choices.push(text(n.block));
      if(n.finalizer){choices.push(text(n.finalizer)); if(n.handler)choices.push('try '+text(n.block)+text(n.handler));}
    }
    if(n.type==='LabeledStatement'||n.type.endsWith('Statement') && n.body?.type==='BlockStatement')
      choices.push(text(n.body));
    if(n.left && n.right)choices.push(text(n.left),text(n.right));
    if(n.argument && n.type.endsWith('Expression')) choices.push(text(n.argument));
    if(n.type==='ParenthesizedExpression')choices.push(text(n.expression));
    if(n.type==='CallExpression'||n.type==='NewExpression'){
      for(const a of n.arguments) choices.push(text(a));
      choices.push(text(n.callee)+'()');
    }
    if(n.type==='MemberExpression')choices.push(text(n.object));
    if(n.type==='Literal'||n.type.endsWith('Expression')||n.type==='Identifier')
      choices.push('0','1','-1','2','3','4','8','16','32');
    if(n.type==='FunctionExpression' && n.id) yield replace(n.id,'');
    for(const t of choices)if(t.length<n.end-n.start)yield replace(n,t);
  }
}
function signature(r){
  if(r.kind==='compiler')return 'compiler:'+(r.interpreter===r.node)+':'+r.compiled.startsWith('throw:');
  if(r.kind==='engine')return 'engine:'+r.interpreter.startsWith('throw:');
  return r.kind;
}
export function reduce(src, limit=2000) {
  let result=check(src,true);
  if(!['engine','compiler'].includes(result.kind))throw Error('not reproducible: '+JSON.stringify(result));
  const sig=signature(result), tried=new Set([src]);
  let tests=0;
  function accept(t){
    if(t.length>=src.length||tried.has(t))return false;
    tried.add(t);
    try{ast(t);}catch{return false;}
    tests++;
    const r=check(t,true);
    if(signature(r)!==sig||r.compiled?.startsWith('bits:'))return false;
    result=r;src=t;return true;
  }
  outer: while(tests<limit){
    for(const edit of edits(src)){
      if(tests>=limit)break outer;
      if(accept(edit.trim()))continue outer;
    }
    break;
  }
  // Remove cosmetic differences only when re-execution confirms the finding.
  accept(src.split('\n').map(s=>s.trim()).filter(Boolean).join('\n'));
  const again=check(src,true);
  if(signature(again)!==sig || ['node','interpreter','compiled'].some(k=>again[k]!==result[k]))
    throw Error('unstable reduction');
  return {src,tests,...result};
}
const main=process.argv[1]===fileURLToPath(import.meta.url);
if(main&&process.argv[2]==='reduce'){
  const r=reduce(fs.readFileSync(process.argv[3],'utf8').trim());
  console.error({...r,src:undefined});
  console.log(r.src);
}
if(main&&process.argv[2]==='triage'){
  const dir=process.argv[3], dest=path.join(dir,'reduced');
  fs.mkdirSync(dest,{recursive:true});
  const done=path.join(dest,'seeds.jsonl');
  const seen=new Set(fs.existsSync(done)?fs.readFileSync(done,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).seed):[]);
  for(const name of fs.readdirSync(dir).sort()){
    if(!name.startsWith('worker-'))continue;
    const f=path.join(dir,name,'failures.jsonl');
    if(!fs.existsSync(f))continue;
    for(const line of fs.readFileSync(f,'utf8').split('\n').slice(0,-1)){
      const p=JSON.parse(line);
      if(seen.has(p.seed)||!['engine','compiler'].includes(p.kind))continue;
      try{
        const r=reduce(p.src);
        const id=createHash('sha256').update(r.src).digest('hex').slice(0,20);
        if(!fs.existsSync(path.join(dest,id+'.js'))){
          fs.writeFileSync(path.join(dest,id+'.js'),r.src+'\n');
          fs.writeFileSync(path.join(dest,id+'.json'),JSON.stringify({...r,seed:p.seed},null,2));
          console.log(p.seed,id,r.kind,r.interpreter,r.compiled,r.node);
        }
        fs.appendFileSync(done,JSON.stringify({seed:p.seed,id})+'\n');
      }catch(e){console.error(p.seed,e.message);}
    }
  }
}
