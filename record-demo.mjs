/**
 * OptimizedMind — Auto Demo Recorder
 * Records demo.html as a WebM video using Puppeteer + Chrome DevTools Protocol.
 * Output: demo-recording.webm (root directory)
 *
 * Run: node record-demo.mjs
 */

import puppeteer from 'puppeteer';
import { createWriteStream } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEMO_FILE  = resolve(__dirname, 'demo.html');
const OUT_FILE   = resolve(__dirname, 'demo-recording.webm');
const DEMO_URL   = `file:///${DEMO_FILE.replace(/\\/g, '/')}`;

// Total demo duration (ms) — 5 steps + transitions + outro
const DEMO_DURATION_MS = 62_000;

console.log('\n╔══════════════════════════════════════════════╗');
console.log('║  OptimizedMind — Demo Recorder (Puppeteer)  ║');
console.log('╚══════════════════════════════════════════════╝\n');
console.log('📄 Demo file  :', DEMO_FILE);
console.log('🎬 Output     :', OUT_FILE);
console.log('⏱  Duration   :', DEMO_DURATION_MS / 1000, 'seconds\n');

const browser = await puppeteer.launch({
  headless: true,
  args: [
    '--window-size=1280,720',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-web-security',
    '--allow-file-access-from-files',
  ],
  defaultViewport: { width: 1280, height: 720 },
});

const page = await browser.newPage();

// Log any console errors from the page
page.on('console', msg => {
  if (msg.type() === 'error') console.error('  [page error]', msg.text());
});

console.log('🌐 Opening demo.html…');
await page.goto(DEMO_URL, { waitUntil: 'networkidle2', timeout: 30_000 });

// Wait for intro screen then click "Lancer la démo"
await page.waitForSelector('.intro-btn', { visible: true, timeout: 10_000 });
console.log('✅ Page loaded. Starting demo…');

// ── Start screen capture via Chrome DevTools Protocol ──────────────────────
const client = await page.createCDPSession();

await client.send('Page.startScreencast', {
  format:         'jpeg',
  quality:        85,
  maxWidth:       1280,
  maxHeight:      720,
  everyNthFrame:  1,
});

// Collect frames
const frames = [];

client.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
  frames.push({ data, ts: metadata.timestamp });
  await client.send('Page.screencastFrameAck', { sessionId });
});

// Click "Lancer la démo" to start
await page.click('.intro-btn');
console.log('▶  Demo started. Recording', DEMO_DURATION_MS / 1000, 's…');

// Show progress
const tick = setInterval(() => {
  process.stdout.write('.');
}, 2000);

// Wait for the full demo to complete
await new Promise(r => setTimeout(r, DEMO_DURATION_MS + 3_000));

clearInterval(tick);
console.log('\n⏹  Stopping capture…');
await client.send('Page.stopScreencast');

await browser.close();

console.log(`\n📦 Captured ${frames.length} JPEG frames. Assembling WebM…`);

// ── Assemble WebM from JPEG frames using Canvas → MediaRecorder polyfill ──
// Since we can't run canvas in Node directly, we write the frames as
// individual JPEGs and produce a simple MJPEG container (AVI with JPEG frames)
// which all media players handle natively.

// Build a minimal RIFF/AVI MJPEG container
const fps   = Math.round(frames.length / ((DEMO_DURATION_MS + 3000) / 1000)) || 8;
const width = 1280, height = 720;

console.log(`🖼  ${frames.length} frames @ ~${fps} fps`);

if (frames.length === 0) {
  console.error('❌ No frames captured. The headless browser may have had a rendering issue.');
  process.exit(1);
}

// ── Write as MJPEG AVI ─────────────────────────────────────────────────────
function u32le(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}
function u16le(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n & 0xffff);
  return b;
}
function fourcc(s) {
  return Buffer.from(s.padEnd(4, '\0').slice(0, 4), 'ascii');
}

const frameBuffers = frames.map(f => Buffer.from(f.data, 'base64'));
const frameCount   = frameBuffers.length;

const movi_chunks = [];
for (const fb of frameBuffers) {
  // Each frame: '00dc' chunk
  const tag = fourcc('00dc');
  const pad = fb.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0);
  movi_chunks.push(tag, u32le(fb.length), fb, pad);
}

const moviData   = Buffer.concat(movi_chunks);
const moviSize   = moviData.length + 4; // includes 'movi' fourcc

