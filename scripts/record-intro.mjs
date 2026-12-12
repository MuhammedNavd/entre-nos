// Record marketing/intro.html to a WebM file with headless Chrome.
// Usage: node scripts/record-intro.mjs [outName]
// Needs Chrome at the default Windows path, or set CHROME=...
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'marketing', 'intro.html');
const outDir = join(root, 'marketing');
const outName = process.argv[2] ?? 'entre-nos-intro.webm';
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = Number(process.env.INTRO_PORT) || 4321;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(outDir, { recursive: true });

let resolveDone;
const done = new Promise((r) => { resolveDone = r; });

const server = createServer((req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(htmlPath));
    return;
  }
  if (req.method === 'POST' && req.url?.startsWith('/video')) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const file = join(outDir, outName);
      writeFileSync(file, buf);
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('saved');
      console.log(`saved ${file}`);
      console.log(`bytes ${buf.length}`);
      console.log(`audio tracks ${url.searchParams.get('tracks')}, audio peak ${url.searchParams.get('peak')}`);
      // WebM from MediaRecorder marks the Opus audio track in its header.
      console.log(`opus header ${buf.includes(Buffer.from('A_OPUS')) || buf.includes(Buffer.from('Opus')) ? 'found' : 'missing'}`);
      resolveDone(file);
    });
    return;
  }
  res.writeHead(404);
  res.end();
});
await new Promise((r) => server.listen(port, '127.0.0.1', r));
console.log(`serving intro on http://127.0.0.1:${port}`);

const profile = join(tmpdir(), 'entrenos-intro-profile');
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--window-size=1080,1920',
  `--user-data-dir=${profile}`,
  `http://127.0.0.1:${port}/?record=1&name=${encodeURIComponent(outName)}`,
], { stdio: 'ignore' });

const timeout = sleep(70000).then(() => null);
const file = await Promise.race([done, timeout]);

chrome.kill();
server.close();

if (!file) {
  console.error('recording did not finish in time');
  process.exit(1);
}
console.log('done');
process.exit(0);
