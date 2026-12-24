import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateProjectFromScript, generateProjectWithLLM } from './parser.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRESETS_DIR = path.join(__dirname, 'presets');
const TEMPLATES_DIR = path.join(__dirname, 'templates');
const DEFAULT_OUTPUT_DIR = process.env.QUICK_CARDS_OUT
  || (process.platform === 'win32' && fs.existsSync('E:\\AI 生成')
    ? 'E:\\AI 生成\\quick-cards-output'
    : path.join(__dirname, 'output'));
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 4173);
const ACCESS_KEY = String(process.env.ACCESS_KEY || '').trim();

function findFont() {
  const candidates = [
    process.env.QUICK_CARDS_FONT,
    'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf',
    'C:\\Windows\\Fonts\\NotoSansSC-Regular.ttf',
    'C:\\Windows\\Fonts\\SourceHanSansSC-Regular.otf',
    '/Library/Fonts/NotoSansSC-VF.ttf',
    '/System/Library/Fonts/PingFang.ttc',
    '/System/Library/Fonts/Hiragino Sans GB.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || null;
}

const FONT_PATH = findFont();
const JOBS = new Map();

function loadDefaultProject() {
  const fp = path.join(PRESETS_DIR, 'zhongwai-16-3x4.json');
  if (fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, 'utf8'));
  return {
    meta: { aspect: '3:4', width: 1080, height: 1440, fps: 30, theme: 'mint-academic', title: '速查清单', legend: '', legendTeal: '', legendAmber: '', footer: '' },
    pages: [],
  };
}

let stateVersion = 1;
let currentProject = loadDefaultProject();
let draft = {
  title: '',
  script: '',
  aspect: '3:4',
  targetDuration: 18,
  themeMode: 'auto',
  templateMode: 'cards',
  ctaKeyword: '',
};
let agentConfig = {
  mode: 'desktop_cloud',
  paused: false,
  token: '',
  lastTakeoverAt: null,
  lastAgentNote: '',
};

function ensureOutputDir(dir) {
  const target = dir || DEFAULT_OUTPUT_DIR;
  fs.mkdirSync(target, { recursive: true });
  return target;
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
  if (ext === '.mp4') return 'video/mp4';
  return 'application/octet-stream';
}

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    ...extra,
  };
}

function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, corsHeaders({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders }));
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk.toString('utf8');
      if (raw.length > 8 * 1024 * 1024) reject(new Error('请求体过大'));
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function parseCookies(cookieHeader = '') {
  const out = {};
  String(cookieHeader || '').split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  });
  return out;
}

function isLocalDirectRequest(req) {
  // 经过 Cloudflare Tunnel / 反向代理的一律视为远程访问
  if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['cf-ray']) {
    return false;
  }
  const addr = String(req.socket?.remoteAddress || '');
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function isRemoteAuthorized(req) {
  if (!ACCESS_KEY) return true;
  if (isLocalDirectRequest(req)) return true;
  const auth = String(req.headers.authorization || '');
  if (auth === `Bearer ${ACCESS_KEY}`) return true;
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.qcs_auth === ACCESS_KEY) return true;
  return false;
}

