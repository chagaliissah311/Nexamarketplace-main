import { execSync } from 'child_process';

process.env.NEXT_DISABLE_TURBOPACK = '1';
execSync('npx next build', { stdio: 'inherit' });
