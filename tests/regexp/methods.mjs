// node tests/regexp/methods.mjs JSBENCH [seed] [count] [OTHER]: methods.js in Blood against node, or against another build.
// Against node two things are left out: V8 lets \B and (?<!) hold between the halves of a surrogate pair, and
// reads some of the flag getters less often than the standard says.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'

const [binary, seed = '1', count = '20000', other] = process.argv.slice(2)
const setup = new URL('./methods.js', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'methods-'))
let bad = 0
let total = 0
for (const [i, code] of [...Array(8).keys()].map(k => `cases(${Number(seed) * 8 + k}, ${Math.ceil(count / 8)})`).concat('tampering()').entries()) {
  const file = join(dir, i + '.js')
  writeFileSync(file, `encodeURIComponent(${code}.join('\\n').toWellFormed())`)
  const answer = (path) => decodeURIComponent(JSON.parse(execFileSync(path, ['1', file, setup], { encoding: 'utf8', maxBuffer: 1 << 29 }).split('\t')[3])).split('\n')
  const reference = () => {
    const cx = vm.createContext({})
    vm.runInContext(readFileSync(setup, 'utf8'), cx)
    return decodeURIComponent(vm.runInContext(readFileSync(file, 'utf8'), cx)).split('\n')
  }
  const got = answer(binary)
  const want = other ? answer(other) : reference()
  total += want.length
  want.forEach((line, k) => {
    if (line === got[k] || !other && /^calls |^.*(\\B|\(\?<!).*\/\w*u\w* "/.test(line)) return
    if (++bad > 20) return
    let c = 0
    while (line[c] === got[k]?.[c]) c++
    console.log(`${line.slice(0, 90)}\n  want ${line.slice(Math.max(0, c - 60), c + 60)}\n  got  ${got[k]?.slice(Math.max(0, c - 60), c + 60)}`)
  })
}
console.log({ total, bad })
process.exitCode = bad ? 1 : 0
