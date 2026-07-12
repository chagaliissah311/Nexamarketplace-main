import fetch from 'node-fetch';

async function run() {
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const urls = ['/', '/api/health'];
  for (const u of urls) {
    const url = `${base.replace(/\/$/, '')}${u.startsWith('/') ? u : '/' + u}`;
    try {
      const res = await fetch(url, { timeout: 10000 });
      console.log(url, res.status);
      if (res.status !== 200) process.exitCode = 2;
    } catch (e) {
      console.error('Error fetching', url, e.message || e);
      process.exitCode = 3;
    }
  }
}

run();
