import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'architecture/boundaries.json'), 'utf8'))
const sourceExtensions = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs'])
const ignored = new Set(['node_modules', '.next', '.git', '.kilo', '.production-nexapay', 'coverage', 'dist', 'build'])
const failures = []

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return []
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) return walk(target)
    return sourceExtensions.has(path.extname(entry.name)) ? [target] : []
  })
}

function relative(file) {
  return path.relative(root, file).replaceAll('\\', '/')
}

function importsOf(source) {
  const imports = []
  const pattern = /(?:from\s*|import\s*\(|require\s*\()\s*["']([^"']+)["']/g
  for (const match of source.matchAll(pattern)) imports.push(match[1])
  return imports
}

const moduleRoot = path.join(root, 'modules')
const moduleNames = fs.readdirSync(moduleRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
for (const moduleName of moduleNames) {
  if (!fs.existsSync(path.join(moduleRoot, moduleName, 'index.js'))) failures.push(`modules/${moduleName}: missing public index.js contract`)
}

const legacyRoutes = new Set(manifest.legacyRouteServiceExceptions)
const adapters = new Set(manifest.compatibilityAdapterExceptions)
const prismaDebt = new Set(manifest.prismaDebt)

for (const file of walk(root)) {
  const name = relative(file)
  const source = fs.readFileSync(file, 'utf8')
  const imports = importsOf(source)
  const inModule = name.startsWith('modules/')
  const isTest = name.startsWith('tests/')
  const inRoute = /^app\/api\/.+\/route\.[jt]sx?$/.test(name)
  const isRepository = /\.repository\.[jt]sx?$/.test(name)

  for (const dependency of imports) {
    const moduleMatch = dependency.match(/^@\/modules\/([^/]+)(?:\/(.+))?$/)
    if (moduleMatch && moduleMatch[2] && !/^index(?:\.js)?$/.test(moduleMatch[2])) {
      if (!isTest && !adapters.has(name)) failures.push(`${name}: private module import '${dependency}'`)
    }
    if (inModule && (dependency.startsWith('@/services/') || dependency.startsWith('@/app/api/'))) {
      failures.push(`${name}: module depends on legacy service or transport '${dependency}'`)
    }
    if (isRepository && (dependency.includes('.service') || dependency.startsWith('@/app/'))) {
      failures.push(`${name}: repository depends on service or transport '${dependency}'`)
    }
    if (inRoute && dependency.startsWith('@/services/') && !legacyRoutes.has(name)) {
      failures.push(`${name}: unregistered legacy service dependency '${dependency}'`)
    }
    if (dependency === '@/lib/prisma' || dependency === '@/lib/prisma.js') {
      const allowed = name === 'lib/prisma.js' || inModule || prismaDebt.has(name) || name.endsWith('.test.js')
      if (!allowed) failures.push(`${name}: direct Prisma access is outside a module and not registered debt`)
    }
  }
}

for (const exception of [...legacyRoutes, ...adapters, ...prismaDebt]) {
  if (!fs.existsSync(path.join(root, exception))) failures.push(`stale architecture exception: ${exception}`)
}

if (failures.length) {
  console.error('Architecture boundary violations:\n')
  failures.forEach((failure) => console.error(`- ${failure}`))
  process.exit(1)
}

console.log(`Architecture boundaries passed for ${moduleNames.length} modules.`)
