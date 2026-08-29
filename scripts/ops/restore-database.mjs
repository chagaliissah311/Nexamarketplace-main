import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { requireUrl, run } from './process.mjs'

if (process.env.CONFIRM_RESTORE !== 'RESTORE_TO_EMPTY_DATABASE') throw new Error('Set CONFIRM_RESTORE=RESTORE_TO_EMPTY_DATABASE to authorize a restore')
const target = requireUrl('RESTORE_DATABASE_URL')
const input = process.argv[2]
if (!input) throw new Error('Usage: npm run ops:restore -- <backup.dump>')
const backup = path.resolve(input)
if (!fs.existsSync(backup)) throw new Error('Backup file not found')
await run('pg_restore', ['--exit-on-error', '--no-owner', '--no-acl', `--dbname=${target}`, backup])
console.log('Restore completed. Run migrations and application smoke tests before promotion.')
