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

export const BUILTIN_LAYOUTS = [
  { id: 'cards', name: '双栏数据卡片' },
  { id: 'ranking-table', name: '多列斑马纹排行表' },
  { id: 'bar-chart', name: '横向进度条对比榜' },
  { id: 'split-compare', name: '左右双栏 PK 对比' },
  { id: 'grid-3col', name: '三栏紧凑速查矩阵' },
  { id: 'editorial-list', name: '杂志大序号色条清单' },
];

/**
 * 免 Key 画面水平/垂直投影版式结构识别
 */
function detectLayoutFromImageData(data, w, h) {
  const yStart = Math.floor(h * 0.20);
  const yEnd = Math.floor(h * 0.86);
  const rowDiffs = [];
  for (let y = yStart + 1; y < yEnd; y++) {
    let diffSum = 0;
    for (let x = 6; x < w - 6; x += 2) {
      const i1 = (y * w + x) * 4;
      const i0 = ((y - 1) * w + x) * 4;
      diffSum += Math.abs(data[i1] - data[i0]) + Math.abs(data[i1 + 1] - data[i0 + 1]) + Math.abs(data[i1 + 2] - data[i0 + 2]);
    }
    rowDiffs.push(diffSum / ((w - 12) / 2));
  }
  // 统计水平边缘峰数量（规律性横行）
  let peaks = 0;
  for (let i = 2; i < rowDiffs.length - 2; i++) {
    if (rowDiffs[i] > 30 && rowDiffs[i] >= rowDiffs[i - 1] && rowDiffs[i] >= rowDiffs[i + 1]) {
      peaks++;
      i += 3;
    }
  }
  // 检测垂直分栏缝隙（33%/66% 双缝 vs 50% 单缝）
  const avgColLum = (xCenter) => {
    let sum = 0, cnt = 0;
    for (let y = yStart; y < yEnd; y += 2) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = clamp(xCenter + dx, 0, w - 1);
        const i = (y * w + x) * 4;
        sum += luminance(data[i], data[i + 1], data[i + 2]);
        cnt++;
      }
    }
    return sum / Math.max(1, cnt);
  };
  const midLum = avgColLum(Math.floor(w * 0.5));
  const c1Lum = avgColLum(Math.floor(w * 0.333));
  const c2Lum = avgColLum(Math.floor(w * 0.666));
  const bodySampleLum = avgColLum(Math.floor(w * 0.2));

  // 左右半区色相差（判断是否红黑/PK 对比）
  let lH = { r: 0, g: 0, b: 0, n: 0 }, rH = { r: 0, g: 0, b: 0, n: 0 };
  for (let y = yStart; y < yEnd; y += 3) {
    for (let x = 4; x < w - 4; x += 3) {
      const i = (y * w + x) * 4;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hsl.s < 0.25 || hsl.l > 0.85 || hsl.l < 0.15) continue;
      const t = x < w / 2 ? lH : rH;
      t.r += data[i]; t.g += data[i + 1]; t.b += data[i + 2]; t.n++;
    }
  }
  let lrHueDiff = 0;
  if (lH.n > 10 && rH.n > 10) {
    const lh = rgbToHsl(lH.r / lH.n, lH.g / lH.n, lH.b / lH.n).h;
    const rh = rgbToHsl(rH.r / rH.n, rH.g / rH.n, rH.b / rH.n).h;
    lrHueDiff = hueDistance(lh, rh);
  }

  // 检测高饱和横向进度条（中间区域出现水平连续高饱和色带）
  let barRows = 0;
  for (let y = yStart; y < yEnd; y += 2) {
    let run = 0, maxRun = 0;
    for (let x = Math.floor(w * 0.22); x < Math.floor(w * 0.82); x++) {
      const i = (y * w + x) * 4;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hsl.s > 0.35 && hsl.l > 0.2 && hsl.l < 0.72) { run++; maxRun = Math.max(maxRun, run); }
      else run = 0;
    }
    if (maxRun >= w * 0.14) barRows++;
  }

  // 规则判定优先级
  if (Math.abs(c1Lum - bodySampleLum) > 12 && Math.abs(c2Lum - bodySampleLum) > 12 && peaks >= 3 && peaks <= 8) {
    return { detectedLayout: 'grid-3col', reason: '检测到三列垂直网格结构，自动匹配「三栏紧凑速查矩阵」' };
  }
  if (lrHueDiff > 45 && Math.abs(midLum - bodySampleLum) > 8) {
    return { detectedLayout: 'split-compare', reason: '检测到左右双栏高色差对比结构，自动匹配「左右双栏 PK 对比」' };
  }
  if (peaks >= 9 && barRows < 4) {
    return { detectedLayout: 'ranking-table', reason: `检测到高密度横向条纹（${peaks} 行），自动匹配「多列斑马纹排行表」` };
  }
  if (barRows >= 5 && peaks >= 4) {
    return { detectedLayout: 'bar-chart', reason: '检测到多行横向高饱和色条，自动匹配「横向进度条对比榜」' };
  }
  if (peaks >= 4 && peaks <= 8 && Math.abs(midLum - bodySampleLum) < 6) {
    return { detectedLayout: 'editorial-list', reason: '检测到通栏卡片列表结构，自动匹配「杂志大序号色条清单」' };
  }
  return { detectedLayout: 'cards', reason: '检测到均衡双栏卡片结构，自动匹配「双栏数据卡片」' };
}

