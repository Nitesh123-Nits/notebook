// Copies the web app from the repo root into desktop/web so Electron can bundle it.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const out = path.resolve(__dirname, '..', 'web');
const items = ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'vendor', 'fonts', 'icons'];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of items) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
console.log('Copied web app into', out);
