import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const prismaSchema = 'prisma/schema.prisma';
const prismaConfig = 'prisma.config.js';

if (!existsSync(prismaSchema) || !existsSync(prismaConfig)) {
  process.exit(0);
}

const result = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['prisma', 'generate'], {
  stdio: 'inherit',
  env: { ...process.env },
});

if (result.status !== 0) {
  console.warn('Prisma generate skipped during postinstall because it could not run in this environment.');
}
