#!/usr/bin/env node
/**
 * Quick Cards Studio · Stdio MCP Server 桥接入口（零外部依赖）
 * 供 Antigravity / Claude Desktop / Cursor 等桌面端 AI 直接挂载并接管工作台生成。
 *
 * 环境变量：
 *   QUICK_CARDS_URL   - 默认 http://127.0.0.1:4173/mcp
 *   QUICK_CARDS_TOKEN - 可选 Bearer Token（如工作台设置了接管令牌）
 */
import readline from 'node:readline';

const MCP_ENDPOINT = process.env.QUICK_CARDS_URL || 'http://127.0.0.1:4173/mcp';
const TOKEN = process.env.QUICK_CARDS_TOKEN || '';

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

function writeOut(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  // 通知类消息无需响应
  if (req.id === undefined || req.id === null) {
    return;
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

    const resp = await fetch(MCP_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(req),
    });

    if (!resp.ok) {
      writeOut({
        jsonrpc: '2.0',
        id: req.id,
        error: { code: -32000, message: `HTTP ${resp.status}: 无法连接 Quick Cards Studio (${MCP_ENDPOINT})` },
      });
      return;
    }

    const body = await resp.json();
    writeOut(body);
  } catch (err) {
    writeOut({
      jsonrpc: '2.0',
      id: req.id,
      error: {
        code: -32001,
        message: `Quick Cards Studio 未启动或不可达 (${MCP_ENDPOINT})：${err.message}`,
      },
    });
  }
});
