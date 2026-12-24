/**
 * Quick Cards Studio · 参考视频/截图一键复刻新模板引擎（零外部依赖，纯浏览器 ESM）
 * 支持：
 * 1) extractVideoFrames：本地 MP4/MOV/WebM 自动等间隔抽取 4 张关键帧
 * 2) imageFileToFrame：上传图片或 Ctrl+V 粘贴截图转换与画幅检测
 * 3) analyzeFramesLocally：免 Key 本地像素聚类提取渐变背景/主色/强调色/明暗文字色
 * 4) analyzeFramesWithVisionAI：可选 Gemini / OpenAI 兼容多模态视觉 AI 深度复刻（失败自动降级本地）
 * 5) extractTemplateFromProject：从当前画布（含精修面板微调）反向提取自定义模板 JSON
 * 6) buildLinkTakeoverPrompt：粘贴抖音/小红书分享链接时一键生成桌面端 AI 深度复刻口令
 */

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function rgbToHex(r, g, b) {
  const toH = (n) => clamp(n).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`.toUpperCase();
}

function hexToRgb(hex) {
  const h = String(hex || '#0D8A82').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function mixHex(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToHex(ra.r + (rb.r - ra.r) * t, ra.g + (rb.g - ra.g) * t, ra.b + (rb.b - ra.b) * t);
}

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return { h: h * 360, s, l };
}

function hueDistance(h1, h2) {
  const d = Math.abs(h1 - h2);
  return Math.min(d, 360 - d);
}

function hexRgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = dataUrl;
  });
}

function drawToScaledDataUrl(source, srcW, srcH, maxEdge = 960) {
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH, 1));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.88), width: srcW, height: srcH };
}

/**
 * 从本地视频文件抽取关键帧（自动检测 3:4 / 9:16）
 */
export async function extractVideoFrames(file, count = 4) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('视频读取超时，请尝试截图后直接 Ctrl+V 粘贴')), 12000);
      video.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('当前视频编码浏览器暂不支持直读，请截图后直接 Ctrl+V 粘贴或转为 H.264 MP4')); };
    });

    const vw = video.videoWidth || 1080;
    const vh = video.videoHeight || 1440;
    const duration = Math.max(0.5, Number(video.duration) || 1);
    const aspect = vh / vw > 1.55 ? '9:16' : '3:4';
    const ratios = count === 4 ? [0.15, 0.40, 0.65, 0.85] : Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
    const frames = [];

    for (const ratio of ratios) {
      const t = Math.min(Math.max(0.1, duration * ratio), Math.max(0.1, duration - 0.15));
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4000);
        const onSeek = () => { clearTimeout(timer); resolve(); };
        video.addEventListener('seeked', onSeek, { once: true });
        video.currentTime = t;
      });
      const out = drawToScaledDataUrl(video, vw, vh, 960);
      frames.push({ dataUrl: out.dataUrl, timeSec: Number(t.toFixed(1)), aspect, selected: true });
    }
    return { aspect, width: vw, height: vh, duration: Number(duration.toFixed(1)), frames };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/**
 * 将上传或剪贴板粘贴的图片转为标准参考帧
 */
export async function imageFileToFrame(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
  const img = await loadImage(dataUrl);
  const vw = img.naturalWidth || img.width;
  const vh = img.naturalHeight || img.height;
  const aspect = vh / vw > 1.55 ? '9:16' : '3:4';
  const scaled = drawToScaledDataUrl(img, vw, vh, 960);
  return { dataUrl: scaled.dataUrl, width: vw, height: vh, aspect, selected: true };
}

function averageBandColor(data, w, h, yStartRatio, yEndRatio) {
  let rs = 0, gs = 0, bs = 0, cnt = 0;
  const y0 = Math.floor(h * yStartRatio);
  const y1 = Math.max(y0 + 1, Math.floor(h * yEndRatio));
  const xMargin = Math.max(2, Math.floor(w * 0.14));
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) {
      // 优先采样左右边缘背景带，避开中间卡片文字
      if (x > xMargin && x < w - xMargin) continue;
      const idx = (y * w + x) * 4;
      rs += data[idx];
      gs += data[idx + 1];
      bs += data[idx + 2];
      cnt++;
    }
  }
  if (!cnt) return '#F0F6FC';
  return rgbToHex(rs / cnt, gs / cnt, bs / cnt);
}

/**
 * 根据背景与主色/强调色推导协调的 20 项主题 overrides
 */
function buildThemeOverrides(bgTop, bgMid, bgBot, primary, accent) {
  const midRgb = hexToRgb(bgMid);
  const isDark = luminance(midRgb.r, midRgb.g, midRgb.b) < 120;

  if (isDark) {
    return {
      bgTop,
      bgMid,
      bgBot,
      cardBg: mixHex(bgMid, '#FFFFFF', 0.10),
      cardBorder: hexRgba(primary, 0.36),
      primary,
      primaryDeep: mixHex(primary, '#000000', 0.18),
      primaryInk: '#FFFFFF',
      primarySoftBg: mixHex(bgMid, primary, 0.22),
      primarySoftInk: mixHex(primary, '#FFFFFF', 0.65),
      accent,
      accentSoftBg: hexRgba(accent, 0.22),
      accentBorder: hexRgba(accent, 0.55),
      darkCardFrom: mixHex(primary, '#000000', 0.22),
      darkCardTo: mixHex(primary, '#000000', 0.45),
      darkCardSub: '#E2E8F0',
      darkCardBadgeBg: accent,
      darkCardBadgeInk: '#0F172A',
      titleInk: '#F8FAFC',
      bodyInk: '#E2E8F0',
      mutedInk: '#94A3B8',
    };
  }

  // 安全网：浅底模式下主色/强调色亮度过高时自动加深，确保白字胶囊与彩色正文高对比度
  const pRgb = hexToRgb(primary);
  if (luminance(pRgb.r, pRgb.g, pRgb.b) > 165) {
    primary = mixHex(primary, '#0F172A', 0.48);
  }
  const aRgb = hexToRgb(accent);
  if (luminance(aRgb.r, aRgb.g, aRgb.b) > 175) {
    accent = mixHex(accent, '#0F172A', 0.35);
  }

  return {
    bgTop,
    bgMid,
    bgBot,
    cardBg: '#FFFFFF',
    cardBorder: hexRgba(primary, 0.18),
    primary,
    primaryDeep: mixHex(primary, '#000000', 0.14),
    primaryInk: mixHex(primary, '#0F172A', 0.62),
    primarySoftBg: mixHex('#FFFFFF', primary, 0.10),
    primarySoftInk: mixHex(primary, '#0F172A', 0.35),
    accent,
    accentSoftBg: mixHex('#FFFFFF', accent, 0.12),
    accentBorder: hexRgba(accent, 0.34),
    darkCardFrom: mixHex(primary, '#0F172A', 0.18),
    darkCardTo: mixHex(primary, '#0F172A', 0.44),
    darkCardSub: mixHex('#FFFFFF', primary, 0.14),
    darkCardBadgeBg: '#FDE68A',
    darkCardBadgeInk: '#92400E',
    titleInk: '#0F172A',
    bodyInk: '#263238',
    mutedInk: '#5B6E7C',
  };
}

function buildSampleProject(tpl) {
  const isRanking = tpl.baseLayout === 'ranking-table';
  const aspect = tpl.aspect || '3:4';
  const width = 1080;
  const height = aspect === '9:16' ? 1920 : 1440;
  const sm = tpl.sampleMeta || {};

  if (isRanking) {
    const cols = Array.isArray(tpl.columns) && tpl.columns.length === 4 ? tpl.columns : ['名称 / 亮点', '核心指标', '参考值', '差值'];
    const sampleRows = [
      { num: '01', school: '示例项目 A', major: '核心王牌方向', score: '675', extra: '9.8万', drop: '18', order: 0 },
      { num: '02', school: '示例项目 B', major: '热门紧缺方向', score: '658', extra: '6.5万', drop: '12', order: 1 },
      { num: '03', school: '示例项目 C', major: '高性价比优选', score: '642', extra: '5.0万', drop: '21', order: 2 },
      { num: '04', school: '示例项目 D', major: '双证官方项目', score: '629', extra: '8.2万', drop: '', order: 3 },
      { num: '05', school: '示例项目 E', major: '稳妥保底梯队', score: '614', extra: '7.0万', drop: '15', order: 4 },
      { num: '06', school: '示例项目 F', major: '特控线可冲刺', score: '598', extra: '5.8万', drop: '9', order: 5 },
    ];
    return {
      meta: {
        aspect,
        width,
        height,
        fps: 30,
        quality: '2k',
        theme: tpl.theme,
        headerStyle: tpl.headerStyle || 'ranking',
        headerStyles: tpl.headerStyles || undefined,
        eyebrowBadge: sm.eyebrowBadge || '复刻模板预览',
        title: sm.title || tpl.name,
        titleAccent: sm.titleAccent || '榜单',
        subtitle: sm.subtitle || '已自动提取参考图配色 · 可继续点击画布精修表头/字体/列宽/行高',
        formula: sm.formula || '满意后点击「保存当前样式为我的模板」，新文案直接一键套用',
        legend: '复刻模板预览',
        legendTeal: '主色 = 核心数据',
        legendAmber: '强调色 = 亮点徽章',
        footer: sm.footer || '提示：当前为复刻模板预览数据，粘贴你的真实文案并选中本模板点击「一键自动生成」即可出片。',
      },
      pages: [
        {
          id: 'page01',
          pageLabel: '1/1',
          eyebrow: sm.eyebrowBadge || '复刻模板预览',
          duration: 6,
          layout: 'ranking-table',
          slots: aspect === '9:16' ? 12 : 8,
          stagger: 0.11,
          cardEnterDuration: 0.24,
          exitDuration: 0,
          columns: [...cols],
          tableStyle: tpl.tableStyle ? JSON.parse(JSON.stringify(tpl.tableStyle)) : undefined,
          rows: sampleRows,
        },
      ],
    };
  }

  return {
    meta: {
      aspect,
      width,
      height,
      fps: 30,
      quality: '2k',
      theme: tpl.theme,
      headerStyle: tpl.headerStyle || 'standard',
      headerStyles: tpl.headerStyles || undefined,
      cardStyle: tpl.cardStyle || undefined,
      title: sm.title || tpl.name,
      legend: '已复刻参考配色 · 可继续精修',
      legendTeal: '主色 = 核心定位',
      legendAmber: '强调色 ★ = 核心亮点',
      footer: sm.footer || '提示：当前为复刻模板预览数据，保存为模板后粘贴新文案即可一键套用。',
    },
    pages: [
      {
        id: 'page01',
        pageLabel: '01 / 01',
        eyebrow: sm.eyebrowBadge || '复刻模板预览（6 卡示例）',
        duration: 6,
        layout: 'grid-2x3',
        stagger: 0.12,
        cardEnterDuration: 0.24,
        exitDuration: 0,
        cards: [
          { num: '01', name: '核心推荐项一', badges: [{ text: '首选', style: 'primary' }, { text: '高口碑', style: 'secondary' }], teal: '自动复刻参考图视觉色系', amber: '★ 配色比例和谐', body: '可在左侧精修面板继续调整字体、字号、行高与对齐。', order: 0 },
          { num: '02', name: '核心推荐项二', badges: [{ text: '热选', style: 'primary' }], teal: '点击任意卡片直接修改文案', amber: '★ 所见即所得', body: '保存为自定义模板后，新文案可一键批量套用。', order: 1 },
          { num: '03', name: '核心推荐项三', badges: [{ text: '性价比', style: 'primary' }], teal: '支持 2K / 4K 逐帧超清导出', amber: '★ 平台二压不糊', body: '线上版与本地 FFmpeg 版均已同步同一套模板协议。', order: 2 },
          { num: '04', name: '核心推荐项四', badges: [{ text: '进阶', style: 'secondary' }], teal: '支持 5 套常用中文字体', amber: '★ 风格自由切换', body: '思源黑体、思源宋体、圆体、楷体、等宽体一键切换。', order: 3 },
          { num: '05', name: '核心推荐项五', badges: [{ text: '实用', style: 'primary' }], teal: '可导入导出模板 JSON 分享', amber: '★ 跨设备复用', body: '与团队或新电脑共享复刻模板，打开即用。', order: 4 },
        ],
        ctaCard: {
          order: 5,
          badge: '★ 模板已就绪',
          title: '保存为模板\n随时一键套用',
          desc: '点击「保存当前样式为我的模板」，立刻进入模板下拉库！',
          sub: '支持 3:4 / 9:16 双画幅 · 2K/4K 超清',
        },
      },
    ],
  };
}

/**
 * 免 Key 本地像素聚类视觉复刻引擎
 */
export async function analyzeFramesLocally(frames, options = {}) {
  const activeFrames = (frames || []).filter(f => f && f.selected !== false && f.dataUrl);
  if (!activeFrames.length) throw new Error('请先上传参考视频或截图');

  const w = 120, h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const buckets = new Map();
  let bgTops = [], bgMids = [], bgBots = [];

  for (const fr of activeFrames.slice(0, 4)) {
    const img = await loadImage(fr.dataUrl);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    bgTops.push(averageBandColor(data, w, h, 0.02, 0.12));
    bgMids.push(averageBandColor(data, w, h, 0.44, 0.56));
    bgBots.push(averageBandColor(data, w, h, 0.88, 0.98));

    for (let i = 0; i < data.length; i += 16) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const lum = luminance(r, g, b);
      if (lum > 215 || lum < 22) continue; // 过滤白底/极浅背景与极黑
      const hsl = rgbToHsl(r, g, b);
      if (hsl.s < 0.22 || hsl.l > 0.78 || hsl.l < 0.14) continue; // 过滤低饱和灰与高明度浅底
      const key = `${Math.round(hsl.h / 20) * 20}_${Math.round(hsl.s * 4)}_${Math.round(hsl.l * 4)}`;
      const prev = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0, satSum: 0, hSum: 0, lSum: 0 };
      prev.r += r; prev.g += g; prev.b += b; prev.count++; prev.satSum += hsl.s; prev.hSum += hsl.h; prev.lSum += hsl.l;
      buckets.set(key, prev);
    }
  }

  const avgHexList = (list, fallback) => {
    if (!list.length) return fallback;
    let r = 0, g = 0, b = 0;
    list.forEach(hx => { const c = hexToRgb(hx); r += c.r; g += c.g; b += c.b; });
    return rgbToHex(r / list.length, g / list.length, b / list.length);
  };

  const bgTop = avgHexList(bgTops, '#F2F7FD');
  const bgMid = avgHexList(bgMids, '#E7F1FC');
  const bgBot = avgHexList(bgBots, '#DCE9F9');

  const sortedClusters = [...buckets.values()]
    .map(c => {
      const avgSat = c.satSum / c.count;
      const avgL = c.lSum / c.count;
      const midToneBonus = 1 - Math.abs(avgL - 0.45) * 0.9; // 偏向可读性最佳的中明度主色
      return {
        hex: rgbToHex(c.r / c.count, c.g / c.count, c.b / c.count),
        count: c.count,
        sat: avgSat,
        hue: c.hSum / c.count,
        score: c.count * (0.4 + avgSat * 1.4) * Math.max(0.3, midToneBonus),
      };
    })
    .sort((a, b) => b.score - a.score);

  const primaryCluster = sortedClusters[0];
  const primary = primaryCluster ? primaryCluster.hex : '#0B63F6';
  const accentCluster = sortedClusters.find(c => primaryCluster && hueDistance(c.hue, primaryCluster.hue) >= 42 && c.sat >= 0.35);
  const accent = accentCluster ? accentCluster.hex : (primaryCluster && primaryCluster.hue < 45 ? '#0D8A82' : '#EF4444');

  const aspect = options.aspect || activeFrames[0].aspect || '3:4';
  const baseLayout = options.baseLayout === 'ranking-table' ? 'ranking-table' : 'cards';
  const headerStyle = baseLayout === 'ranking-table' ? 'ranking' : 'standard';
  const name = String(options.name || '').trim() || `复刻${baseLayout === 'ranking-table' ? '排行表' : '卡片'} ${new Date().toTimeString().slice(0, 5)}`;

  const overrides = buildThemeOverrides(bgTop, bgMid, bgBot, primary, accent);
  const tpl = {
    id: `tpl_${Date.now()}`,
    name,
    createdAt: new Date().toISOString(),
    engine: 'local-color',
    baseLayout,
    aspect,
    headerStyle,
    theme: {
      preset: baseLayout === 'ranking-table' ? 'ice-blue-red' : 'mint-academic',
      overrides,
    },
    columns: baseLayout === 'ranking-table' ? ['名称 / 亮点', '核心指标', '参考值', '差值'] : undefined,
    sampleMeta: {
      eyebrowBadge: '复刻模板预览',
      title: name,
      titleAccent: baseLayout === 'ranking-table' ? '榜' : '',
    },
  };
  tpl.sampleProject = buildSampleProject(tpl);
  return { template: tpl, palette: { bgTop, bgMid, bgBot, primary, accent }, engine: 'local-color' };
}

/**
 * 视觉大模型多模态精准复刻（支持 Gemini 与 OpenAI 兼容视觉模型）
 * 失败自动降级到免 Key 本地像素聚类引擎
 */
export async function analyzeFramesWithVisionAI(frames, aiConfig, options = {}) {
  const apiKey = String(aiConfig?.apiKey || '').trim();
  const activeFrames = (frames || []).filter(f => f && f.selected !== false && f.dataUrl).slice(0, 3);
  if (!activeFrames.length) throw new Error('请先上传参考视频或截图');
  if (!apiKey) return analyzeFramesLocally(activeFrames, options);

  const provider = aiConfig.provider === 'gemini' ? 'gemini' : 'openai';
  const baseLayoutHint = options.baseLayout || 'auto';
  const prompt = `你是专业短视频视觉复刻设计师。请分析我提供的参考视频关键帧截图，精确提取它的视觉模板蓝图并仅输出严格 JSON（禁止输出多余解释）：
{
  "name": "简短中文模板名（≤10字）",
  "baseLayout": "ranking-table 或 cards（表格排行类选 ranking-table，双栏卡片类选 cards）",
  "headerStyle": "ranking 或 standard",
  "aspect": "3:4 或 9:16",
  "palette": {
    "bgTop": "#RRGGBB",
    "bgMid": "#RRGGBB",
    "bgBot": "#RRGGBB",
    "primary": "#RRGGBB",
    "accent": "#RRGGBB"
  },
  "fontFamily": "sans 或 serif 或 rounded 或 kai 或 mono",
  "columns": ["第1列表头","第2列表头","第3列表头","第4列表头"],
  "eyebrowBadge": "左上胶囊或眉题示例",
  "title": "主标题主词（≤10字）",
  "titleAccent": "主标题高亮尾词（可选，如 降分榜）",
  "subtitle": "副标题说明",
  "formula": "公式/补充说明条文案（可选）",
  "colWidths": [0, 130, 110, 100],
  "rowHeight": 0
}
用户偏好骨架提示：${baseLayoutHint}。请尽可能还原参考图的真实配色 HEX、字体气质和表头结构。`;

  try {
    let textOut = '';
    if (provider === 'gemini') {
      const model = String(aiConfig.model || '').trim() || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const parts = [{ text: prompt }];
      activeFrames.forEach(fr => {
        const m = fr.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      });
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      });
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const json = await resp.json();
      textOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      const baseUrl = (String(aiConfig.baseUrl || '').trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const model = String(aiConfig.model || '').trim() || 'gpt-4o-mini';
      const content = [{ type: 'text', text: prompt }];
      activeFrames.forEach(fr => {
        content.push({ type: 'image_url', image_url: { url: fr.dataUrl } });
      });
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content }],
          response_format: { type: 'json_object' },
          temperature: 0.2,
        }),
      });
      if (!resp.ok) throw new Error(`Vision API HTTP ${resp.status}`);
      const json = await resp.json();
      textOut = json?.choices?.[0]?.message?.content || '';
    }

    const cleaned = textOut.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const spec = JSON.parse(cleaned);
    const pal = spec.palette || {};
    const validHex = (v, fb) => /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toUpperCase() : fb;
    const bgTop = validHex(pal.bgTop, '#F2F7FD');
    const bgMid = validHex(pal.bgMid, '#E7F1FC');
    const bgBot = validHex(pal.bgBot, '#DCE9F9');
    const primary = validHex(pal.primary, '#0B63F6');
    const accent = validHex(pal.accent, '#EF4444');
    const fontFamily = ['sans', 'serif', 'rounded', 'kai', 'mono'].includes(spec.fontFamily) ? spec.fontFamily : 'sans';
    const baseLayout = options.baseLayout || (spec.baseLayout === 'ranking-table' ? 'ranking-table' : 'cards');
    const headerStyle = spec.headerStyle === 'ranking' || baseLayout === 'ranking-table' ? 'ranking' : 'standard';
    const aspect = options.aspect || (spec.aspect === '9:16' ? '9:16' : '3:4');
    const name = String(options.name || '').trim() || spec.name || 'AI 复刻模板';

    const overrides = buildThemeOverrides(bgTop, bgMid, bgBot, primary, accent);
    const tpl = {
      id: `tpl_${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      engine: provider === 'gemini' ? 'vision-gemini' : 'vision-openai',
      baseLayout,
      aspect,
      headerStyle,
      theme: { preset: baseLayout === 'ranking-table' ? 'ice-blue-red' : 'mint-academic', overrides },
      headerStyles: {
        title: { fontFamily },
      },
      columns: Array.isArray(spec.columns) && spec.columns.length === 4 ? spec.columns : ['名称 / 亮点', '核心指标', '参考值', '差值'],
      tableStyle: baseLayout === 'ranking-table' ? {
        rowHeight: Number(spec.rowHeight) || 0,
        rowGap: 8,
        colWidths: Array.isArray(spec.colWidths) && spec.colWidths.length === 4 ? spec.colWidths.map(Number) : [0, 130, 110, 100],
        headers: [0, 1, 2, 3].map(i => ({ fontFamily, align: i === 0 ? 'left' : (i === 3 ? 'right' : 'center') })),
        cols: [0, 1, 2, 3].map(i => ({ fontFamily, align: i === 0 ? 'left' : (i === 3 ? 'right' : 'center') })),
      } : undefined,
      cardStyle: baseLayout === 'cards' ? { fontFamily } : undefined,
      sampleMeta: {
        eyebrowBadge: spec.eyebrowBadge || 'AI 复刻模板',
        title: spec.title || name,
        titleAccent: spec.titleAccent || '',
        subtitle: spec.subtitle || '',
        formula: spec.formula || '',
      },
    };
    tpl.sampleProject = buildSampleProject(tpl);
    return { template: tpl, palette: { bgTop, bgMid, bgBot, primary, accent }, engine: tpl.engine };
  } catch (err) {
    const localRes = await analyzeFramesLocally(activeFrames, options);
    return { ...localRes, engine: 'local-fallback', fallbackReason: err.message };
  }
}

