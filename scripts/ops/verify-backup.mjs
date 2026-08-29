import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { run } from './process.mjs'

const input = process.argv[2]
if (!input) throw new Error('Usage: npm run ops:backup:verify -- <backup.dump>')
const backup = path.resolve(input)
if (!fs.existsSync(backup) || fs.statSync(backup).size < 1024) throw new Error('Backup file is missing or empty')
await run('pg_restore', ['--list', backup])
console.log(`Backup verified: ${backup}`)
