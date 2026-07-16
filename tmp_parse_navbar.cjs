const fs = require('fs');
const parser = require('@babel/parser');
const code = fs.readFileSync('components/Navbar.jsx', 'utf8');
try {
  parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  console.log('PARSE_OK');
} catch (e) {
  console.error('PARSE_ERR', e.message);
  if (e.loc) {
    console.error('LOC', e.loc.line, e.loc.column);
    const lines = code.split(/\r?\n/);
    const start = Math.max(0, e.loc.line - 5);
    const end = Math.min(lines.length, e.loc.line + 3);
    for (let i = start; i < end; i++) {
      console.error(`${i+1}: ${lines[i]}`);
    }
  }
  process.exit(1);
}