/**
 * 从当前画布项目反向提取自定义模板（含用户手调过的精修面板样式）
 */
export function extractTemplateFromProject(project, name) {
  const meta = project?.meta || {};
  const pages = project?.pages || [];
  const firstTable = pages.find(p => p.layout === 'ranking-table');
  const baseLayout = firstTable ? 'ranking-table' : 'cards';
  const cleanName = String(name || '').trim() || `${meta.title || '我的模板'}`;
  const theme = typeof meta.theme === 'object' ? JSON.parse(JSON.stringify(meta.theme)) : { preset: meta.theme || 'mint-academic', overrides: {} };

  return {
    id: `tpl_${Date.now()}`,
    name: cleanName,
    createdAt: new Date().toISOString(),
    engine: 'saved-from-canvas',
    baseLayout,
    aspect: meta.aspect || '3:4',
    headerStyle: meta.headerStyle || (baseLayout === 'ranking-table' ? 'ranking' : 'standard'),
    theme,
    headerStyles: meta.headerStyles ? JSON.parse(JSON.stringify(meta.headerStyles)) : undefined,
    cardStyle: meta.cardStyle ? JSON.parse(JSON.stringify(meta.cardStyle)) : undefined,
    columns: firstTable?.columns ? [...firstTable.columns] : undefined,
    tableStyle: firstTable?.tableStyle ? JSON.parse(JSON.stringify(firstTable.tableStyle)) : undefined,
    sampleMeta: {
      eyebrowBadge: firstTable?.eyebrow || meta.eyebrowBadge || '数据榜单',
      title: meta.title || cleanName,
      titleAccent: meta.titleAccent || '',
      subtitle: meta.subtitle || '',
      formula: meta.formula || '',
      footer: meta.footer || '',
    },
    sampleProject: JSON.parse(JSON.stringify(project)),
  };
}

/**
 * 针对分享链接（抖音/小红书等）生成桌面端 AI 深度复刻口令
 */
export function buildLinkTakeoverPrompt(urlText, note = '') {
  const u = String(urlText || '').trim();
  return `请使用 quick-cards-video 技能帮我深度复刻以下参考视频的视觉模板，并同步更新到工作台（本地 + GitHub Pages 线上版）：
参考视频链接/口令：
${u || '（请粘贴视频链接）'}
补充要求：${note || '尽量 1:1 还原配色、渐变背景、标题结构、表格/卡片布局、字号字体与入场动效，并保存到我的复刻模板库。'}`;
}
