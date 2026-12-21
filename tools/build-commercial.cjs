const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

const required = [
  'index.html',
  'panel.html',
  'panel.css',
  'panel.js',
  'catalogue.js',
  'livemini-analytics.js',
  'engine',
  'games',
  'gallery',
  'commerce',
  'collectibles',
  'tests/sequences',
];

for (const entry of required) {
  if (!fs.existsSync(path.join(root, entry))) {
    throw new Error('Missing build input: ' + entry);
  }
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const entry of required) {
  const source = path.join(root, entry);
  const target = path.join(dist, entry);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  console.log('Copied: ' + entry);
}

console.log('LiveMini.games production build complete.');
