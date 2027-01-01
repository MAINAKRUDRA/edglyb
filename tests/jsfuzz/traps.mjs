import fs from 'node:fs';
const list=fs.readFileSync(new URL('traps.txt',import.meta.url),'utf8').split('\n').filter(l=>l.trim()&&!l.startsWith('#')).map(l=>{const [name,...p]=l.trim().split(/\s+/);return [name,new RegExp(p.join(' '))];});
/// The name of a known trap in this text, if there is one.
export const trap=text=>text?list.find(([,p])=>p.test(text))?.[0]:undefined;