export function buildSampleProject(tpl) {
  const layout = tpl.baseLayout || 'cards';
  const isRanking = layout === 'ranking-table';
  const aspect = tpl.aspect || '3:4';
  const width = 1080;
  const height = aspect === '9:16' ? 1920 : 1440;
  const sm = tpl.sampleMeta || {};

  if (layout === 'custom-html' && tpl.customHtml) {
    return {
      meta: {
        aspect, width, height, fps: 30, quality: '2k',
        theme: tpl.theme,
        headerStyle: tpl.headerStyle || 'standard',
        title: sm.title || tpl.name,
        titleAccent: sm.titleAccent || '',
        subtitle: sm.subtitle || 'AI 自由版式复刻预览',
        eyebrowBadge: sm.eyebrowBadge || '自由版式',
        footer: sm.footer || '保存为模板后粘贴任意新文案即可套用此自由版式！',
      },
      pages: [{
        id: 'page01',
        pageLabel: '1/1',
        eyebrow: sm.eyebrowBadge || '自由版式',
        duration: 6,
        layout: 'custom-html',
        stagger: 0.12,
        cardEnterDuration: 0.28,
        exitDuration: 0,
        customTemplate: JSON.parse(JSON.stringify(tpl.customHtml)),
        items: Array.isArray(tpl.sampleItems) && tpl.sampleItems.length ? tpl.sampleItems : [
          { num: '01', title: '示例核心项一', sub: '高价值方向', metric: '98%', tag: '首选', desc: '这是 AI 自由版式复刻生成的示例数据槽位。', order: 0 },
          { num: '02', title: '示例核心项二', sub: '热门紧缺', metric: '92%', tag: '热选', desc: '粘贴新文案后会自动替换此处所有内容。', order: 1 },
          { num: '03', title: '示例核心项三', sub: '高性价比', metric: '86%', tag: '稳妥', desc: '保留原视频整体结构、字号层级与装饰。', order: 2 },
          { num: '04', title: '示例核心项四', sub: '潜力黑马', metric: '81%', tag: '推荐', desc: '支持直接导出 2K / 4K 超清 MP4。', order: 3 },
        ],
      }],
    };
  }

  if (layout === 'bar-chart') {
    return {
      meta: {
        aspect, width, height, fps: 30, quality: '2k', theme: tpl.theme, headerStyle: 'standard',
        title: sm.title || tpl.name, legend: '复刻版式预览 · 横向进度条对比榜',
        legendTeal: '渐变条 = 相对数值', legendAmber: '右侧胶囊 = 核心标签',
        footer: sm.footer || '提示：当前为横向进度条对比榜预览，粘贴文案选中本模板一键生成。',
      },
      pages: [{
        id: 'page01', pageLabel: '1/1', eyebrow: sm.eyebrowBadge || '数据对比榜', duration: 6,
        layout: 'bar-chart', stagger: 0.11, cardEnterDuration: 0.24, exitDuration: 0,
        items: [
          { num: '01', title: '上海交通大学', sub: '电子信息类', pct: 98, value: '675', badge: '降13分', order: 0 },
          { num: '02', title: '北京航空航天', sub: '理科试验班', pct: 88, value: '658', badge: '5万/年', order: 1 },
          { num: '03', title: '同济大学', sub: '机械工程类', pct: 82, value: '654', badge: '降7分', order: 2 },
          { num: '04', title: '西安交通大学', sub: '电气自动化', pct: 74, value: '648', badge: '降22分', order: 3 },
          { num: '05', title: '华中科技大学', sub: '软件工程', pct: 64, value: '634', badge: '降18分', order: 4 },
          { num: '06', title: '电子科技大学', sub: '电子信息', pct: 58, value: '631', badge: '降15分', order: 5 },
          { num: '07', title: '东南大学', sub: '自动化类', pct: 52, value: '629', badge: '降19分', order: 6 },
        ],
      }],
    };
  }

  if (layout === 'split-compare') {
    return {
      meta: {
        aspect, width, height, fps: 30, quality: '2k', theme: tpl.theme, headerStyle: 'standard',
        title: sm.title || tpl.name, legend: '复刻版式预览 · 左右双栏 PK 对比',
        legendTeal: '左栏 = 优选推荐', legendAmber: '右栏 = 重点留意',
        footer: sm.footer || '提示：当前为左右双栏对比版式预览，粘贴文案选中本模板一键生成。',
      },
      pages: [{
        id: 'page01', pageLabel: '1/1', eyebrow: sm.eyebrowBadge || '左右双栏强对比', duration: 6,
        layout: 'split-compare', stagger: 0.10, cardEnterDuration: 0.24, exitDuration: 0,
        leftCol: {
          title: '优选推荐（红榜）', tag: '建议冲',
          items: [
            { title: '性价比标杆项', badge: '首选', desc: '分数门槛友好，学费可控，出口去向亮眼。' },
            { title: '就业对口方向', badge: '热门', desc: '龙头企业校招集中，毕业竞争力强。' },
            { title: '双证官方项目', badge: '稳妥', desc: '教育部计划内统招，留服可认证有保障。' },
            { title: '弹性转换学制', badge: '灵活', desc: '进可攻退可守，给孩子充足试错空间。' },
          ],
        },
        rightCol: {
          title: '重点留意（避坑）', tag: '需评估',
          items: [
            { title: '语言门槛偏高', badge: '注意', desc: '全英文授课节奏快，建议英语基础扎实再报。' },
            { title: '总预算较紧张', badge: '成本', desc: '需提前算清 4 年学费与生活费总支出。' },
            { title: '学业淘汰压力', badge: '硬核', desc: '理工强校课业重，数理薄弱需慎重选择。' },
            { title: '非计划内项目', badge: '核验', desc: '报名前务必核实官方备案名单与认证资质。' },
          ],
        },
      }],
    };
  }

  if (layout === 'grid-3col') {
    return {
      meta: {
        aspect, width, height, fps: 30, quality: '2k', theme: tpl.theme, headerStyle: 'standard',
        title: sm.title || tpl.name, legend: '复刻版式预览 · 三栏紧凑速查矩阵',
        legendTeal: '编号 = 快速索引', legendAmber: '色块 = 核心卖点',
        footer: sm.footer || '提示：当前为三栏速查矩阵预览（3:4 一屏 9 格 / 9:16 一屏 12 格）。',
      },
      pages: [{
        id: 'page01', pageLabel: '1/1', eyebrow: sm.eyebrowBadge || '一屏 9 项高密度速查', duration: 6,
        layout: 'grid-3col', stagger: 0.08, cardEnterDuration: 0.22, exitDuration: 0,
        items: [
          { num: '01', tag: 'Top1', title: '上海纽约', metric: '总86万', desc: '美式通识小班，综评通道友好。', order: 0 },
          { num: '02', tag: '科研', title: '昆山杜克', metric: '总84万', desc: '全美前十杜克，校测1抵4分。', order: 1 },
          { num: '03', tag: '大湾区', title: '港中深', metric: '年16.2万', desc: '腾讯华为校招，广东顶尖热度。', order: 2 },
          { num: '04', tag: '新工科', title: '港科广', metric: '年5-10万', desc: 'AI芯片新能源，英语≥120分。', order: 3 },
          { num: '05', tag: '高奖', title: '港城莞', metric: '年11.5万', desc: '硬件前沿，最高160万奖学金。', order: 4 },
          { num: '06', tag: '保研', title: '宁诺', metric: '年11万', desc: '纯正英式教学，具备保研资格。', order: 5 },
          { num: '07', tag: '规模', title: '西浦', metric: '年9.9万', desc: '53个专业，93%申世界百强。', order: 6 },
          { num: '08', tag: '传媒', title: '北师港浸', metric: '年11万', desc: '大湾区优势，可申香港工签。', order: 7 },
          { num: '09', tag: '理工', title: '广以', metric: '年10.5万', desc: '硬核理工方向，海外深造率高。', order: 8 },
        ],
      }],
    };
  }

  if (layout === 'editorial-list') {
    return {
      meta: {
        aspect, width, height, fps: 30, quality: '2k', theme: tpl.theme, headerStyle: 'standard',
        title: sm.title || tpl.name, legend: '复刻版式预览 · 杂志大序号色条清单',
        legendTeal: '粗色条 = 视觉焦点', legendAmber: '右侧 = 核心数值标签',
        footer: sm.footer || '提示：当前为杂志大序号通栏清单预览，适合干货与观点总结。',
      },
      pages: [{
        id: 'page01', pageLabel: '1/1', eyebrow: sm.eyebrowBadge || '杂志风精选盘点', duration: 6,
        layout: 'editorial-list', stagger: 0.12, cardEnterDuration: 0.26, exitDuration: 0,
        items: [
          { num: '01', title: '上海纽约大学', sub: '美式通识标杆', desc: '综评 A 档过特控线即录，适合综合能力突出的尖子生家庭。', metric: '86万', tag: '四年总学费', order: 0 },
          { num: '02', title: '昆山杜克大学', sub: '科研深造强校', desc: '90% 毕业生申请海外名校硕博，校测 1 分可抵高考 4 分。', metric: '84万', tag: '四年总学费', order: 1 },
          { num: '03', title: '香港中文大学（深圳）', sub: '大湾区就业顶配', desc: '腾讯华为大疆年年集中校招，综评名额多且门槛更友好。', metric: '16.2万', tag: '年学费', order: 2 },
          { num: '04', title: '香港科技大学（广州）', sub: '新工科红利期', desc: '聚焦 AI、芯片与新能源前沿方向，硬性要求英语 ≥120 分。', metric: '5-10万', tag: '年学费', order: 3 },
          { num: '05', title: '宁波诺丁汉大学', sub: '英式体系可保研', desc: '首所独立法人中外合办，同时兼具国内 985 保研与牛剑申研。', metric: '11万', tag: '年学费', order: 4 },
        ],
      }],
    };
  }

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
  let layoutVotes = new Map();
  let lastLayoutReason = '';

  for (const fr of activeFrames.slice(0, 4)) {
    const img = await loadImage(fr.dataUrl);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const det = detectLayoutFromImageData(data, w, h);
    layoutVotes.set(det.detectedLayout, (layoutVotes.get(det.detectedLayout) || 0) + 1);
    lastLayoutReason = det.reason;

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
  const autoLayout = [...layoutVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'cards';
  const validLayouts = BUILTIN_LAYOUTS.map(x => x.id);
  const baseLayout = (options.baseLayout && options.baseLayout !== 'auto' && validLayouts.includes(options.baseLayout))
    ? options.baseLayout
    : autoLayout;
  const headerStyle = baseLayout === 'ranking-table' ? 'ranking' : 'standard';
  const layoutLabel = BUILTIN_LAYOUTS.find(x => x.id === baseLayout)?.name || '卡片';
  const name = String(options.name || '').trim() || `复刻${layoutLabel.slice(0, 4)} ${new Date().toTimeString().slice(0, 5)}`;

  const overrides = buildThemeOverrides(bgTop, bgMid, bgBot, primary, accent);
  const tpl = {
    id: `tpl_${Date.now()}`,
    name,
    createdAt: new Date().toISOString(),
    engine: 'local-layout+color',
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
  return {
    template: tpl,
    palette: { bgTop, bgMid, bgBot, primary, accent },
    detectedLayout: autoLayout,
    layoutReason: lastLayoutReason,
    engine: 'local-layout+color',
  };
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
  const cloneMode = options.cloneMode || 'free-html';
  const baseLayoutHint = options.baseLayout || 'auto';

  const freeHtmlPrompt = `你是顶级短视频视觉版式还原工程师。请深入观察参考视频截图的**整体版式构图**（顶部区域排版、主体分栏/列表/网格/对比/时间轴结构、装饰线条/色块/徽章、圆角阴影、留白比例、字号层级、字体气质与精准 HEX 配色），用 HTML+CSS **1:1 复刻其整体版式**为一份可套用新文案的声明式模板，仅输出严格 JSON（禁止输出多余解释）：
{
  "name": "简短中文版式名（≤10字）",
  "aspect": "3:4 或 9:16",
  "palette": { "bgTop": "#RRGGBB", "bgMid": "#RRGGBB", "bgBot": "#RRGGBB", "primary": "#RRGGBB", "accent": "#RRGGBB" },
  "customHtml": {
    "fullCanvas": true,
    "slotsPerPage": 6,
    "css": "完整的 CSS（使用像素尺寸，画布宽 1080px，3:4 高 1440px，9:16 高 1920px；禁止 @import 外链；禁止 script）",
    "pageHtml": "整页 HTML，必须包含 {{items}} 占位符；可用 {{title}} {{titleAccent}} {{subtitle}} {{eyebrow}} {{pageLabel}} {{footer}}",
    "itemHtml": "单条数据 HTML 片段，可用 {{num}} {{title}} {{sub}} {{metric}} {{tag}} {{desc}}"
  },
  "sampleMeta": { "eyebrowBadge": "...", "title": "...", "titleAccent": "...", "subtitle": "...", "footer": "..." },
  "sampleItems": [
    { "num": "01", "title": "...", "sub": "...", "metric": "...", "tag": "...", "desc": "..." }
  ]
}
注意：itemHtml 不要带 <div class="ch-item"> 外壳，渲染器会自动包一层用于逐项动画。确保所有文字清晰高对比度、无溢出截断。`;

  const builtinPrompt = `你是专业短视频视觉复刻设计师。请分析参考视频截图的**整体版式结构与配色**，从以下 6 大骨架中挑选最相似的一种并仅输出严格 JSON：
可选 baseLayout：
- "cards"（双栏数据卡片）
- "ranking-table"（多列斑马纹排行表）
- "bar-chart"（横向进度条对比榜）
- "split-compare"（左右双栏 PK / 红黑避坑对比）
- "grid-3col"（三栏紧凑速查矩阵）
- "editorial-list"（杂志大序号 + 左侧色条通栏清单）
返回 JSON：
{
  "name": "简短中文模板名（≤10字）",
  "baseLayout": "上述6选1",
  "headerStyle": "ranking 或 standard",
  "aspect": "3:4 或 9:16",
  "palette": { "bgTop": "#RRGGBB", "bgMid": "#RRGGBB", "bgBot": "#RRGGBB", "primary": "#RRGGBB", "accent": "#RRGGBB" },
  "fontFamily": "sans 或 serif 或 rounded 或 kai 或 mono",
  "columns": ["第1列表头","第2列表头","第3列表头","第4列表头"],
  "eyebrowBadge": "眉题示例",
  "title": "主标题",
  "titleAccent": "高亮尾词（可选）",
  "subtitle": "副标题说明",
  "formula": "公式/说明条（可选）",
  "colWidths": [0, 130, 110, 100],
  "rowHeight": 0
}
用户偏好骨架提示：${baseLayoutHint}。`;

  const prompt = cloneMode === 'free-html' ? freeHtmlPrompt : builtinPrompt;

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
    const overrides = buildThemeOverrides(bgTop, bgMid, bgBot, primary, accent);
    const aspect = options.aspect || (spec.aspect === '9:16' ? '9:16' : '3:4');
    const name = String(options.name || '').trim() || spec.name || 'AI 复刻版式';

    // 自由 HTML+CSS 版式还原模式
    if (cloneMode === 'free-html' && spec.customHtml?.pageHtml && String(spec.customHtml.pageHtml).includes('{{items}}')) {
      const tpl = {
        id: `tpl_${Date.now()}`,
        name,
        createdAt: new Date().toISOString(),
        engine: provider === 'gemini' ? 'vision-free-gemini' : 'vision-free-openai',
        baseLayout: 'custom-html',
        aspect,
        headerStyle: 'standard',
        theme: { preset: 'mint-academic', overrides },
        customHtml: {
          fullCanvas: spec.customHtml.fullCanvas !== false,
          slotsPerPage: Math.max(2, Math.min(18, Number(spec.customHtml.slotsPerPage) || 6)),
          css: String(spec.customHtml.css || ''),
          pageHtml: String(spec.customHtml.pageHtml || ''),
          itemHtml: String(spec.customHtml.itemHtml || ''),
        },
        sampleMeta: spec.sampleMeta || { title: name },
        sampleItems: Array.isArray(spec.sampleItems) ? spec.sampleItems : undefined,
      };
      tpl.sampleProject = buildSampleProject(tpl);
      return { template: tpl, palette: { bgTop, bgMid, bgBot, primary, accent }, layoutReason: '视觉 AI 已 1:1 生成自由 HTML+CSS 版式', engine: tpl.engine };
    }

    const fontFamily = ['sans', 'serif', 'rounded', 'kai', 'mono'].includes(spec.fontFamily) ? spec.fontFamily : 'sans';
    const validLayouts = BUILTIN_LAYOUTS.map(x => x.id);
    const baseLayout = (options.baseLayout && options.baseLayout !== 'auto' && validLayouts.includes(options.baseLayout))
      ? options.baseLayout
      : (validLayouts.includes(spec.baseLayout) ? spec.baseLayout : 'cards');
    const headerStyle = spec.headerStyle === 'ranking' || baseLayout === 'ranking-table' ? 'ranking' : 'standard';

    const tpl = {
      id: `tpl_${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      engine: provider === 'gemini' ? 'vision-gemini' : 'vision-openai',
      baseLayout,
      aspect,
      headerStyle,
      theme: { preset: baseLayout === 'ranking-table' ? 'ice-blue-red' : 'mint-academic', overrides },
      headerStyles: { title: { fontFamily } },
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
    return {
      template: tpl,
      palette: { bgTop, bgMid, bgBot, primary, accent },
      detectedLayout: baseLayout,
      layoutReason: `视觉 AI 识别并匹配「${BUILTIN_LAYOUTS.find(x => x.id === baseLayout)?.name || baseLayout}」`,
      engine: tpl.engine,
    };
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
  const firstPage = pages[0] || {};
  const firstTable = pages.find(p => p.layout === 'ranking-table');
  const firstCustom = pages.find(p => p.layout === 'custom-html' && p.customTemplate);
  const validLayouts = ['cards', 'ranking-table', 'bar-chart', 'split-compare', 'grid-3col', 'editorial-list', 'custom-html'];
  const baseLayout = firstCustom ? 'custom-html' : (firstTable ? 'ranking-table' : (validLayouts.includes(firstPage.layout) ? firstPage.layout : 'cards'));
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
    customHtml: firstCustom?.customTemplate ? JSON.parse(JSON.stringify(firstCustom.customTemplate)) : undefined,
    sampleMeta: {
      eyebrowBadge: firstPage?.eyebrow || meta.eyebrowBadge || '数据榜单',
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
