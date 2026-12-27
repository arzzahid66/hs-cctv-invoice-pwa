// Decode base64 image assets (kept as text in the repo) into PNG files.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const files = {
  'assets/logo.png.b64': 'logo.png',
  'assets/icons_icon-192.png.b64': 'icons/icon-192.png',
  'assets/icons_icon-512.png.b64': 'icons/icon-512.png',
  'assets/icons_icon-maskable-512.png.b64': 'icons/icon-maskable-512.png',
};
for (const [src, dest] of Object.entries(files)) {
  mkdirSync(dirname(dest) || '.', { recursive: true });
  writeFileSync(dest, Buffer.from(readFileSync(src, 'utf8').replace(/\s/g, ''), 'base64'));
  console.log('built', dest);
}
