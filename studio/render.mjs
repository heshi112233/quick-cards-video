import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const opts = {
    project: path.join(__dirname, 'presets', 'zhongwai-16-3x4.json'),
    out: null,
    outputName: null,
    previewOnly: false,
    quality: null,
    fps: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preview-only') opts.previewOnly = true;
    else if (a === '--project' && argv[i + 1]) opts.project = path.resolve(argv[++i]);
    else if (a === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === '--output-name' && argv[i + 1]) opts.outputName = argv[++i];
    else if (a === '--quality' && argv[i + 1]) opts.quality = argv[++i];
    else if (a === '--fps' && argv[i + 1]) opts.fps = Number(argv[++i]);
  }
  return opts;
}

const QUALITY_SCALES = {
  '1080p': 1,
  '2k': 1.5,
  '4k': 2,
};

function findFont() {
  const candidates = [
    process.env.QUICK_CARDS_FONT,
    // Windows
    'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf',
    'C:\\Windows\\Fonts\\NotoSansSC-Regular.ttf',
    'C:\\Windows\\Fonts\\SourceHanSansSC-Regular.otf',
    // macOS
    '/Library/Fonts/NotoSansSC-VF.ttf',
    '/System/Library/Fonts/PingFang.ttc',
    '/System/Library/Fonts/Hiragino Sans GB.ttc',
    // Linux
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || null;
}

function whichCmd(cmd) {
  try {
    const out = execSync(process.platform === 'win32' ? `where ${cmd}` : `which ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .split(/\r?\n/)[0]
      .trim();
    return out && fs.existsSync(out) ? out : null;
  } catch {
    return null;
  }
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    // Windows
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    // macOS
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    // Linux
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser', 'chrome', 'msedge', 'microsoft-edge']) {
    const found = whichCmd(cmd);
    if (found) return found;
  }
  throw new Error('未找到可用的 Chrome / Edge / Chromium 浏览器，可通过环境变量 CHROME_PATH 指定');
}

function getMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.js' || ext === '.mjs') return 'text/javascript; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.ttf') return 'font/ttf';
  if (ext === '.otf') return 'font/otf';
  if (ext === '.ttc') return 'font/collection';
  if (ext === '.png') return 'image/png';
  return 'application/octet-stream';
}

function findFfmpeg() {
  const candidates = [
    process.env.FFMPEG_PATH,
    path.resolve(__dirname, '..', 'runtime', 'ffmpeg', 'ffmpeg.exe'),
    path.resolve(__dirname, '..', 'runtime', 'ffmpeg', 'bin', 'ffmpeg.exe'),
    path.resolve(__dirname, '..', 'runtime', 'ffmpeg', 'ffmpeg'),
    path.resolve(__dirname, '..', 'runtime', 'ffmpeg', 'bin', 'ffmpeg'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return 'ffmpeg';
}

const FFMPEG_BIN = findFfmpeg();
const FONT_PATH = findFont();

function startStaticServer(projectDataStr) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/__project__.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(projectDataStr);
        return;
      }
      if (urlPath === '/fonts/NotoSansSC-VF.ttf') {
        if (!FONT_PATH || !fs.existsSync(FONT_PATH)) {
          res.writeHead(404);
          res.end('Font not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': getMime(FONT_PATH), 'Cache-Control': 'max-age=3600' });
        fs.createReadStream(FONT_PATH).pipe(res);
        return;
      }

      const rel = urlPath === '/' ? 'template.html' : urlPath.replace(/^\/+/, '');
      const abs = path.resolve(__dirname, rel);
      if (!abs.startsWith(__dirname) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': getMime(abs), 'Cache-Control': 'no-store' });
      fs.createReadStream(abs).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function waitForDevTools(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find(t => t.type === 'page');
        if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('等待无头浏览器 CDP 端口超时');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

async function writeChunk(stream, buffer) {
  if (!stream.write(buffer)) {
    await new Promise((resolve) => stream.once('drain', resolve));
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rawProject = fs.readFileSync(opts.project, 'utf8');
  const data = JSON.parse(rawProject);

  const aspect = data.meta?.aspect || '3:4';
  const width = data.meta?.width || 1080;
  const height = data.meta?.height || (aspect === '9:16' ? 1920 : 1440);
  const qualityKey = String(opts.quality || data.meta?.quality || '2k').toLowerCase();
  const scale = QUALITY_SCALES[qualityKey] || 1.5;
  const outWidth = Math.round((width * scale) / 2) * 2;
  const outHeight = Math.round((height * scale) / 2) * 2;
  const fps = (opts.fps === 60 || (!opts.fps && Number(data.meta?.fps) === 60)) ? 60 : 30;
  const totalDuration = data.pages.reduce((acc, p) => acc + (Number(p.duration) || 3), 0);
  const totalFrames = Math.round(totalDuration * fps);

  const outDir = opts.out || path.join(__dirname, 'output');
  fs.mkdirSync(outDir, { recursive: true });

  const browserPath = findBrowser();
  const cdpPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcs-chrome-'));
  const { server, port } = await startStaticServer(rawProject);

  let browserProc = null;
  let cdp = null;

  try {
    console.log(`项目: ${opts.project} | 画幅: ${aspect} | 画质: ${qualityKey.toUpperCase()} (${outWidth}x${outHeight}, ${scale}x) | 帧率: ${fps}fps | 时长: ${totalDuration.toFixed(1)}s (${totalFrames} 帧)`);
    console.log(`浏览器: ${browserPath} | FFmpeg: ${FFMPEG_BIN} | 字体: ${FONT_PATH || '回退系统默认黑体'}`);

    const chromeArgs = [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      'about:blank',
    ];
    if (process.platform === 'linux') chromeArgs.push('--no-sandbox');

    browserProc = spawn(browserPath, chromeArgs, { stdio: 'ignore' });

    const wsUrl = await waitForDevTools(cdpPort);
    cdp = new CDPClient(wsUrl);
    await cdp.open();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: false,
    });

    const pageUrl = `http://127.0.0.1:${port}/template.html?render=1&data=/__project__.json`;
    await cdp.send('Page.navigate', { url: pageUrl });

    const readyStart = Date.now();
    while (Date.now() - readyStart < 15000) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: 'Boolean(window.__TEMPLATE_READY__)',
        returnByValue: true,
      });
      if (res?.result?.value === true) break;
      await new Promise(r => setTimeout(r, 100));
    }

    const fontCheck = await cdp.send('Runtime.evaluate', {
      expression: `Array.from(document.fonts).map(f => ({ family: f.family, status: f.status }))`,
      returnByValue: true,
    });
    console.log('字体加载状态:', JSON.stringify(fontCheck?.result?.value));

    async function captureAt(t) {
      await cdp.send('Runtime.evaluate', {
        expression: `window.renderAtTime(${t.toFixed(4)})`,
        returnByValue: false,
      });
      await cdp.send('Runtime.evaluate', {
        expression: `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`,
        awaitPromise: true,
      });
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width, height, scale: 1 },
      });
      return Buffer.from(shot.data, 'base64');
    }

    let cursor = 0;
    const previewJobs = [];
    data.pages.forEach((p, idx) => {
      const dur = Number(p.duration) || 3;
      const fullT = cursor + Math.max(0.6, dur - 0.55);
      previewJobs.push({ name: `preview_page${String(idx + 1).padStart(2, '0')}.png`, t: fullT });
      cursor += dur;
    });
    previewJobs.push({ name: 'preview_stagger.png', t: 0.45 });

    for (const job of previewJobs) {
      const buf = await captureAt(job.t);
      const outPath = path.join(outDir, job.name);
      fs.writeFileSync(outPath, buf);
      console.log(`已输出预览图: ${outPath} (t=${job.t.toFixed(2)}s, ${(buf.length / 1024).toFixed(1)} KB)`);
    }

    if (opts.previewOnly) {
      console.log('PREVIEW_ONLY 模式完成。');
      return;
    }

    const outFile = opts.outputName || data.meta?.outputFile || 'output.mp4';
    const outMp4 = path.join(outDir, outFile);
    console.log(`开始渲染超清 MP4 (${qualityKey.toUpperCase()} ${outWidth}x${outHeight} · ${fps}fps · CRF14 · BT.709): ${outMp4}`);

    const ff = spawn(FFMPEG_BIN, [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(fps),
      '-i', 'pipe:0',
      '-vf', `scale=${outWidth}:${outHeight}:out_color_matrix=bt709:flags=lanczos,format=yuv420p`,
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-preset', 'medium',
      '-crf', '14',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-color_range', 'tv',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-g', String(fps),
      '-r', String(fps),
      '-movflags', '+faststart',
      outMp4,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffErr = '';
    ff.stderr.on('data', (chunk) => { ffErr += chunk.toString(); });
    const ffDone = new Promise((resolve, reject) => {
      ff.on('error', reject);
      ff.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg 退出码 ${code}: ${ffErr.slice(-1000)}`));
      });
    });

    const startTime = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      const png = await captureAt(t);
      await writeChunk(ff.stdin, png);
      if ((f + 1) % 60 === 0 || f === totalFrames - 1) {
        const elapsed = (Date.now() - startTime) / 1000;
        const speed = ((f + 1) / elapsed).toFixed(1);
        console.log(`PROGRESS ${f + 1}/${totalFrames} (${(((f + 1) / totalFrames) * 100).toFixed(1)}%) ${speed}fps`);
      }
    }

    ff.stdin.end();
    await ffDone;
    const sizeMb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
    console.log(`DONE ${outMp4} (${sizeMb} MB)`);
  } finally {
    if (cdp) cdp.close();
    if (browserProc && !browserProc.killed) {
      try { browserProc.kill(); } catch {}
    }
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('渲染失败:', err);
  process.exit(1);
});