function getBaseUrl(req) {
  if (!req) return `http://127.0.0.1:${PORT}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `127.0.0.1:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function renderLoginHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Quick Cards Studio · 远程访问验证</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background: radial-gradient(circle at top, #132A2E 0%, #0D1117 60%);
      color: #E6EDF3;
      font-family: "Microsoft YaHei", system-ui, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .box {
      width: 100%;
      max-width: 390px;
      background: #161B22;
      border: 1px solid #2A3441;
      border-radius: 16px;
      padding: 28px 24px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .badge {
      display: inline-flex;
      align-self: flex-start;
      background: #0F2E2B;
      color: #7CF0E4;
      border: 1px solid #1F7A70;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 700;
    }
    h1 { font-size: 20px; font-weight: 800; }
    p { font-size: 13px; color: #8B949E; line-height: 1.5; }
    input {
      width: 100%;
      background: #0D1117;
      border: 1px solid #30363D;
      border-radius: 10px;
      padding: 12px 14px;
      color: #FFF;
      font-size: 15px;
      outline: none;
    }
    input:focus { border-color: #26C6BA; }
    button {
      width: 100%;
      background: #0D8A82;
      border: none;
      border-radius: 10px;
      padding: 12px;
      color: #FFF;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
    }
    button:hover { background: #12A096; }
    .err { color: #F87171; font-size: 13px; min-height: 18px; }
  </style>
</head>
<body>
  <form class="box" id="form">
    <span class="badge">Quick Cards Studio V2.0</span>
    <h1>请输入远程访问口令</h1>
    <p>为防止陌生人占用本机算力渲染视频，远程访问需要输入口令解锁（本机 127.0.0.1 访问免密）。</p>
    <input type="password" id="pwd" placeholder="输入访问口令" autofocus required />
    <div class="err" id="err"></div>
    <button type="submit">验证并进入工作台</button>
  </form>
  <script>
    document.getElementById('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('err');
      err.textContent = '';
      const key = document.getElementById('pwd').value.trim();
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      if (r.ok) {
        location.reload();
      } else {
        err.textContent = '口令不正确，请重试。';
      }
    });
  </script>
</body>
</html>`;
}

function readThemes() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'themes.json'), 'utf8'));
}

function calcTotalDuration(proj) {
  return Number(((proj?.pages || []).reduce((a, p) => a + (Number(p.duration) || 3), 0)).toFixed(1));
}

function buildPublicState(req) {
  const themes = readThemes();
  const base = getBaseUrl(req);
  return {
    stateVersion,
    studioUrl: base,
    mcpEndpoint: `${base}/mcp`,
    restEndpoint: `${base}/api/agent/execute`,
    stdioCommand: `node "${path.join(__dirname, 'mcp.mjs')}"`,
    outputDir: DEFAULT_OUTPUT_DIR,
    remoteProtected: Boolean(ACCESS_KEY),
    agentConfig: {
      mode: agentConfig.mode,
      paused: agentConfig.paused,
      hasToken: Boolean(agentConfig.token),
      lastTakeoverAt: agentConfig.lastTakeoverAt,
      lastAgentNote: agentConfig.lastAgentNote,
    },
    draft,
    currentProject,
    availableThemes: Object.entries(themes).map(([id, t]) => ({ id, name: t.name, desc: t.desc, swatch: t.swatch })),
  };
}

function buildTakeoverPrompt(req) {
  const base = getBaseUrl(req);
  const hasScript = Boolean(draft.script && draft.script.trim());
  const summaryLines = [
    `请接管本地「Quick Cards Studio 极速数据卡片工作台」完成本期视频策划、排版与渲染。`,
    ``,
    `【连接信息】`,
    `- 工作台地址：${base}`,
    `- HTTP MCP 端点：POST ${base}/mcp`,
    `- REST 接管接口：GET ${base}/api/agent/state | POST ${base}/api/agent/execute`,
    `- Stdio MCP 入口：node "${path.join(__dirname, 'mcp.mjs')}"`,
    `- 默认成片目录：${DEFAULT_OUTPUT_DIR}`,
    ACCESS_KEY ? `- 远程鉴权提示：经由公网链接调用时请在 Header 附带 Authorization: Bearer <远程访问口令>` : ``,
    ``,
    `【当前草稿参数】`,
    `- 标题：${draft.title || '（请根据文案自由拟定高点击标题，≤16字）'}`,
    `- 画幅：${draft.aspect || '3:4'} (${draft.aspect === '9:16' ? '1080×1920' : '1080×1440'})`,
    `- 目标总时长：${draft.targetDuration || 18} 秒`,
    `- 配色策略：${draft.themeMode === 'auto' ? '请根据文案行业与情绪从 6 大主题中选择或自定义 overrides 配色' : draft.themeMode}`,
    `- 评论区关键词：${draft.ctaKeyword || '（请从文案提取或留空）'}`,
    hasScript ? `\n【待生成文案】\n${draft.script.trim()}` : `\n【待生成文案】\n（工作台草稿箱暂空，请先调用 cards_get_state 或向我确认文案）`,
    ``,
    `【标准接管流程】`,
    `1. 调用 cards_get_state 读取最新草稿与 6 大可用主题；`,
    `2. 用你的云端推理能力提炼结构化项目 JSON（严控每卡字数防溢出：name≤14字长名\\n换行、badges≤2枚、teal≤22字、amber以"★ "开头≤14字、body≤32字，所有页 duration 之和精确等于目标总时长，布局可选 grid-2x3 / grid-2x4 / grid-2x2-banner / tier3-special / tier1-overview）；`,
    `3. 调用 cards_apply_project 将项目写回工作台（网页端会立刻无刷新热更新画布）；`,
    `4. 调用 cards_export_preview 导出每页预览 PNG 并逐张检查 0 重叠/0 截断/0 孤字；`,
    `5. 核验无误后调用 cards_render_mp4（wait: true）输出高清 MP4 至 ${DEFAULT_OUTPUT_DIR}。`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
  return summaryLines.join('\n');
}

const AGENT_TOOLS = [
  { name: 'cards_get_state', description: '读取工作台当前草稿（标题/文案/画幅/时长/配色策略）、活跃项目 JSON、版本号及 6 大内置主题。', inputSchema: { type: 'object', properties: {} } },
  {
    name: 'cards_set_draft',
    description: '更新工作台草稿参数（标题、文案、画幅、目标时长、配色策略、评论区关键词）。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        script: { type: 'string' },
        aspect: { type: 'string', enum: ['3:4', '9:16'] },
        targetDuration: { type: 'number' },
        themeMode: { type: 'string' },
        ctaKeyword: { type: 'string' },
      },
    },
  },
  {
    name: 'cards_auto_generate',
    description: '调用工作台内置本地智能解析器，根据当前草稿或传入的文案/标题自动生成项目并热更新网页画布。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        script: { type: 'string' },
        aspect: { type: 'string', enum: ['3:4', '9:16'] },
        targetDuration: { type: 'number' },
        themeMode: { type: 'string' },
        ctaKeyword: { type: 'string' },
      },
    },
  },
  {
    name: 'cards_apply_project',
    description: '【核心回写】由桌面 AI 接管推送完整结构化项目 JSON 到工作台，立即热更新网页预览画布，可选同时存为预设。',
    inputSchema: {
      type: 'object',
      required: ['data'],
      properties: {
        data: { type: 'object', description: '完整项目 JSON（含 meta 与 pages）' },
        saveAsPreset: { type: 'string', description: '可选：保存为 presets/<name>.json' },
        note: { type: 'string', description: '可选：展示给用户的接管状态说明' },
      },
    },
  },
  {
    name: 'cards_set_theme',
    description: '切换工作台当前项目的配色主题（支持 6 大内置预设或自定义 overrides 色值）并实时刷新画布。',
    inputSchema: {
      type: 'object',
      required: ['preset'],
      properties: {
        preset: { type: 'string' },
        overrides: { type: 'object' },
      },
    },
  },
  {
    name: 'cards_set_aspect_and_timing',
    description: '切换当前项目画幅（3:4 或 9:16）或按数组/目标总时长调整每页停留秒数。',
    inputSchema: {
      type: 'object',
      properties: {
        aspect: { type: 'string', enum: ['3:4', '9:16'] },
        pageDurations: { type: 'array', items: { type: 'number' } },
        targetDuration: { type: 'number' },
      },
    },
  },
  {
    name: 'cards_export_preview',
    description: '同步执行无头浏览器预览导出，返回全部 preview_page*.png 绝对路径，供桌面 AI 肉眼审图验收。',
    inputSchema: {
      type: 'object',
      properties: {
        outDir: { type: 'string', description: '可选输出目录' },
      },
    },
  },
  {
    name: 'cards_render_mp4',
    description: '渲染当前项目为高清无声 H.264 MP4。支持 wait: true 同步等待完成并返回路径与体积，或异步返回 jobId。',
    inputSchema: {
      type: 'object',
      properties: {
        outDir: { type: 'string' },
        outputName: { type: 'string' },
        wait: { type: 'boolean', default: false },
      },
    },
  },
];

function startRenderJob(projectData, { previewOnly = false, outDir = null, outputName = null } = {}) {
  const targetOut = ensureOutputDir(outDir || (previewOnly ? path.join(DEFAULT_OUTPUT_DIR, 'preview') : DEFAULT_OUTPUT_DIR));
  const id = `job_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const tmpJson = path.join(os.tmpdir(), `${id}.json`);
  fs.writeFileSync(tmpJson, JSON.stringify(projectData, null, 2), 'utf8');

  const rArgs = [path.join(__dirname, 'render.mjs'), '--project', tmpJson, '--out', targetOut];
  if (previewOnly) rArgs.push('--preview-only');
  if (outputName) rArgs.push('--output-name', outputName);

  const job = { id, status: 'running', progress: 0, outDir: targetOut, previews: [], output: null, error: null, log: [] };
  JOBS.set(id, job);

  const donePromise = new Promise((resolve) => {
    const child = spawn(process.execPath, rArgs, { cwd: __dirname });
    child.stdout.on('data', chunk => {
      const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
      lines.forEach(line => {
        job.log.push(line);
        if (job.log.length > 80) job.log.shift();
        const m = line.match(/PROGRESS\s+(\d+)\/(\d+)/);
        if (m) job.progress = Math.round((Number(m[1]) / Number(m[2])) * 100);
        const pm = line.match(/已输出预览图:\s*(.+?\.png)/);
        if (pm) job.previews.push(pm[1].trim());
        if (line.startsWith('DONE ')) job.output = line.slice(5).trim();
      });
    });
    child.stderr.on('data', chunk => {
      const txt = chunk.toString().trim();
      if (txt) job.log.push(txt);
    });
    child.on('close', code => {
      try { fs.unlinkSync(tmpJson); } catch {}
      if (code === 0) { job.status = 'done'; job.progress = 100; }
      else { job.status = 'error'; job.error = `渲染退出码 ${code}`; }
      resolve(job);
    });
  });

  return { job, donePromise };
}

function checkAgentAuth(req) {
  if (!isRemoteAuthorized(req)) return false;
  if (!agentConfig.token) return true;
  return String(req.headers.authorization || '') === `Bearer ${agentConfig.token}`;
}

async function executeAgentTool(toolName, args = {}, req = null) {
  if (agentConfig.paused && toolName !== 'cards_get_state') {
    throw new Error('工作台已暂停外部桌面端接管，请在右上角「桌面端接管」中恢复');
  }

  switch (toolName) {
    case 'cards_get_state':
      return buildPublicState(req);

    case 'cards_set_draft': {
      draft = {
        ...draft,
        ...(args.title !== undefined ? { title: String(args.title) } : {}),
        ...(args.script !== undefined ? { script: String(args.script) } : {}),
        ...(args.aspect !== undefined ? { aspect: args.aspect === '9:16' ? '9:16' : '3:4' } : {}),
        ...(args.targetDuration !== undefined ? { targetDuration: Number(args.targetDuration) || 18 } : {}),
        ...(args.themeMode !== undefined ? { themeMode: String(args.themeMode) } : {}),
        ...(args.ctaKeyword !== undefined ? { ctaKeyword: String(args.ctaKeyword) } : {}),
      };
      agentConfig.lastTakeoverAt = new Date().toISOString();
      agentConfig.lastAgentNote = '桌面端已更新文案草稿';
      stateVersion++;
      return { ok: true, stateVersion, draft };
    }

    case 'cards_auto_generate': {
      const merged = {
        title: args.title !== undefined ? args.title : draft.title,
        script: args.script !== undefined ? args.script : draft.script,
        aspect: args.aspect || draft.aspect || '3:4',
        targetDuration: args.targetDuration || draft.targetDuration || 18,
        themeMode: args.themeMode || draft.themeMode || 'auto',
        ctaKeyword: args.ctaKeyword !== undefined ? args.ctaKeyword : draft.ctaKeyword,
      };
      const result = generateProjectFromScript(merged);
      draft = { ...draft, ...merged };
      currentProject = result.data;
      agentConfig.lastTakeoverAt = new Date().toISOString();
      agentConfig.lastAgentNote = `桌面端已触发本地生成（${result.cardCount}张卡 · ${result.themePreset}）`;
      stateVersion++;
      return { ok: true, stateVersion, ...result };
    }

    case 'cards_apply_project': {
      const data = args.data;
      if (!data || typeof data !== 'object' || !Array.isArray(data.pages) || data.pages.length === 0) {
        throw new Error('cards_apply_project 需要包含 meta 和非空 pages 数组的 data 对象');
      }
      const aspect = data.meta?.aspect || '3:4';
      data.meta = {
        fps: 30,
        ...data.meta,
        aspect,
        width: data.meta?.width || 1080,
        height: data.meta?.height || (aspect === '9:16' ? 1920 : 1440),
      };
      currentProject = data;
      let savedPath = null;
      if (args.saveAsPreset) {
        const safeName = String(args.saveAsPreset).replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_');
        fs.mkdirSync(PRESETS_DIR, { recursive: true });
        savedPath = path.join(PRESETS_DIR, `${safeName}.json`);
        fs.writeFileSync(savedPath, JSON.stringify(data, null, 2), 'utf8');
      }
      agentConfig.lastTakeoverAt = new Date().toISOString();
      agentConfig.lastAgentNote = args.note || `桌面端已回写《${data.meta.title || '新项目'}》（${data.pages.length}页 · ${calcTotalDuration(data)}s）`;
      stateVersion++;
      return { ok: true, stateVersion, title: data.meta.title, pageCount: data.pages.length, totalDuration: calcTotalDuration(data), savedPath };
    }

    case 'cards_set_theme': {
      const themes = readThemes();
      if (!themes[args.preset]) throw new Error(`未知主题：${args.preset}`);
      currentProject.meta = currentProject.meta || {};
      currentProject.meta.theme = args.overrides && Object.keys(args.overrides).length > 0
        ? { preset: args.preset, overrides: args.overrides }
        : args.preset;
      agentConfig.lastTakeoverAt = new Date().toISOString();
      agentConfig.lastAgentNote = `桌面端已切换主题：${themes[args.preset].name}`;
      stateVersion++;
      return { ok: true, stateVersion, theme: currentProject.meta.theme };
    }

    case 'cards_set_aspect_and_timing': {
      currentProject.meta = currentProject.meta || {};
      if (args.aspect) {
        currentProject.meta.aspect = args.aspect === '9:16' ? '9:16' : '3:4';
        currentProject.meta.width = 1080;
        currentProject.meta.height = currentProject.meta.aspect === '9:16' ? 1920 : 1440;
      }
      if (Array.isArray(args.pageDurations) && args.pageDurations.length > 0) {
        currentProject.pages.forEach((p, i) => {
          if (args.pageDurations[i] != null) p.duration = Math.max(1.5, Number(args.pageDurations[i]));
        });
      } else if (args.targetDuration && currentProject.pages.length > 0) {
        const tgt = Math.max(6, Number(args.targetDuration));
        const curSum = calcTotalDuration(currentProject) || currentProject.pages.length;
        let used = 0;
        currentProject.pages.forEach((p, i) => {
          if (i === currentProject.pages.length - 1) p.duration = Number(Math.max(1.5, tgt - used).toFixed(1));
          else {
            p.duration = Number(Math.max(1.5, (tgt * (Number(p.duration) || 1)) / curSum).toFixed(1));
            used += p.duration;
          }
        });
      }
      agentConfig.lastTakeoverAt = new Date().toISOString();
      agentConfig.lastAgentNote = `桌面端已更新画幅/时长（${currentProject.meta.aspect} · ${calcTotalDuration(currentProject)}s）`;
      stateVersion++;
      return { ok: true, stateVersion, aspect: currentProject.meta.aspect, totalDuration: calcTotalDuration(currentProject) };
    }

    case 'cards_export_preview': {
      const { job, donePromise } = startRenderJob(currentProject, { previewOnly: true, outDir: args.outDir });
      await donePromise;
      if (job.status !== 'done') throw new Error(job.error || job.log.slice(-1)[0] || '预览导出失败');
      return { ok: true, outDir: job.outDir, previews: job.previews };
    }

    case 'cards_render_mp4': {
      const { job, donePromise } = startRenderJob(currentProject, { previewOnly: false, outDir: args.outDir, outputName: args.outputName });
      if (args.wait) {
        await donePromise;
        if (job.status !== 'done') throw new Error(job.error || job.log.slice(-1)[0] || 'MP4 渲染失败');
        const sizeMb = job.output && fs.existsSync(job.output) ? Number((fs.statSync(job.output).size / 1024 / 1024).toFixed(2)) : null;
        return { ok: true, status: 'done', output: job.output, sizeMb };
      }
      return { ok: true, status: 'running', jobId: job.id, outDir: job.outDir };
    }

    default:
      throw new Error(`未知接管工具：${toolName}`);
  }
}

function buildOpenApiSpec(req) {
  return {
    openapi: '3.0.3',
    info: { title: 'Quick Cards Studio 桌面端 AI 接管接口', version: '2.0.0' },
    servers: [{ url: getBaseUrl(req) }],
    paths: {
      '/api/agent/state': { get: { summary: '读取工作台实时状态与草稿' } },
      '/api/agent/tools': { get: { summary: '列出全部 8 项接管工具与 Schema' } },
      '/api/agent/takeover-prompt': { get: { summary: '获取当前草稿对应的一键接管口令' } },
      '/api/agent/execute': { post: { summary: '执行指定接管工具' } },
      '/mcp': { post: { summary: '标准 Streamable HTTP MCP JSON-RPC 2.0 端点' } },
    },
  };
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', getBaseUrl(req));
    const p = urlObj.pathname;

    // 远程口令登录接口（开放访问）
    if (p === '/api/auth/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        remoteProtected: Boolean(ACCESS_KEY),
        isLocal: isLocalDirectRequest(req),
        authorized: isRemoteAuthorized(req),
      });
    }

    if (p === '/api/auth/login' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      if (!ACCESS_KEY || String(body.key || '').trim() === ACCESS_KEY) {
        return sendJson(res, 200, { ok: true }, {
          'Set-Cookie': `qcs_auth=${encodeURIComponent(ACCESS_KEY)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
        });
      }
      return sendJson(res, 401, { ok: false, error: '口令不正确' });
    }

    // 远程访问鉴权门禁（本机 127.0.0.1 永远免密）
    if (!isRemoteAuthorized(req)) {
      if (p === '/' || p === '/studio.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(renderLoginHtml());
        return;
      }
      if (p === '/mcp') {
        return sendJson(res, 401, { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: 需要远程访问口令' } });
      }
      return sendJson(res, 401, { error: 'Unauthorized: 需要远程访问口令（Bearer 或登录 Cookie）' });
    }

    if (p === '/fonts/NotoSansSC-VF.ttf') {
      if (!FONT_PATH || !fs.existsSync(FONT_PATH)) {
        res.writeHead(404);
        res.end('Font not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': getMime(FONT_PATH), 'Cache-Control': 'max-age=3600' });
      fs.createReadStream(FONT_PATH).pipe(res);
      return;
    }

    if (p === '/api/themes' && req.method === 'GET') return sendJson(res, 200, readThemes());

    if (p === '/api/presets' && req.method === 'GET') {
      fs.mkdirSync(PRESETS_DIR, { recursive: true });
      const files = fs.readdirSync(PRESETS_DIR).filter(f => f.endsWith('.json'));
      const list = files.map(f => {
        const j = JSON.parse(fs.readFileSync(path.join(PRESETS_DIR, f), 'utf8'));
        return {
          name: f.replace(/\.json$/, ''),
          title: j.meta?.title || f,
          aspect: j.meta?.aspect || '3:4',
          theme: typeof j.meta?.theme === 'string' ? j.meta.theme : (j.meta?.theme?.preset || 'mint-academic'),
          pages: (j.pages || []).length,
          duration: calcTotalDuration(j),
        };
      });
      return sendJson(res, 200, { presets: list });
    }

    if (p.startsWith('/api/preset/') && req.method === 'GET') {
      const name = path.basename(decodeURIComponent(p.slice('/api/preset/'.length)));
      const filePath = path.join(PRESETS_DIR, name.endsWith('.json') ? name : `${name}.json`);
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: '预设不存在' });
      const proj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      currentProject = proj;
      stateVersion++;
      return sendJson(res, 200, proj);
    }

    if (p === '/api/save-preset' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const safeName = String(body.name || 'custom').replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_');
      fs.mkdirSync(PRESETS_DIR, { recursive: true });
      const target = path.join(PRESETS_DIR, `${safeName}.json`);
      fs.writeFileSync(target, JSON.stringify(body.data, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, name: safeName, path: target });
    }

    if (p === '/api/draft' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      draft = { ...draft, ...body };
      return sendJson(res, 200, { ok: true, draft });
    }

    if (p === '/api/project/sync' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      if (body?.data?.pages) { currentProject = body.data; stateVersion++; }
      return sendJson(res, 200, { ok: true, stateVersion });
    }

    if (p === '/api/templates' && req.method === 'GET') {
      fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
      const files = fs.readdirSync(TEMPLATES_DIR).filter(f => f.endsWith('.json'));
      const templates = [];
      for (const f of files) {
        try {
          const obj = JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, f), 'utf8'));
          if (obj && obj.id) templates.push(obj);
        } catch {}
      }
      templates.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      return sendJson(res, 200, { templates });
    }

    if (p === '/api/templates' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const tpl = body.template || body;
      if (!tpl || !tpl.id || !tpl.name) return sendJson(res, 400, { error: '无效的模板对象' });
      const safeId = String(tpl.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      tpl.id = safeId;
      fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
      const target = path.join(TEMPLATES_DIR, `${safeId}.json`);
      fs.writeFileSync(target, JSON.stringify(tpl, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, template: tpl, path: target });
    }

    if (p.startsWith('/api/templates/') && req.method === 'DELETE') {
      const rawId = decodeURIComponent(p.slice('/api/templates/'.length));
      const safeId = String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_');
      const target = path.join(TEMPLATES_DIR, `${safeId}.json`);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      return sendJson(res, 200, { ok: true });
    }

    if (p === '/api/generate' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const genInput = {
        title: body.title || '',
        script: body.script || '',
        aspect: body.aspect || '3:4',
        targetDuration: body.targetDuration || 18,
        themeMode: body.themeMode || 'auto',
        templateMode: body.templateMode || 'cards',
        ctaKeyword: body.ctaKeyword || '',
        customTemplate: body.customTemplate || null,
      };
      draft = { ...draft, ...genInput, customTemplate: undefined };
      const result = await generateProjectWithLLM(genInput, body.aiConfig);
      currentProject = result.data;
      stateVersion++;
      return sendJson(res, 200, { ok: true, stateVersion, ...result });
    }

    if (p === '/api/render' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const { job } = startRenderJob(body.data || currentProject, {
        previewOnly: Boolean(body.previewOnly),
        outDir: body.outDir || null,
        outputName: body.outputName || null,
      });
      return sendJson(res, 200, { jobId: job.id, outDir: job.outDir });
    }

    if (p.startsWith('/api/render-status/') && req.method === 'GET') {
      const id = p.slice('/api/render-status/'.length);
      const job = JOBS.get(id);
      if (!job) return sendJson(res, 404, { error: '任务不存在' });
      return sendJson(res, 200, job);
    }

    if (p === '/api/agent/state' && req.method === 'GET') {
      if (!checkAgentAuth(req)) return sendJson(res, 401, { error: 'Unauthorized: Bearer Token 无效' });
      return sendJson(res, 200, buildPublicState(req));
    }

    if (p === '/api/agent/config' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      if (body.mode === 'desktop_cloud' || body.mode === 'local_auto') agentConfig.mode = body.mode;
      if (typeof body.paused === 'boolean') agentConfig.paused = body.paused;
      if (typeof body.token === 'string') agentConfig.token = body.token.trim();
      stateVersion++;
      return sendJson(res, 200, { ok: true, agentConfig: { mode: agentConfig.mode, paused: agentConfig.paused, hasToken: Boolean(agentConfig.token) } });
    }

    if (p === '/api/agent/tools' && req.method === 'GET') return sendJson(res, 200, { tools: AGENT_TOOLS });
    if (p === '/api/agent/openapi.json' && req.method === 'GET') return sendJson(res, 200, buildOpenApiSpec(req));
    if (p === '/api/agent/takeover-prompt' && req.method === 'GET') return sendJson(res, 200, { prompt: buildTakeoverPrompt(req) });

    if (p === '/api/agent/execute' && req.method === 'POST') {
      if (!checkAgentAuth(req)) return sendJson(res, 401, { error: 'Unauthorized: Bearer Token 无效' });
      const body = JSON.parse(await readBody(req));
      const out = await executeAgentTool(body.tool, body.args || {}, req);
      return sendJson(res, 200, { ok: true, tool: body.tool, result: out });
    }

    if (p === '/mcp' && req.method === 'POST') {
      if (!checkAgentAuth(req)) {
        return sendJson(res, 401, { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized' } });
      }
      const rpc = JSON.parse(await readBody(req));
      const id = rpc.id ?? null;

      if (rpc.method === 'initialize') {
        return sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'quick-cards-studio', version: '2.0.0' } },
        });
      }
      if (rpc.method === 'notifications/initialized') {
        res.writeHead(202, corsHeaders());
        res.end();
        return;
      }
      if (rpc.method === 'tools/list') {
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { tools: AGENT_TOOLS } });
      }
      if (rpc.method === 'tools/call') {
        try {
          const out = await executeAgentTool(rpc.params?.name, rpc.params?.arguments || {}, req);
          return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], isError: false } });
        } catch (err) {
          return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `错误: ${err.message}` }], isError: true } });
        }
      }
      return sendJson(res, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: `Unsupported method: ${rpc.method}` } });
    }

    const rel = p === '/' ? 'studio.html' : p.replace(/^\/+/, '');
    const abs = path.resolve(__dirname, rel);
    if (!abs.startsWith(__dirname) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': getMime(abs), 'Cache-Control': 'no-store' });
    fs.createReadStream(abs).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Quick Cards Studio V2.0 工作台已启动: http://127.0.0.1:${PORT} (监听 ${HOST}:${PORT})`);
  console.log(`远程口令保护: ${ACCESS_KEY ? '已开启（本机免密，远程/局域网需口令）' : '未开启'}`);
  console.log(`桌面端接管 HTTP MCP: http://127.0.0.1:${PORT}/mcp`);
  console.log(`默认 MP4 输出目录: ${DEFAULT_OUTPUT_DIR} | 字体: ${FONT_PATH || '系统默认'}`);
});
