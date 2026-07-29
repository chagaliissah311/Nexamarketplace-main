import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ENV_FILE = '.env';

function parseEnvFile(path) {
  const content = readFileSync(path, 'utf8');
  const entries = [];
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    let key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!key || key.startsWith('#')) continue;
    entries.push({ key, value });
  }
  return entries;
}

function isPlaceholder(value) {
  return /replace_with_|your_|example\.com|dummy|placeholder|changeme|test_/i.test(value);
}

function runVercelEnv(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['vercel', ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('error', reject);

    child.on('close', (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

async function main() {
  const entries = parseEnvFile(ENV_FILE);
  const environments = ['production', 'preview', 'development'];
  const skipped = [];

  for (const entry of entries) {
    if (isPlaceholder(entry.value)) {
      skipped.push(`${entry.key}=${entry.value}`);
      continue;
    }

    for (const env of environments) {
      const args = [
        'env',
        'add',
        entry.key,
        env,
        '--value',
        entry.value,
        '--force',
        '--yes',
        '--non-interactive',
        '--scope',
        'issah-s-projects',
      ];

      try {
        const result = await runVercelEnv(args);
        const output = result.stdout + result.stderr;
        const ok = result.code === 0 || /added|updated|already/i.test(output);

        if (!ok) {
          console.log(`FAIL ${entry.key} ${env}: ${output.split('\n').slice(-2).join(' ')}`);
        } else {
          console.log(`OK   ${entry.key} ${env}`);
        }
      } catch (err) {
        console.log(`ERR  ${entry.key} ${env}: ${err.message}`);
      }
    }
  }

  if (skipped.length > 0) {
    console.log('\nSKIPPED placeholder values:');
    skipped.forEach((s) => console.log('  ' + s));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
