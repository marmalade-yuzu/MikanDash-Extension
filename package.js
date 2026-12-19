import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { zipSync } from 'fflate'
import { sep } from 'node:path'

mkdirSync('dist', { recursive: true })
const files = {}
for (const path of readdirSync('extension', { recursive: true })) {
  if (!statSync('extension/' + path).isFile() || path.startsWith('.')) continue
  files[path.split(sep).join('/')] = readFileSync('extension/' + path)
}
writeFileSync('dist/MikanDash-extension.zip', zipSync(files))
