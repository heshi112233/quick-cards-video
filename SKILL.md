---
name: quick-cards-video
description: >-
  快速制作 3:4 (1080×1440) 或 9:16 (1080×1920) 的极速翻页数据卡片/清单速查短视频（默认控制在 15~20 秒内，纯画面无口播，方便后期配乐/配音）。支持根据文案和标题一键自动生成、随内容自由发挥标题与 6 大配色主题，并内置桌面端 AI 统一接管接口（HTTP MCP / Stdio MCP / REST / 网页实时热同步）。当用户提到“速查卡片视频”“翻页榜单视频”“3:4/9:16 卡片视频”“20秒速查”“打开速查卡片工作台”“接管速查卡片工作台”或调用 quick-cards-video 时使用。
---

# Quick Cards Video · 极速数据卡片短视频技能（V2.0 跨平台自包含版）

工作台位于本技能目录的 `./studio/` 子目录下（零外部 npm 依赖，自动探测 Windows / macOS / Linux 的 Chrome/Edge 与中文字体）：
- 渲染脚本：`./studio/render.mjs`
- 网页工作台：`./studio/server.mjs`（默认监听 `http://127.0.0.1:4173`）
- Stdio MCP 入口：`./studio/mcp.mjs`
- 默认输出目录：可通过环境变量 `QUICK_CARDS_OUT` 指定；若存在 `E:\AI 生成` 则输出到 `E:\AI 生成\quick-cards-output`，否则输出到 `./studio/output`。

## 一、核心能力与自由发挥原则
1. **标题与配色随内容自由发挥**：根据脚本领域与情绪自主拟定更有吸引力的主标题与最匹配配色主题（`mint-academic` / `navy-gold` / `warm-amber` / `crimson-editorial` / `slate-tech` / `sage-minimal`，或用 `meta.theme.overrides` 自定义色值）。
2. **默认画幅与极速节奏**：默认 **`3:4 (1080×1440)`**、总时长 **`16~20s`** 极速高完播节奏（单页 `2.8~4.2s`，`stagger: 0.10~0.16s`，`cardEnterDuration: 0.22~0.28s`，尾页 `exitDuration: 0` 定格收尾）。
3. **支持 5 种布局**：`grid-2x3`、`grid-2x4`、`grid-2x2-banner`、`tier3-special`、`tier1-overview`。
4. **双引擎文案自动生成**：工作台第一屏粘贴文案与标题即可秒级自动拆解卡片、智能选色、对称分页与精确控时（无 API Key 走内置 `parser.mjs` 本地引擎；也可选填 OpenAI 兼容 / Gemini API）。

## 二、桌面端 AI 统一接管协议（推荐）
当用户复制「接管口令」发来时，或要求直接接管工作台生成时，直接连接以下本地接口：
- **HTTP MCP 端点**：`POST http://127.0.0.1:4173/mcp`
- **Stdio MCP 入口**：`node "<本技能目录>/studio/mcp.mjs"`
- **REST 接管接口**：`GET http://127.0.0.1:4173/api/agent/state`、`POST http://127.0.0.1:4173/api/agent/execute`

**标准接管流程**：
1. `cards_get_state` 读取最新文案草稿与 6 大可用主题；
2. 云端精炼并构思完整项目 JSON（严控字数防溢出：`name≤14字` 长名 `\n` 换行、`badges≤2枚`、`teal≤22字`、`amber` 以 `★ ` 开头 `≤14字`、`body≤32字`）；
3. `cards_apply_project` 回写工作台（网页端自动无刷新热更新画布）；
4. `cards_export_preview` 导出每页 PNG 并用 `read_file` 逐张核验 0 重叠/0 截断/0 孤字；
5. `cards_render_mp4`（`wait: true`）输出高清 MP4。

## 三、命令行启动与渲染
```bash
# 启动可视化工作台（http://127.0.0.1:4173）
node "<本技能目录>/studio/server.mjs"

# 仅快速导出预览图 / 正式渲染 MP4
node "<本技能目录>/studio/render.mjs" --project "<项目JSON>" --out "<输出目录>" --preview-only
node "<本技能目录>/studio/render.mjs" --project "<项目JSON>" --out "<输出目录>"
```
