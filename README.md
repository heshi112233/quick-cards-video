# quick-cards-video · 极速数据卡片短视频工作台与技能（V2.0）

> 🌐 **在线直接可用（永久免费 HTTPS · 无需安装任何环境 · 手机/电脑通吃）**：  
> 👉 **https://heshi112233.github.io/quick-cards-video/**  
> （打开链接直接粘贴文案与标题一键生成、换主题、预览并由浏览器原生导出高清 PNG 与视频！）

**零外部 npm 依赖、跨平台（Windows / macOS / Linux）自包含**的速查榜单卡片短视频制作套件。  
复刻极简学术数据卡片分页风，默认输出 **`3:4 (1080×1440)`、16~20 秒**无声高清 MP4（也支持 `9:16 (1080×1920)`），方便后期配乐/配音直接发布抖音与小红书。

## ✨ 核心亮点
- **文案 + 标题一键自动生成**：粘贴任意口播稿或分点清单，零 API Key 自动拆解卡片、提取双胶囊、`★` 亮点与适合人群（也支持选填 DeepSeek / OpenAI 兼容 / Gemini API 深度精炼）。
- **随文案自动配色**：内置 7 大高颜值主题（薄荷青学术、深海蓝财经烫金、暖杏琥珀干货、朱红报刊热点、冷灰靛蓝科技、鼠尾草极简、**冰蓝朱红 · 榜单排行**），支持自定义主色/强调色覆盖。
- **6 种排版布局**：`grid-2x3`、`grid-2x4`（8 卡紧凑）、`grid-2x2-banner`、`tier3-special`、`tier1-overview`、**`ranking-table`（复刻高考降分榜斑马纹长条排行表）**。
- **桌面端 AI 统一接管**：内置 **HTTP MCP（`POST /mcp`）** + **Stdio MCP（`studio/mcp.mjs`）** + **REST API** + 网页端一键复制接管口令与 1.5s 实时热同步。
- **一键远程 HTTPS 访问**：内置 Cloudflare Tunnel 启动器与远程口令锁（本机免密，手机/外地电脑凭口令访问）。

---

## 💡 为什么不把 Node.js / FFmpeg 直接塞进 Git？
GitHub 强制规定**单个文件不能超过 100 MB**（`ffmpeg.exe` 约 220 MB），因此仓库采用更可靠的**双轨方案**：
1. **Git 轻量源码 + 一键便携安装器**：新电脑克隆后直接双击 **`一键准备环境并启动.bat`**，自动检测并仅在缺失时下载便携版 Node.js、FFmpeg 到**当前目录 `runtime/`**（绝不写入 C 盘）。
2. **本地绿色全内置便携包**：可随时打包为 `quick-cards-video-portable`（直接内置 `node.exe`、`ffmpeg.exe`、`cloudflared.exe`，复用系统自带 Edge），拷贝到任意 Windows 电脑双击 **`启动工作台.bat`** 零安装即跑。

---

## 🚀 新电脑独立运行

### 方式 A：克隆到 Antigravity 全局技能目录（推荐）
```powershell
git clone https://github.com/heshi112233/quick-cards-video.git "$env:USERPROFILE\.gemini\config\skills\quick-cards-video"
```
macOS / Linux：
```bash
git clone https://github.com/heshi112233/quick-cards-video.git "$HOME/.gemini/config/skills/quick-cards-video"
```

### 方式 B：Windows 一键自动补齐便携环境并启动
直接双击 **`一键准备环境并启动.bat`**（自动把缺失的 Node.js / FFmpeg 便携版下载到当前文件夹的 `runtime\`，不占 C 盘）。

### 开启公网 HTTPS 远程访问（手机 / 外地电脑直接打开）
双击 **`开启远程访问.bat`**（默认访问口令 `qcs2027`，可在脚本第 3 行自行修改），黑窗中会打印 `https://*.trycloudflare.com` 公网链接：
- 本机访问 `http://127.0.0.1:4173` **永远免密**；
- 手机或外地电脑打开公网 HTTPS 链接输入口令即可远程操作并调用本机算力渲染。

---

## 可选环境变量
| 变量名 | 说明 |
| :--- | :--- |
| `HOST` | 监听地址（默认 `0.0.0.0`） |
| `PORT` | 工作台端口（默认 `4173`） |
| `ACCESS_KEY` | 远程访问口令（留空则不设密码） |
| `QUICK_CARDS_OUT` | 默认 MP4 输出目录 |
| `QUICK_CARDS_FONT` | 自定义中文字体文件路径 |
| `CHROME_PATH` | 自定义 Chrome/Edge 可执行文件路径 |
| `FFMPEG_PATH` | 自定义 FFmpeg 可执行文件路径 |
