import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { requireUrl, run } from './process.mjs'

const databaseUrl = requireUrl('BACKUP_DATABASE_URL')
const directory = path.resolve(process.env.BACKUP_DIRECTORY || 'backups')
fs.mkdirSync(directory, { recursive: true })
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
const output = path.join(directory, `nexafriqa-${stamp}.dump`)
await run('pg_dump', ['--format=custom', '--no-owner', '--no-acl', `--file=${output}`, databaseUrl])
const size = fs.statSync(output).size
if (size < 1024) throw new Error(`Backup is unexpectedly small: ${size} bytes`)
console.log(JSON.stringify({ backup: output, bytes: size, createdAt: new Date().toISOString() }))