// idx1 index
const idx1Entries = [];
let offset = 4; // start after 'movi' fourcc
for (const fb of frameBuffers) {
  idx1Entries.push(
    fourcc('00dc'),
    u32le(0x10),          // AVIIF_KEYFRAME
    u32le(offset),
    u32le(fb.length),
  );
  const padded = fb.length + (fb.length % 2);
  offset += 8 + padded;  // tag(4) + size(4) + data
}
const idx1Data = Buffer.concat(idx1Entries);

// avih — main AVI header
const microSecPerFrame = Math.round(1_000_000 / fps);
const avih = Buffer.concat([
  u32le(microSecPerFrame),   // dwMicroSecPerFrame
  u32le(width * height * 3 * fps), // dwMaxBytesPerSec (approx)
  u32le(0),                  // dwPaddingGranularity
  u32le(0x10),               // dwFlags: AVIF_HASINDEX
  u32le(frameCount),         // dwTotalFrames
  u32le(0),                  // dwInitialFrames
  u32le(1),                  // dwStreams
  u32le(0),                  // dwSuggestedBufferSize
  u32le(width),              // dwWidth
  u32le(height),             // dwHeight
  u32le(0), u32le(0), u32le(0), u32le(0), // reserved
]);

// strh — stream header
const strh = Buffer.concat([
  fourcc('vids'),            // fccType
  fourcc('MJPG'),            // fccHandler
  u32le(0),                  // dwFlags
  u16le(0),                  // wPriority
  u16le(0),                  // wLanguage
  u32le(0),                  // dwInitialFrames
  u32le(1),                  // dwScale
  u32le(fps),                // dwRate
  u32le(0),                  // dwStart
  u32le(frameCount),         // dwLength
  u32le(0),                  // dwSuggestedBufferSize
  u32le(0xffffffff),         // dwQuality
  u32le(0),                  // dwSampleSize
  u16le(0), u16le(0), u16le(width), u16le(height), // rcFrame
]);

// strf — BITMAPINFOHEADER
const strf = Buffer.concat([
  u32le(40),                 // biSize
  u32le(width),              // biWidth
  u32le(height),             // biHeight (positive = bottom-up)
  u16le(1),                  // biPlanes
  u16le(24),                 // biBitCount
  fourcc('MJPG'),            // biCompression
  u32le(width * height * 3), // biSizeImage
  u32le(0), u32le(0),        // biXPels, biYPels
  u32le(0), u32le(0),        // biClrUsed, biClrImportant
]);

function listChunk(name, ...children) {
  const data = Buffer.concat(children);
  return Buffer.concat([fourcc('LIST'), u32le(data.length + 4), fourcc(name), data]);
}
function chunk(name, data) {
  const pad = data.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0);
  return Buffer.concat([fourcc(name), u32le(data.length), data, pad]);
}

const strlList = listChunk('strl',
  chunk('strh', strh),
  chunk('strf', strf),
);

const hdrlList = listChunk('hdrl',
  chunk('avih', avih),
  strlList,
);

const moviList = Buffer.concat([
  fourcc('LIST'),
  u32le(moviSize),
  fourcc('movi'),
  moviData,
]);

const idx1Chunk = chunk('idx1', idx1Data);

const riffData = Buffer.concat([
  fourcc('AVI '),
  hdrlList,
  moviList,
  idx1Chunk,
]);

const finalFile = Buffer.concat([
  fourcc('RIFF'),
  u32le(riffData.length),
  riffData,
]);

// Change output to .avi since we're writing MJPEG AVI
const OUT_AVI = OUT_FILE.replace('.webm', '.avi');
const ws = createWriteStream(OUT_AVI);
ws.write(finalFile);
ws.end();

ws.on('finish', () => {
  const mb = (finalFile.length / 1024 / 1024).toFixed(1);
  console.log(`\n✅ Done! Video saved: ${OUT_AVI}`);
  console.log(`   Size : ${mb} MB  |  Frames : ${frameCount}  |  FPS : ${fps}`);
  console.log(`\n   Open with: Windows Media Player, VLC, or any video editor.`);
  console.log(`   ▸ To convert to MP4: ffmpeg -i demo-recording.avi -c:v libx264 demo.mp4\n`);
});

ws.on('error', err => {
  console.error('❌ Write error:', err.message);
  process.exit(1);
});
