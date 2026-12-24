# quick-cards-video · 极速数据卡片短视频工作台与技能（V2.0）

**零外部 npm 依赖、跨平台（Windows / macOS / Linux）自包含**的速查榜单卡片短视频制作套件。  
复刻极简学术数据卡片分页风，默认输出 **`3:4 (1080×1440)`、16~20 秒**无声高清 MP4（也支持 `9:16 (1080×1920)`），方便后期配乐/配音直接发布抖音与小红书。

## ✨ 核心亮点
- **文案 + 标题一键自动生成**：粘贴任意口播稿或分点清单，零 API Key 自动拆解卡片、提取双胶囊、`★` 亮点与适合人群（也支持选填 DeepSeek / OpenAI 兼容 / Gemini API 深度精炼）。
- **随文案自动配色**：内置 6 大高颜值主题（薄荷青学术、深海蓝财经烫金、暖杏琥珀干货、朱红报刊热点、冷灰靛蓝科技、鼠尾草极简），支持自定义主色/强调色覆盖。
- **5 种排版布局**：`grid-2x3`、`grid-2x4`（8 卡紧凑）、`grid-2x2-banner`、`tier3-special`、`tier1-overview`。
- **桌面端 AI 统一接管**：内置 **HTTP MCP（`POST /mcp`）** + **Stdio MCP（`studio/mcp.mjs`）** + **REST API** + 网页端一键复制接管口令与 1.5s 实时热同步。

---

## 🛠 运行环境（零 `npm install`）
新电脑只需预先安装以下基础工具：
1. **Node.js v22+**（使用原生 `WebSocket` 与 `fetch`）
2. **FFmpeg**（已加入系统 `PATH`）
3. **Google Chrome 或 Microsoft Edge**（脚本自动跨平台探测）

---

## 🚀 新电脑独立运行（3 步开箱即用）

### 方式 A：直接克隆到 Antigravity 全局技能目录（推荐）
**Windows PowerShell：**
```powershell
git clone https://github.com/heshi112233/quick-cards-video.git "$env:USERPROFILE\.gemini\config\skills\quick-cards-video"
```
**macOS / Linux：**
```bash
git clone https://github.com/heshi112233/quick-cards-video.git "$HOME/.gemini/config/skills/quick-cards-video"
```

### 方式 B：克隆到任意目录后运行安装脚本
```powershell
git clone https://github.com/heshi112233/quick-cards-video.git
cd quick-cards-video
.\install.ps1   # macOS/Linux 执行: bash install.sh
```

### 启动可视化工作台
- **Windows**：直接双击 **`启动工作台.bat`**，会自动拉起服务并打开 `http://127.0.0.1:4173`。
- **macOS / Linux**：运行 `node studio/server.mjs`，浏览器访问 `http://127.0.0.1:4173`。

### 可选环境变量
| 变量名 | 说明 |
| :--- | :--- |
| `PORT` | 工作台端口（默认 `4173`） |
| `QUICK_CARDS_OUT` | 默认 MP4 输出目录（若存在 `E:\AI 生成` 则用之，否则 `studio/output`） |
| `QUICK_CARDS_FONT` | 自定义中文字体文件路径（默认自动探测系统黑体/思源黑体） |
| `CHROME_PATH` | 自定义 Chrome/Edge 可执行文件路径 |

---

## 命令行批量渲染
```bash
# 仅快速导出预览图核对排版
node studio/render.mjs --project studio/presets/zhongwai-16-3x4.json --out ./output --preview-only

# 渲染完整高清 MP4
node studio/render.mjs --project studio/presets/zhongwai-16-3x4.json --out ./output
```

## 桌面端 AI 接管端点
- **HTTP MCP**：`POST http://127.0.0.1:4173/mcp`
- **Stdio MCP**：`node "<安装路径>/studio/mcp.mjs"`
- **REST API**：
  - `GET /api/agent/state`
  - `GET /api/agent/tools`
  - `GET /api/agent/openapi.json`
  - `GET /api/agent/takeover-prompt`
  - `POST /api/agent/execute`
