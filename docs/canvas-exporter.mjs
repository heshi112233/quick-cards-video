/**
 * Quick Cards Studio · 浏览器原生 Canvas 2D 高清渲染与视频录制引擎
 * 零第三方依赖、零 CORS 污染，直接在浏览器中导出 1080×1440 / 1080×1920 高清 PNG 与 MP4/WebM 视频。
 */

const FONT_STACK = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "WenQuanYi Micro Hei", system-ui, sans-serif';

const FONT_FAMILIES = {
  sans: FONT_STACK,
  serif: '"Noto Serif SC", "Songti SC", "SimSun", "STSong", serif',
  rounded: '"YouYuan", "Hiragino Maru Gothic ProN", "PingFang SC", "Microsoft YaHei", sans-serif',
  kai: '"KaiTi", "STKaiti", "Kaiti SC", "FangSong", serif',
  mono: '"JetBrains Mono", "Cascadia Mono", Consolas, "Noto Sans SC", "Microsoft YaHei", monospace',
};

function resolveFont(key) {
  return FONT_FAMILIES[key] || FONT_STACK;
}

function calcAutoScoreSize(text, is34) {
  const len = String(text ?? '').trim().length;
  if (len >= 8) return is34 ? 18 : 19;
  if (len >= 6) return is34 ? 20 : 21;
  if (len >= 5) return is34 ? 22.5 : 24;
  if (len === 4 && /[^\d.,+\-%]/.test(String(text))) return is34 ? 23.5 : 25;
  return is34 ? 31 : 32;
}

function calcAutoExtraSize(text, is34) {
  const len = String(text ?? '').trim().length;
  if (len >= 8) return is34 ? 16 : 17;
  if (len >= 6) return is34 ? 18 : 19;
  return is34 ? 21 : 22;
}

function drawAlignedLines(ctx, lines, boxX, boxW, midY, lh, align) {
  const totalH = (lines.length - 1) * lh;
  const startY = midY - totalH / 2;
  ctx.textBaseline = 'middle';
  let tx = boxX + boxW / 2;
  if (align === 'left') { ctx.textAlign = 'left'; tx = boxX + 8; }
  else if (align === 'right') { ctx.textAlign = 'right'; tx = boxX + boxW - 8; }
  else { ctx.textAlign = 'center'; tx = boxX + boxW / 2; }
  lines.forEach((ln, i) => ctx.fillText(ln, tx, startY + i * lh));
}

function easeOutCubic(p) { return 1 - Math.pow(1 - p, 3); }
function easeInCubic(p) { return p * p * p; }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

function getThemeVars(project, themes) {
  const spec = project?.meta?.theme;
  let presetName = 'mint-academic';
  let overrides = {};
  if (typeof spec === 'string') presetName = spec;
  else if (spec && typeof spec === 'object') {
    presetName = spec.preset || 'mint-academic';
    overrides = spec.overrides || {};
  }
  const base = themes?.[presetName]?.vars || themes?.['mint-academic']?.vars || {
    bgTop: '#F6FCFC', bgMid: '#E8F6F5', bgBot: '#D7EEEE',
    cardBg: '#FFFFFF', cardBorder: 'rgba(13,138,130,0.16)',
    primary: '#0D8A82', primaryDeep: '#107E77', primaryInk: '#175955',
    primarySoftBg: '#E3F5F3', primarySoftInk: '#0C6F69',
    accent: '#D97706', accentSoftBg: '#FEF3C7', accentBorder: 'rgba(217,119,6,0.24)',
    darkCardFrom: '#0E7C75', darkCardTo: '#115E59', darkCardSub: '#D7F5F2',
    darkCardBadgeBg: '#FDE68A', darkCardBadgeInk: '#92400E',
    titleInk: '#0F172A', bodyInk: '#263238', mutedInk: '#5A7476',
  };
  return { ...base, ...overrides };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines = 4) {
  const paragraphs = String(text ?? '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue; }
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
        if (lines.length >= maxLines) return lines;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (lines.length >= maxLines) return lines;
  }
  return lines.slice(0, maxLines);
}

function drawTextLines(ctx, lines, x, y, lineHeight) {
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

function drawPill(ctx, text, xRight, yTop, fontSize, padX, padY, bg, fg, border = null) {
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const tw = ctx.measureText(text).width;
  const w = tw + padX * 2;
  const h = fontSize + padY * 2;
  const x = xRight - w;
  roundRect(ctx, x, yTop, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.fillText(text, x + padX, yTop + padY + 0.5);
  return { x, w, h };
}

function drawSchoolCard(ctx, card, rect, tv, compact, is34, cardStyle = null) {
  const { x, y, w, h } = rect;
  const cFont = resolveFont(cardStyle?.fontFamily);
  const cAlign = cardStyle?.align || 'left';
  const cLH = Number(cardStyle?.lineHeight) || 1.42;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 65, 72, 0.08)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, compact ? 16 : 18);
  ctx.fillStyle = tv.cardBg;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x, y, w, h, compact ? 16 : 18);
  ctx.strokeStyle = tv.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const padX = compact ? 18 : (is34 ? 20 : 24);
  const padY = compact ? 14 : (is34 ? 20 : 26);
  const numSize = compact ? 24 : (is34 ? 27 : 31);
  const nameSize = Number(cardStyle?.titleSize) || (compact ? 22 : (is34 ? 25 : 28));
  const pillFont = compact ? 15 : (is34 ? 16 : 18);
  const pillPadX = compact ? 9 : 11;
  const pillPadY = compact ? 4 : 5;
  const tealSize = Number(cardStyle?.tealSize) || (compact ? 18.5 : (is34 ? 21 : 23));
  const amberSize = compact ? 17.5 : (is34 ? 19.5 : 21.5);
  const bodySize = Number(cardStyle?.bodySize) || (compact ? 18 : (is34 ? 20 : 22.5));

  // 右侧双胶囊
  let badgeAreaW = 0;
  let by = y + padY + 1;
  const badges = card.badges || [];
  badges.forEach((b, idx) => {
    const res = drawPill(
      ctx,
      String(b.text || ''),
      x + w - padX,
      by,
      pillFont,
      pillPadX,
      pillPadY,
      idx === 0 ? tv.primaryDeep : tv.primarySoftBg,
      idx === 0 ? '#FFFFFF' : tv.primarySoftInk,
      idx === 0 ? null : tv.cardBorder
    );
    badgeAreaW = Math.max(badgeAreaW, res.w);
    by += res.h + 5;
  });

  // 序号
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `900 ${numSize}px ${cFont}`;
  ctx.fillStyle = tv.primary;
  const numStr = String(card.num || '');
  ctx.fillText(numStr, x + padX, y + padY + 1);
  const numW = ctx.measureText(numStr).width + 9;

  // 校名
  const nameMaxW = Math.max(80, w - padX * 2 - numW - badgeAreaW - 12);
  ctx.font = `800 ${nameSize}px ${cFont}`;
  ctx.fillStyle = cardStyle?.titleColor || tv.titleInk;
  const nameLines = wrapLines(ctx, card.name || '', nameMaxW, 2);
  const nameEndY = drawTextLines(ctx, nameLines, x + padX + numW, y + padY, nameSize * 1.24);

  let cy = Math.max(nameEndY, by) + (compact ? 10 : (is34 ? 14 : 18));
  const contentW = w - padX * 2;
  const tx = cAlign === 'center' ? (x + w / 2) : (cAlign === 'right' ? (x + w - padX) : (x + padX));

  // 主色亮点
  ctx.textAlign = cAlign;
  ctx.font = `700 ${tealSize}px ${cFont}`;
  ctx.fillStyle = cardStyle?.tealColor || tv.primary;
  const tealLines = wrapLines(ctx, card.teal || '', contentW, 2);
  cy = drawTextLines(ctx, tealLines, tx, cy, tealSize * cLH) + (compact ? 8 : 11);
  ctx.textAlign = 'left';

  // 强调色 ★ 胶囊
  if (card.amber) {
    ctx.font = `800 ${amberSize}px ${cFont}`;
    const maxPillTextW = contentW - 24;
    let aTxt = String(card.amber);
    while (aTxt.length > 4 && ctx.measureText(aTxt).width > maxPillTextW) {
      aTxt = aTxt.slice(0, -1);
    }
    const apw = ctx.measureText(aTxt).width + 24;
    const aph = amberSize + (compact ? 10 : 12);
    roundRect(ctx, x + padX, cy, Math.min(apw, contentW), aph, 8);
    ctx.fillStyle = tv.accentSoftBg;
    ctx.fill();
    ctx.strokeStyle = tv.accentBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = tv.accent;
    ctx.fillText(aTxt, x + padX + 12, cy + (compact ? 5 : 6));
    cy += aph + (compact ? 9 : 13);
  }

  // 正文
  if (card.body && cy < y + h - 20) {
    ctx.textAlign = cAlign;
    ctx.font = `450 ${bodySize}px ${cFont}`;
    ctx.fillStyle = cardStyle?.bodyColor || tv.bodyInk;
    const maxBodyLines = Math.max(1, Math.floor((y + h - padY - cy) / (bodySize * cLH)));
    const bLines = wrapLines(ctx, card.body, contentW, Math.min(3, maxBodyLines));
    drawTextLines(ctx, bLines, tx, cy, bodySize * cLH);
    ctx.textAlign = 'left';
  }
}

function drawTipCard(ctx, tip, rect, tv, is34) {
  const { x, y, w, h } = rect;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, tv.primarySoftBg);
  g.addColorStop(1, '#FFFFFF');
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = tv.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = is34 ? 20 : 26;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const tagTxt = tip.tag || '速览';
  ctx.font = `700 ${is34 ? 16 : 18}px ${FONT_STACK}`;
  const tw = ctx.measureText(tagTxt).width + 24;
  roundRect(ctx, x + pad, y + pad, tw, is34 ? 26 : 30, 15);
  ctx.fillStyle = tv.primaryDeep;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(tagTxt, x + pad + 12, y + pad + 5);

  let cy = y + pad + (is34 ? 38 : 44);
  ctx.font = `900 ${is34 ? 24 : 28}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primaryInk;
  const tLines = wrapLines(ctx, tip.title || '', w - pad * 2, 2);
  cy = drawTextLines(ctx, tLines, x + pad, cy, is34 ? 30 : 35) + 14;

  const itemSize = is34 ? 18.5 : 20.5;
  (tip.points || []).forEach(pt => {
    if (cy > y + h - pad - 18) return;
    ctx.font = `800 ${itemSize}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primarySoftInk;
    const lbl = `${pt.label}：`;
    ctx.fillText(lbl, x + pad, cy);
    const lw = ctx.measureText(lbl).width;
    ctx.font = `450 ${itemSize}px ${FONT_STACK}`;
    ctx.fillStyle = tv.bodyInk;
    const vLines = wrapLines(ctx, pt.value || '', w - pad * 2 - lw, 2);
    cy = drawTextLines(ctx, vLines, x + pad + lw, cy, itemSize * 1.38) + 10;
  });
}

function drawCtaCard(ctx, cta, rect, tv, is34, pulse = 0) {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 45, 50, 0.25)';
  ctx.shadowBlur = 22 + pulse * 10;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, tv.darkCardFrom);
  g.addColorStop(1, tv.darkCardTo);
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x, y, w, h, 18);
  ctx.strokeStyle = `rgba(253, 230, 138, ${0.3 + pulse * 0.35})`;
  ctx.lineWidth = 2 + pulse * 2;
  ctx.stroke();

  const pad = is34 ? 22 : 28;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const bTxt = cta.badge || '★ 领取资料';
  ctx.font = `900 ${is34 ? 16.5 : 19}px ${FONT_STACK}`;
  const bw = ctx.measureText(bTxt).width + 26;
  roundRect(ctx, x + pad, y + pad, bw, is34 ? 28 : 32, 16);
  ctx.fillStyle = tv.darkCardBadgeBg;
  ctx.fill();
  ctx.fillStyle = tv.darkCardBadgeInk;
  ctx.fillText(bTxt, x + pad + 13, y + pad + 6);

  let cy = y + pad + (is34 ? 46 : 56);
  ctx.font = `900 ${is34 ? 40 : 48}px ${FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  const titleLines = wrapLines(ctx, cta.title || '', w - pad * 2, 2);
  cy = drawTextLines(ctx, titleLines, x + pad, cy, (is34 ? 40 : 48) * 1.24) + 18;

  ctx.font = `500 ${is34 ? 19.5 : 22}px ${FONT_STACK}`;
  ctx.fillStyle = tv.darkCardSub;
  const dLines = wrapLines(ctx, cta.desc || '', w - pad * 2, 3);
  drawTextLines(ctx, dLines, x + pad, cy, (is34 ? 19.5 : 22) * 1.44);

  const subY = y + h - pad - 20;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + pad, subY - 12);
  ctx.lineTo(x + w - pad, subY - 12);
  ctx.stroke();
  ctx.font = `700 ${is34 ? 16 : 18}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(String(cta.sub || ''), x + pad, subY);
}

function drawBannerCard(ctx, banner, rect, tv, is34) {
  const { x, y, w, h } = rect;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = tv.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = is34 ? 22 : 28;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 ${is34 ? 16.5 : 19}px ${FONT_STACK}`;
  const tw = ctx.measureText(banner.tag || '').width + 26;
  roundRect(ctx, x + pad, y + pad, tw, 28, 14);
  ctx.fillStyle = tv.primaryDeep;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(banner.tag || '', x + pad + 13, y + pad + 6);

  ctx.font = `900 ${is34 ? 24 : 28}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primaryInk;
  ctx.fillText(banner.title || '', x + pad + tw + 14, y + pad + 2);

  let cy = y + pad + 50;
  const rows = banner.items || [];
  rows.forEach(it => {
    ctx.font = `700 ${is34 ? 19.5 : 22}px ${FONT_STACK}`;
    ctx.fillStyle = tv.titleInk;
    ctx.fillText(it.school || '', x + pad, cy + 2);

    const trackX = x + pad + 150;
    const trackW = w - pad * 2 - 150 - 210;
    const trackH = is34 ? 24 : 28;
    roundRect(ctx, trackX, cy, trackW, trackH, trackH / 2);
    ctx.fillStyle = tv.primarySoftBg;
    ctx.fill();

    const fillW = Math.max(trackH, trackW * Math.max(0.24, (it.pct || 50) / 100));
    roundRect(ctx, trackX, cy, fillW, trackH, trackH / 2);
    ctx.fillStyle = tv.primary;
    ctx.fill();

    ctx.font = `800 ${is34 ? 16 : 18}px ${FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'right';
    ctx.fillText(`${it.score} 分`, trackX + fillW - 10, cy + (trackH - (is34 ? 16 : 18)) / 2);
    ctx.textAlign = 'left';

    ctx.font = `600 ${is34 ? 18 : 20}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primarySoftInk;
    ctx.fillText(it.note || '', trackX + trackW + 16, cy + 3);
    cy += trackH + (is34 ? 14 : 18);
  });

  ctx.font = `450 ${is34 ? 17 : 19}px ${FONT_STACK}`;
  ctx.fillStyle = tv.mutedInk;
  ctx.fillText(banner.desc || '', x + pad, y + h - pad - 18);
}

function drawDividerCard(ctx, d, rect, tv, is34) {
  const { x, y, w, h } = rect;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, tv.darkCardFrom);
  g.addColorStop(1, tv.darkCardTo);
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = g;
  ctx.fill();

  const pad = is34 ? 20 : 28;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `900 ${is34 ? 17.5 : 20}px ${FONT_STACK}`;
  const bw = ctx.measureText(d.badge || '').width + 26;
  roundRect(ctx, x + pad, y + pad, bw, 28, 14);
  ctx.fillStyle = tv.darkCardBadgeBg;
  ctx.fill();
  ctx.fillStyle = tv.darkCardBadgeInk;
  ctx.fillText(d.badge || '', x + pad + 13, y + pad + 5);

  ctx.font = `900 ${is34 ? 25 : 30}px ${FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(d.title || '', x + pad + bw + 14, y + pad + 1);

  const cols = d.cols || [];
  const gap = 14;
  const colW = (w - pad * 2 - gap * (cols.length - 1)) / Math.max(1, cols.length);
  const colY = y + pad + (is34 ? 46 : 56);
  const colH = h - pad * 2 - (is34 ? 46 : 56);
  cols.forEach((c, i) => {
    const cx = x + pad + i * (colW + gap);
    roundRect(ctx, cx, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${is34 ? 16 : 18}px ${FONT_STACK}`;
    ctx.fillStyle = tv.darkCardSub;
    ctx.fillText(c.label || '', cx + 15, colY + 14);
    ctx.font = `900 ${is34 ? 22 : 25}px ${FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(c.value || '', cx + 15, colY + 40);
    ctx.font = `450 ${is34 ? 15.5 : 17.5}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    drawTextLines(ctx, wrapLines(ctx, c.sub || '', colW - 30, 2), cx + 15, colY + 72, 22);
  });
}

function drawLadderCard(ctx, ld, rect, tv, is34) {
  const { x, y, w, h } = rect;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = tv.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = is34 ? 22 : 28;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `900 ${is34 ? 24 : 28}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primaryInk;
  ctx.fillText(ld.title || '', x + pad, y + pad);

  const rows = ld.rows || [];
  let cy = y + pad + 44;
  const availH = h - pad * 2 - 74;
  const step = availH / Math.max(1, rows.length);
  rows.forEach(r => {
    ctx.font = `700 ${is34 ? 19.5 : 22}px ${FONT_STACK}`;
    ctx.fillStyle = tv.titleInk;
    ctx.fillText(r.name || '', x + pad, cy + 2);

    const trackX = x + pad + 255;
    const trackW = w - pad * 2 - 255 - 175;
    const trackH = is34 ? 22 : 26;
    roundRect(ctx, trackX, cy, trackW, trackH, trackH / 2);
    ctx.fillStyle = tv.primarySoftBg;
    ctx.fill();

    const fillW = Math.max(trackH, trackW * Math.max(0.18, (r.pct || 40) / 100));
    roundRect(ctx, trackX, cy, fillW, trackH, trackH / 2);
    ctx.fillStyle = r.tier === '三梯队' ? tv.accent : tv.primary;
    ctx.fill();

    ctx.font = `900 ${is34 ? 20.5 : 23}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primaryInk;
    ctx.textAlign = 'right';
    ctx.fillText(String(r.score || ''), trackX + trackW + 76, cy + 1);
    ctx.textAlign = 'left';

    drawPill(
      ctx,
      r.tier || '',
      x + w - pad,
      cy,
      15.5,
      10,
      4,
      r.tier === '三梯队' ? tv.accentSoftBg : tv.primarySoftBg,
      r.tier === '三梯队' ? tv.accent : tv.primarySoftInk
    );
    cy += step;
  });

  ctx.font = `450 ${is34 ? 16 : 18}px ${FONT_STACK}`;
  ctx.fillStyle = tv.mutedInk;
  ctx.fillText(ld.unit || '', x + pad, y + h - pad - 18);
}

function drawOverviewCard(ctx, ov, rect, tv, is34) {
  const { x, y, w, h } = rect;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, tv.darkCardFrom);
  g.addColorStop(1, tv.darkCardTo);
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = g;
  ctx.fill();

  const pad = is34 ? 22 : 30;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `900 ${is34 ? 17 : 20}px ${FONT_STACK}`;
  const bw = ctx.measureText(ov.badge || '').width + 26;
  roundRect(ctx, x + pad, y + pad, bw, 28, 14);
  ctx.fillStyle = tv.darkCardBadgeBg;
  ctx.fill();
  ctx.fillStyle = tv.darkCardBadgeInk;
  ctx.fillText(ov.badge || '', x + pad + 13, y + pad + 5);

  ctx.font = `900 ${is34 ? 25 : 29}px ${FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(ov.title || '', x + pad + bw + 14, y + pad + 2);

  const items = ov.items || [];
  const gap = is34 ? 14 : 18;
  const topY = y + pad + (is34 ? 46 : 56);
  const cellW = (w - pad * 2 - gap) / 2;
  const cellH = (h - pad * 2 - (is34 ? 46 : 56) - gap) / 2;

  items.slice(0, 4).forEach((it, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = x + pad + col * (cellW + gap);
    const cy = topY + row * (cellH + gap);
    roundRect(ctx, cx, cy, cellW, cellH, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `800 ${is34 ? 22 : 26}px ${FONT_STACK}`;
    ctx.fillStyle = tv.darkCardSub;
    ctx.fillText(it.type || '', cx + 20, cy + 20);

    ctx.font = `900 ${is34 ? 38 : 44}px ${FONT_STACK}`;
    ctx.fillStyle = tv.darkCardBadgeBg;
    ctx.textAlign = 'right';
    ctx.fillText(it.count || '', cx + cellW - 20, cy + 14);
    ctx.textAlign = 'left';

    ctx.font = `450 ${is34 ? 18 : 20}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    drawTextLines(ctx, wrapLines(ctx, it.sub || '', cellW - 40, 2), cx + 20, cy + cellH - 54, 24);
  });
}

function drawCompareCard(ctx, cmp, rect, tv, is34) {
  const { x, y, w, h } = rect;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = tv.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = is34 ? 20 : 28;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 ${is34 ? 16.5 : 19}px ${FONT_STACK}`;
  const tw = ctx.measureText(cmp.tag || '').width + 26;
  roundRect(ctx, x + pad, y + pad, tw, 28, 14);
  ctx.fillStyle = tv.primaryDeep;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(cmp.tag || '', x + pad + 13, y + pad + 6);

  ctx.font = `900 ${is34 ? 23 : 27}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primaryInk;
  ctx.fillText(cmp.title || '', x + pad + tw + 14, y + pad + 3);

  let cy = y + pad + 44;
  (cmp.rows || []).forEach(r => {
    const rh = is34 ? 50 : 60;
    roundRect(ctx, x + pad, cy, w - pad * 2, rh, 12);
    ctx.fillStyle = tv.primarySoftBg;
    ctx.fill();
    ctx.strokeStyle = tv.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `800 ${is34 ? 20 : 22}px ${FONT_STACK}`;
    ctx.fillStyle = tv.titleInk;
    ctx.fillText(r.school || '', x + pad + 16, cy + (rh - 20) / 2);

    ctx.font = `900 ${is34 ? 18.5 : 21}px ${FONT_STACK}`;
    const px = x + pad + 185;
    const pw = ctx.measureText(r.tuition || '').width + 24;
    roundRect(ctx, px, cy + (rh - 30) / 2, pw, 30, 15);
    ctx.fillStyle = tv.accentSoftBg;
    ctx.fill();
    ctx.fillStyle = tv.accent;
    ctx.fillText(r.tuition || '', px + 12, cy + (rh - 19) / 2);

    ctx.font = `600 ${is34 ? 18.5 : 21}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primarySoftInk;
    ctx.fillText(r.desc || '', px + pw + 18, cy + (rh - 19) / 2);

    cy += rh + 12;
  });

  ctx.font = `450 ${is34 ? 16 : 18}px ${FONT_STACK}`;
  ctx.fillStyle = tv.mutedInk;
  ctx.fillText(cmp.note || '', x + pad, y + h - pad - 18);
}

export function drawProjectFrame(ctx, project, themes, tRaw) {
  const aspect = project?.meta?.aspect || '3:4';
  const is34 = aspect !== '9:16';
  const W = 1080;
  const H = is34 ? 1440 : 1920;
  const tv = getThemeVars(project, themes);

  const pages = project?.pages || [];
  const totalDuration = pages.reduce((a, p) => a + (Number(p.duration) || 3), 0) || 1;
  const t = Math.max(0, Math.min(totalDuration, Number(tRaw) || 0));

  // 背景渐变
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, tv.bgTop);
  bg.addColorStop(0.52, tv.bgMid);
  bg.addColorStop(1, tv.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 找到当前页
  let cursor = 0;
  let activeIdx = Math.max(0, pages.length - 1);
  let pageStart = 0;
  for (let i = 0; i < pages.length; i++) {
    const d = Number(pages[i].duration) || 3;
    if (t >= cursor && t < cursor + d) { activeIdx = i; pageStart = cursor; break; }
    cursor += d;
  }
  const page = pages[activeIdx];
  const localT = t - pageStart;
  const remainT = (Number(page?.duration) || 3) - localT;

  const padX = is34 ? 40 : 48;
  const padTop = is34 ? 36 : 62;
  const isRankingHeader = project?.meta?.headerStyle === 'ranking';
  const headerH = isRankingHeader ? (is34 ? 210 : 284) : (is34 ? 154 : 220);
  const footerH = is34 ? 74 : 112;
  const padBot = is34 ? 26 : 42;
  const innerW = W - padX * 2;

  const hdrStyles = project?.meta?.headerStyles || {};
  const cardStyle = project?.meta?.cardStyle || null;

  // 顶部固定区
  ctx.textBaseline = 'top';
  if (isRankingHeader) {
    // 复刻降分榜头部：左上蓝胶囊 + 右上页码 + 居中双色超大标题 + 副标题 + 红框公式条
    const ebSt = hdrStyles.eyebrow || {};
    const badgeTxt = page?.eyebrow || project?.meta?.eyebrowBadge || '2026 数据榜单';
    const bFont = Number(ebSt.fontSize) || (is34 ? 22 : 26);
    ctx.font = `800 ${bFont}px ${resolveFont(ebSt.fontFamily)}`;
    const bw = ctx.measureText(badgeTxt).width + 40;
    const bh = bFont + 14;
    roundRect(ctx, padX, padTop, bw, bh, bh / 2);
    ctx.fillStyle = ebSt.bgColor || tv.primary;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = ebSt.color || '#FFFFFF';
    ctx.fillText(badgeTxt, padX + 20, padTop + 7);

    ctx.textAlign = 'right';
    ctx.font = `700 ${is34 ? 26 : 32}px ${FONT_STACK}`;
    ctx.fillStyle = tv.mutedInk;
    ctx.fillText(page?.pageLabel || `${activeIdx + 1}/${pages.length}`, W - padX, padTop + 6);

    const ttSt = hdrStyles.title || {};
    const tFont = Number(ttSt.fontSize) || (is34 ? 62 : 74);
    const tFontFam = resolveFont(ttSt.fontFamily);
    ctx.font = `900 ${tFont}px ${tFontFam}`;
    const t1 = String(project?.meta?.title || '');
    const t2 = String(project?.meta?.titleAccent || '');
    const gapTitle = t2 ? 14 : 0;
    const w1 = ctx.measureText(t1).width;
    const w2 = t2 ? ctx.measureText(t2).width : 0;
    const totalTW = w1 + gapTitle + w2;
    let startX = (W - totalTW) / 2;
    if (ttSt.align === 'left') startX = padX;
    else if (ttSt.align === 'right') startX = W - padX - totalTW;
    const titleY = padTop + bh + (is34 ? 12 : 16);
    ctx.textAlign = 'left';
    ctx.fillStyle = ttSt.color || tv.primaryInk;
    ctx.fillText(t1, startX, titleY);
    if (t2) {
      ctx.fillStyle = ttSt.accentColor || tv.accent;
      ctx.fillText(t2, startX + w1 + gapTitle, titleY);
    }

    const tLineH = tFont * (Number(ttSt.lineHeight) || 1.08);
    const subY = titleY + tLineH + (is34 ? 8 : 12);
    const subSt = hdrStyles.subtitle || {};
    const subTxt = String(project?.meta?.subtitle || '');
    if (subTxt) {
      const sFont = Number(subSt.fontSize) || (is34 ? 20 : 23);
      const sFontFam = resolveFont(subSt.fontFamily);
      const parts = subTxt.split('·');
      ctx.font = `800 ${sFont}px ${sFontFam}`;
      const p0 = parts.length > 1 ? `${parts[0].trim()} · ` : subTxt;
      const pRest = parts.length > 1 ? parts.slice(1).join('·').trim() : '';
      const wp0 = ctx.measureText(p0).width;
      ctx.font = `600 ${sFont}px ${sFontFam}`;
      const wpRest = pRest ? ctx.measureText(pRest).width : 0;
      let sx = (W - wp0 - wpRest) / 2;
      if (subSt.align === 'left') sx = padX;
      else if (subSt.align === 'right') sx = W - padX - wp0 - wpRest;
      ctx.font = `800 ${sFont}px ${sFontFam}`;
      ctx.fillStyle = subSt.color || tv.primary;
      ctx.fillText(p0, sx, subY);
      if (pRest) {
        ctx.font = `600 ${sFont}px ${sFontFam}`;
        ctx.fillStyle = subSt.color || tv.primaryInk;
        ctx.fillText(pRest, sx + wp0, subY);
      }
    }

    const fmSt = hdrStyles.formula || {};
    const fTxt = String(project?.meta?.formula || '');
    if (fTxt) {
      const fFont = Number(fmSt.fontSize) || (is34 ? 16.5 : 19);
      ctx.font = `600 ${fFont}px ${resolveFont(fmSt.fontFamily)}`;
      const fw = Math.min(innerW, ctx.measureText(fTxt).width + 36);
      const fh = fFont + 12;
      let fx = (W - fw) / 2;
      if (fmSt.align === 'left') fx = padX;
      else if (fmSt.align === 'right') fx = W - padX - fw;
      const fy = subY + (is34 ? 32 : 40);
      roundRect(ctx, fx, fy, fw, fh, fh / 2);
      ctx.fillStyle = fmSt.bgColor || 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.strokeStyle = fmSt.color || tv.accentBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = fmSt.color || tv.accent;
      ctx.fillText(fTxt, fx + fw / 2, fy + 6);
      ctx.textAlign = 'left';
    }
  } else {
    const ebSt = hdrStyles.eyebrow || {};
    const ebAlign = ebSt.align || 'left';
    ctx.textAlign = ebAlign;
    ctx.font = `700 ${Number(ebSt.fontSize) || (is34 ? 22 : 25)}px ${resolveFont(ebSt.fontFamily)}`;
    ctx.fillStyle = ebSt.color || tv.primary;
    ctx.fillText(page?.eyebrow || '', ebAlign === 'center' ? W / 2 : (ebAlign === 'right' ? W - padX : padX), padTop);

    ctx.textAlign = 'right';
    ctx.font = `800 ${is34 ? 26 : 32}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primaryInk;
    ctx.fillText(page?.pageLabel || `${String(activeIdx + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`, W - padX, padTop - 2);

    const ttSt = hdrStyles.title || {};
    const tAlign = ttSt.align || 'left';
    ctx.textAlign = tAlign;
    ctx.font = `900 ${Number(ttSt.fontSize) || (is34 ? 50 : 62)}px ${resolveFont(ttSt.fontFamily)}`;
    ctx.fillStyle = ttSt.color || tv.titleInk;
    ctx.fillText(project?.meta?.title || '', tAlign === 'center' ? W / 2 : (tAlign === 'right' ? W - padX : padX), padTop + (is34 ? 36 : 48));
    ctx.textAlign = 'left';

    const divY = padTop + (is34 ? 102 : 138);
    ctx.fillStyle = tv.cardBorder;
    ctx.fillRect(padX, divY, innerW, 2);

    const legY = divY + (is34 ? 13 : 18);
    const legFont = is34 ? 18.5 : 20.5;
    ctx.font = `500 ${legFont}px ${FONT_STACK}`;
    ctx.fillStyle = tv.mutedInk;
    let lx = padX;
    const s1 = `${project?.meta?.legend || ''}  |  `;
    ctx.fillText(s1, lx, legY);
    lx += ctx.measureText(s1).width;
    ctx.font = `700 ${legFont}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primary;
    const s2 = `${project?.meta?.legendTeal || ''}`;
    ctx.fillText(s2, lx, legY);
    lx += ctx.measureText(s2).width;
    ctx.fillStyle = tv.mutedInk;
    const s3 = '  ·  ';
    ctx.fillText(s3, lx, legY);
    lx += ctx.measureText(s3).width;
    ctx.fillStyle = tv.accent;
    ctx.fillText(project?.meta?.legendAmber || '', lx, legY);
  }

  // 中部主体区
  const bodyX = padX;
  const bodyY = padTop + headerH;
  const bodyW = innerW;
  const bodyH = H - bodyY - footerH - padBot;

  if (page) {
    const exitDur = page.exitDuration || 0;
    const exitFactor = (exitDur > 0 && remainT < exitDur) ? easeInCubic(clamp01((exitDur - remainT) / exitDur)) : 0;
    const stagger = page.stagger ?? 0.14;
    const enterDur = page.cardEnterDuration ?? 0.24;

    const animateDraw = (ord, drawFn) => {
      const enterStart = 0.04 + ord * stagger;
      const p = clamp01((localT - enterStart) / enterDur);
      const e = easeOutCubic(p);
      const alpha = e * (1 - exitFactor);
      if (alpha <= 0.01) return;
      const ty = (1 - e) * 18 + exitFactor * -10;
      const pulse = p >= 1 ? 0.5 + 0.5 * Math.sin((localT - enterStart - enterDur) * 3.4) : 0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(0, ty);
      drawFn(pulse);
      ctx.restore();
    };

    const layout = page.layout || 'grid-2x3';
    if (layout === 'grid-2x3') {
      const gapX = 18;
      const gapY = is34 ? 16 : 22;
      const cw = (bodyW - gapX) / 2;
      const ch = (bodyH - gapY * 2) / 3;
      const slotPos = [
        { x: bodyX, y: bodyY, w: cw, h: ch },
        { x: bodyX, y: bodyY + ch + gapY, w: cw, h: ch },
        { x: bodyX, y: bodyY + (ch + gapY) * 2, w: cw, h: ch },
        { x: bodyX + cw + gapX, y: bodyY, w: cw, h: ch },
        { x: bodyX + cw + gapX, y: bodyY + ch + gapY, w: cw, h: ch },
        { x: bodyX + cw + gapX, y: bodyY + (ch + gapY) * 2, w: cw, h: ch },
      ];
      (page.cards || []).forEach(c => {
        const r = slotPos[c.order] || slotPos[0];
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, false, is34, cardStyle));
      });
      if (page.tipCard) {
        const r = slotPos[page.tipCard.order] || slotPos[5];
        animateDraw(page.tipCard.order ?? 5, () => drawTipCard(ctx, page.tipCard, r, tv, is34));
      }
      if (page.ctaCard) {
        const r = slotPos[page.ctaCard.order] || slotPos[5];
        animateDraw(page.ctaCard.order ?? 5, (pulse) => drawCtaCard(ctx, page.ctaCard, r, tv, is34, pulse));
      }
    } else if (layout === 'grid-2x4') {
      const gapX = 18;
      const gapY = is34 ? 12 : 16;
      const cw = (bodyW - gapX) / 2;
      const ch = (bodyH - gapY * 3) / 4;
      const slotPos = [];
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 4; row++) {
          slotPos.push({ x: bodyX + col * (cw + gapX), y: bodyY + row * (ch + gapY), w: cw, h: ch });
        }
      }
      (page.cards || []).forEach(c => {
        const r = slotPos[c.order] || slotPos[0];
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, true, is34, cardStyle));
      });
      if (page.ctaCard) {
        const r = slotPos[page.ctaCard.order] || slotPos[7];
        animateDraw(page.ctaCard.order ?? 7, (pulse) => drawCtaCard(ctx, page.ctaCard, r, tv, is34, pulse));
      }
    } else if (layout === 'grid-2x2-banner') {
      const gap = is34 ? 16 : 22;
      const bannerH = is34 ? 316 : 400;
      const topH = bodyH - bannerH - gap;
      const cw = (bodyW - 18) / 2;
      const ch = (topH - gap) / 2;
      const slotPos = [
        { x: bodyX, y: bodyY, w: cw, h: ch },
        { x: bodyX, y: bodyY + ch + gap, w: cw, h: ch },
        { x: bodyX + cw + 18, y: bodyY, w: cw, h: ch },
        { x: bodyX + cw + 18, y: bodyY + ch + gap, w: cw, h: ch },
      ];
      (page.cards || []).forEach(c => {
        const r = slotPos[c.order] || slotPos[0];
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, false, is34, cardStyle));
      });
      if (page.banner) {
        animateDraw(page.banner.order ?? 4, () => drawBannerCard(ctx, page.banner, { x: bodyX, y: bodyY + topH + gap, w: bodyW, h: bannerH }, tv, is34));
      }
    } else if (layout === 'tier3-special') {
      const gap = is34 ? 16 : 22;
      const topH = is34 ? 312 : 400;
      const divH = is34 ? 205 : 260;
      const ladH = bodyH - topH - divH - gap * 2;
      const cw = (bodyW - 18) / 2;
      (page.cards || []).slice(0, 2).forEach((c, i) => {
        animateDraw(c.order ?? i, () => drawSchoolCard(ctx, c, { x: bodyX + i * (cw + 18), y: bodyY, w: cw, h: topH }, tv, false, is34, cardStyle));
      });
      if (page.dividerCard) {
        animateDraw(page.dividerCard.order ?? 2, () => drawDividerCard(ctx, page.dividerCard, { x: bodyX, y: bodyY + topH + gap, w: bodyW, h: divH }, tv, is34));
      }
      if (page.ladderCard) {
        animateDraw(page.ladderCard.order ?? 3, () => drawLadderCard(ctx, page.ladderCard, { x: bodyX, y: bodyY + topH + divH + gap * 2, w: bodyW, h: ladH }, tv, is34));
      }
    } else if (layout === 'tier1-overview') {
      const gap = is34 ? 16 : 22;
      const topH = is34 ? 326 : 420;
      const cmpH = is34 ? 242 : 300;
      const ovH = bodyH - topH - cmpH - gap * 2;
      const cw = (bodyW - 18) / 2;
      (page.cards || []).slice(0, 2).forEach((c, i) => {
        animateDraw(c.order ?? i, () => drawSchoolCard(ctx, c, { x: bodyX + i * (cw + 18), y: bodyY, w: cw, h: topH }, tv, false, is34, cardStyle));
      });
      if (page.overviewCard) {
        animateDraw(page.overviewCard.order ?? 2, () => drawOverviewCard(ctx, page.overviewCard, { x: bodyX, y: bodyY + topH + gap, w: bodyW, h: ovH }, tv, is34));
      }
      if (page.compareCard) {
        animateDraw(page.compareCard.order ?? 3, () => drawCompareCard(ctx, page.compareCard, { x: bodyX, y: bodyY + topH + ovH + gap * 2, w: bodyW, h: cmpH }, tv, is34));
      }
    } else if (layout === 'ranking-table') {
      const cols = page.columns || ['院校 / 专业', '投档分', '学费', '降分'];
      const ts = page.tableStyle || {};
      const hStyles = Array.isArray(ts.headers) ? ts.headers : [];
      const cStyles = Array.isArray(ts.cols) ? ts.cols : [];
      const defaultW = is34 ? [0, 122, 104, 100] : [0, 126, 106, 104];
      const widths = [0, 1, 2, 3].map(i => (i === 0 ? 0 : (Number(ts.colWidths?.[i]) > 30 ? Number(ts.colWidths[i]) : defaultW[i])));
      const visible = [0, 1, 2, 3].filter(i => !hStyles[i]?.hidden && !cStyles[i]?.hidden);
      const colGap = 8;
      const padIn = is34 ? 18 : 20;
      const usableW = bodyW - padIn * 2 - colGap * Math.max(0, visible.length - 1);
      const fixedSum = visible.reduce((a, i) => a + (i === 0 ? 0 : widths[i]), 0);
      const col0W = Math.max(120, usableW - fixedSum);

      const colBoxes = {};
      let cx = bodyX + padIn;
      visible.forEach(i => {
        const w = i === 0 ? col0W : widths[i];
        colBoxes[i] = { x: cx, w, cx: cx + w / 2 };
        cx += w + colGap;
      });

      // 表头行
      const thH = is34 ? 46 : 52;
      ctx.textBaseline = 'middle';
      visible.forEach(i => {
        const box = colBoxes[i];
        const hs = hStyles[i] || {};
        const hf = Number(hs.fontSize) || (is34 ? 22 : 24);
        const hFontFam = resolveFont(hs.fontFamily);
        const hAlign = hs.align || (i === 0 ? 'left' : (i === 3 ? 'right' : 'center'));
        const hLH = hf * (Number(hs.lineHeight) || 1.18);
        const txt = String(cols[i] || '');

        if (i === 3) {
          ctx.font = `900 ${hf}px ${hFontFam}`;
          const dw = Math.min(box.w, Math.max(52, ctx.measureText(txt).width + 30));
          const dh = Math.min(thH - 4, Math.max(32, hf + 14));
          let dx = box.x + box.w - dw;
          if (hAlign === 'left') dx = box.x;
          else if (hAlign === 'center') dx = box.cx - dw / 2;
          if (hs.bgColor !== 'transparent') {
            roundRect(ctx, dx, bodyY + (thH - dh) / 2, dw, dh, 10);
            ctx.fillStyle = hs.bgColor || tv.accent;
            ctx.fill();
          }
          ctx.fillStyle = hs.color || (hs.bgColor === 'transparent' ? tv.primaryInk : '#FFFFFF');
          ctx.textAlign = 'center';
          ctx.fillText(txt, dx + dw / 2, bodyY + thH / 2 + 1);
        } else {
          if (hs.bgColor && hs.bgColor !== 'transparent') {
            roundRect(ctx, box.x, bodyY + 4, box.w, thH - 8, 8);
            ctx.fillStyle = hs.bgColor;
            ctx.fill();
          }
          ctx.font = `800 ${hf}px ${hFontFam}`;
          ctx.fillStyle = hs.color || tv.primaryInk;
          const lines = wrapLines(ctx, txt, box.w - 4, 2);
          drawAlignedLines(ctx, lines, box.x, box.w, bodyY + thH / 2, hLH, hAlign);
        }
      });

      // 固定槽位斑马纹圆角长条
      const slotCount = Number(page.slots) || (is34 ? 12 : 18);
      const rowsTop = bodyY + thH + 8;
      const gap = ts.rowGap != null && ts.rowGap !== '' ? Number(ts.rowGap) : (is34 ? 8 : 9);
      const fixedRowH = Number(ts.rowHeight) > 0 ? Number(ts.rowHeight) : 0;
      const rowH = fixedRowH > 0 ? fixedRowH : (bodyH - thH - 8 - gap * (slotCount - 1)) / slotCount;
      const dataRows = page.rows || [];

      ctx.save();
      ctx.beginPath();
      ctx.rect(bodyX - 2, rowsTop - 2, bodyW + 4, Math.max(0, bodyY + bodyH - rowsTop + 2));
      ctx.clip();

      for (let i = 0; i < slotCount; i++) {
        const ry = rowsTop + i * (rowH + gap);
        if (ry > bodyY + bodyH - 4) break;
        roundRect(ctx, bodyX, ry, bodyW, rowH, 11);
        ctx.fillStyle = i % 2 === 1 ? tv.primarySoftBg : 'rgba(255,255,255,0.96)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(11, 99, 246, 0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();

        const r = dataRows[i];
        if (!r) continue;
        const enterStart = 0.04 + (r.order ?? i) * stagger;
        const p = clamp01((localT - enterStart) / enterDur);
        const e = easeOutCubic(p);
        const alpha = e * (1 - exitFactor);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(0, (1 - e) * 6);
        const midY = ry + rowH / 2 + 1;

        visible.forEach(colIdx => {
          const box = colBoxes[colIdx];
          const colSt = cStyles[colIdx] || {};
          const cellSt = r.cellStyles?.[`col${colIdx}`] || {};
          const m = { ...colSt, ...cellSt };
          const cFontFam = resolveFont(m.fontFamily);
          const cLH = Number(m.lineHeight) || 1.18;

          if (colIdx === 0) {
            if (m.bgColor && m.bgColor !== 'transparent') {
              roundRect(ctx, box.x, ry + 3, box.w, rowH - 6, 7);
              ctx.fillStyle = m.bgColor;
              ctx.fill();
            }
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'right';
            ctx.font = `700 ${is34 ? 20 : 21}px ${cFontFam}`;
            ctx.fillStyle = '#8EA3BC';
            ctx.fillText(String(r.num ?? String(i + 1).padStart(2, '0')), box.x + 36, midY);

            const fSize = Number(m.fontSize) || (is34 ? 24 : 25);
            const fWeight = m.fontWeight || 700;
            const textStartX = box.x + 48;
            const availW = Math.max(40, box.x + box.w - textStartX - 6);
            ctx.textAlign = 'left';
            ctx.font = `${fWeight} ${fSize}px ${cFontFam}`;
            const schoolStr = String(r.school || '');
            const sw = ctx.measureText(schoolStr).width;
            const majorStr = String(r.major || '');
            const align0 = m.align || 'left';
            ctx.font = `600 ${fSize}px ${cFontFam}`;
            const mwFull = majorStr ? ctx.measureText(majorStr).width + 10 : 0;
            let drawX = textStartX;
            if (align0 === 'center') drawX = Math.max(textStartX, textStartX + (availW - Math.min(availW, sw + mwFull)) / 2);
            else if (align0 === 'right') drawX = Math.max(textStartX, textStartX + availW - Math.min(availW, sw + mwFull));

            ctx.font = `${fWeight} ${fSize}px ${cFontFam}`;
            ctx.fillStyle = m.color || tv.primaryInk;
            let sDraw = schoolStr;
            if (sw > availW) {
              while (sDraw.length > 2 && ctx.measureText(sDraw + '…').width > availW) sDraw = sDraw.slice(0, -1);
              sDraw += '…';
            }
            ctx.fillText(sDraw, drawX, midY);
            const sDrawW = ctx.measureText(sDraw).width;

            if (majorStr) {
              const mAvail = availW - (drawX - textStartX) - sDrawW - 8;
              if (mAvail > 24) {
                ctx.font = `600 ${fSize}px ${cFontFam}`;
                ctx.fillStyle = (cellSt.color ? cellSt.color : (colSt.majorColor || tv.primary));
                let mDraw = majorStr;
                if (ctx.measureText(mDraw).width > mAvail) {
                  while (mDraw.length > 1 && ctx.measureText(mDraw + '…').width > mAvail) mDraw = mDraw.slice(0, -1);
                  mDraw += '…';
                }
                ctx.fillText(mDraw, drawX + sDrawW + 8, midY);
              }
            }
          } else if (colIdx === 1) {
            if (m.bgColor && m.bgColor !== 'transparent') {
              roundRect(ctx, box.x, ry + 4, box.w, rowH - 8, 7);
              ctx.fillStyle = m.bgColor;
              ctx.fill();
            }
            const scoreTxt = String(r.score ?? '');
            const fSize = Number(m.fontSize) || calcAutoScoreSize(scoreTxt, is34);
            const fWeight = m.fontWeight || 900;
            ctx.font = `${fWeight} ${fSize}px ${cFontFam}`;
            ctx.fillStyle = m.color || '#081226';
            const lines = wrapLines(ctx, scoreTxt, box.w - 8, 2);
            drawAlignedLines(ctx, lines, box.x, box.w, midY, fSize * cLH, m.align || 'center');
          } else if (colIdx === 2) {
            if (m.bgColor && m.bgColor !== 'transparent') {
              roundRect(ctx, box.x, ry + 4, box.w, rowH - 8, 7);
              ctx.fillStyle = m.bgColor;
              ctx.fill();
            }
            const extraStr = String(r.extra ?? '-').trim();
            const fSize = Number(m.fontSize) || calcAutoExtraSize(extraStr, is34);
            const fWeight = m.fontWeight || 600;
            ctx.font = `${fWeight} ${fSize}px ${cFontFam}`;
            ctx.fillStyle = m.color || (extraStr === '-' ? '#9BB0C9' : tv.primary);
            const lines = wrapLines(ctx, extraStr, box.w - 8, 2);
            drawAlignedLines(ctx, lines, box.x, box.w, midY, fSize * cLH, m.align || 'center');
          } else if (colIdx === 3) {
            const hasDrop = r.drop !== undefined && r.drop !== null && String(r.drop).trim() !== '';
            if (hasDrop) {
              const dt = String(r.drop);
              const fSize = Number(m.fontSize) || (is34 ? 25 : 26);
              const fWeight = m.fontWeight || 900;
              ctx.font = `${fWeight} ${fSize}px ${cFontFam}`;
              const bpw = Math.min(box.w, Math.max(is34 ? 68 : 72, ctx.measureText(dt).width + 20));
              const bph = Math.min(rowH - 12, Math.max(30, fSize + 16));
              const dAlign = m.align || 'right';
              let bx = box.x + box.w - bpw;
              if (dAlign === 'left') bx = box.x;
              else if (dAlign === 'center') bx = box.cx - bpw / 2;
              if (m.bgColor !== 'transparent') {
                roundRect(ctx, bx, ry + (rowH - bph) / 2, bpw, bph, 9);
                ctx.fillStyle = m.bgColor || tv.accentSoftBg;
                ctx.fill();
                ctx.strokeStyle = m.borderColor || tv.accentBorder;
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
              ctx.fillStyle = m.color || tv.accent;
              ctx.textBaseline = 'middle';
              ctx.textAlign = 'center';
              ctx.fillText(dt, bx + bpw / 2, ry + rowH / 2 + 1);
            }
          }
        });
        ctx.restore();
      }
      ctx.restore();
    } else if (layout === 'bar-chart') {
      // 横向进度条对比榜
      roundRect(ctx, bodyX, bodyY, bodyW, bodyH, 20);
      ctx.fillStyle = tv.cardBg;
      ctx.fill();
      ctx.strokeStyle = tv.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const items = page.items || [];
      const padXIn = is34 ? 26 : 30;
      const padYIn = is34 ? 22 : 28;
      const gap = is34 ? 12 : 16;
      const rowH = (bodyH - padYIn * 2 - gap * Math.max(0, items.length - 1)) / Math.max(1, items.length);
      items.forEach((it, i) => {
        const ry = bodyY + padYIn + i * (rowH + gap);
        const rx = bodyX + padXIn;
        const rw = bodyW - padXIn * 2;
        const enterStart = 0.04 + (it.order ?? i) * stagger;
        const p = clamp01((localT - enterStart) / enterDur);
        const e = easeOutCubic(p);
        const alpha = e * (1 - exitFactor);
        if (alpha <= 0.01) return;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(0, (1 - e) * 10);
        roundRect(ctx, rx, ry, rw, rowH, 14);
        ctx.fillStyle = tv.primarySoftBg;
        ctx.fill();
        ctx.strokeStyle = tv.cardBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        const midY = ry + rowH / 2;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `900 ${is34 ? 24 : 27}px ${FONT_STACK}`;
        ctx.fillStyle = tv.primary;
        ctx.fillText(String(it.num || String(i + 1).padStart(2, '0')), rx + 36, midY);

        ctx.textAlign = 'left';
        const infoX = rx + 68;
        ctx.font = `800 ${is34 ? 23 : 25}px ${FONT_STACK}`;
        ctx.fillStyle = tv.titleInk;
        ctx.fillText(String(it.title || '').slice(0, 10), infoX, it.sub ? midY - 12 : midY);
        if (it.sub) {
          ctx.font = `500 ${is34 ? 16 : 18}px ${FONT_STACK}`;
          ctx.fillStyle = tv.mutedInk;
          ctx.fillText(String(it.sub).slice(0, 12), infoX, midY + 14);
        }

        const badgeW = 92;
        const valW = 96;
        const trackX = rx + (is34 ? 305 : 325);
        const trackW = Math.max(120, rx + rw - 18 - badgeW - valW - 22 - trackX);
        const trackH = is34 ? 28 : 32;
        const pct = Math.max(16, Math.min(100, Number(it.pct) || 60));
        roundRect(ctx, trackX, midY - trackH / 2, trackW, trackH, trackH / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fill();
        ctx.strokeStyle = tv.cardBorder;
        ctx.stroke();

        const fillW = Math.max(trackH, trackW * (pct / 100) * e);
        const grad = ctx.createLinearGradient(trackX, 0, trackX + fillW, 0);
        grad.addColorStop(0, tv.primary);
        grad.addColorStop(1, tv.primaryDeep);
        roundRect(ctx, trackX, midY - trackH / 2, fillW, trackH, trackH / 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.font = `900 ${is34 ? 26 : 29}px ${FONT_STACK}`;
        ctx.fillStyle = tv.primaryInk;
        ctx.fillText(String(it.value || ''), rx + rw - 18 - badgeW - 14, midY + 1);

        const bTxt = String(it.badge || '-').slice(0, 7);
        ctx.font = `800 ${is34 ? 15.5 : 17.5}px ${FONT_STACK}`;
        const bw = Math.min(badgeW, ctx.measureText(bTxt).width + 20);
        const bh = is34 ? 30 : 34;
        roundRect(ctx, rx + rw - 18 - bw, midY - bh / 2, bw, bh, bh / 2);
        ctx.fillStyle = tv.accentSoftBg;
        ctx.fill();
        ctx.strokeStyle = tv.accentBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = tv.accent;
        ctx.fillText(bTxt, rx + rw - 18 - bw / 2, midY + 1);
        ctx.restore();
      });
    } else if (layout === 'split-compare') {
      // 左右双栏 PK / 红黑对比
      const gap = is34 ? 18 : 22;
      const colW = (bodyW - gap) / 2;
      const sides = [
        { x: bodyX, col: page.leftCol || { title: '优选推荐', tag: '优势', items: [] }, isRight: false },
        { x: bodyX + colW + gap, col: page.rightCol || { title: '重点留意', tag: '注意', items: [] }, isRight: true },
      ];
      let ord = 0;
      sides.forEach(({ x, col, isRight }) => {
        roundRect(ctx, x, bodyY, colW, bodyH, 20);
        ctx.fillStyle = tv.cardBg;
        ctx.fill();
        ctx.strokeStyle = isRight ? tv.accentBorder : tv.cardBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const hh = 64;
        ctx.save();
        roundRect(ctx, x, bodyY, colW, hh, 20);
        ctx.clip();
        const hg = ctx.createLinearGradient(x, bodyY, x + colW, bodyY + hh);
        hg.addColorStop(0, isRight ? tv.accent : tv.primary);
        hg.addColorStop(1, isRight ? '#B91C1C' : tv.primaryDeep);
        ctx.fillStyle = hg;
        ctx.fillRect(x, bodyY, colW, hh + 20);
        ctx.restore();

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = `900 ${is34 ? 25 : 28}px ${FONT_STACK}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(col.title || ''), x + 22, bodyY + hh / 2 + 1);
        if (col.tag) {
          ctx.font = `700 16px ${FONT_STACK}`;
          const tw = ctx.measureText(col.tag).width + 22;
          roundRect(ctx, x + colW - 22 - tw, bodyY + (hh - 28) / 2, tw, 28, 14);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fill();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(col.tag, x + colW - 22 - tw / 2, bodyY + hh / 2 + 1);
        }

        const listItems = col.items || [];
        const lGap = 11;
        const lTop = bodyY + hh + 14;
        const lH = bodyH - hh - 28;
        const itemH = (lH - lGap * Math.max(0, listItems.length - 1)) / Math.max(1, listItems.length);
        listItems.forEach((it, idx) => {
          const iy = lTop + idx * (itemH + lGap);
          const curOrd = ord++;
          const p = clamp01((localT - (0.04 + curOrd * stagger)) / enterDur);
          const e = easeOutCubic(p);
          const alpha = e * (1 - exitFactor);
          if (alpha <= 0.01) return;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(0, (1 - e) * 12);
          roundRect(ctx, x + 16, iy, colW - 32, itemH, 12);
          ctx.fillStyle = isRight ? tv.accentSoftBg : tv.primarySoftBg;
          ctx.fill();
          ctx.fillStyle = isRight ? tv.accent : tv.primary;
          ctx.fillRect(x + 16, iy, 6, itemH);

          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.font = `800 ${is34 ? 22 : 24}px ${FONT_STACK}`;
          ctx.fillStyle = tv.titleInk;
          ctx.fillText(String(it.title || '').slice(0, 12), x + 34, iy + 14);
          if (it.badge) {
            ctx.textAlign = 'right';
            ctx.font = `800 15px ${FONT_STACK}`;
            ctx.fillStyle = isRight ? tv.accent : tv.primary;
            ctx.fillText(String(it.badge), x + colW - 28, iy + 18);
          }
          ctx.textAlign = 'left';
          ctx.font = `450 ${is34 ? 17.5 : 19.5}px ${FONT_STACK}`;
          ctx.fillStyle = tv.bodyInk;
          drawTextLines(ctx, wrapLines(ctx, it.desc || '', colW - 64, 2), x + 34, iy + 48, is34 ? 25 : 28);
          ctx.restore();
        });
      });
    } else if (layout === 'grid-3col') {
      // 三栏紧凑速查矩阵
      const colsN = 3;
      const rowsN = is34 ? 3 : 4;
      const gap = is34 ? 14 : 16;
      const cw = (bodyW - gap * (colsN - 1)) / colsN;
      const ch = (bodyH - gap * (rowsN - 1)) / rowsN;
      (page.items || []).slice(0, colsN * rowsN).forEach((it, idx) => {
        const c = idx % colsN;
        const r = Math.floor(idx / colsN);
        const cx = bodyX + c * (cw + gap);
        const cy = bodyY + r * (ch + gap);
        animateDraw(it.order ?? idx, () => {
          roundRect(ctx, cx, cy, cw, ch, 16);
          ctx.fillStyle = tv.cardBg;
          ctx.fill();
          ctx.strokeStyle = tv.cardBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.textBaseline = 'top';
          ctx.textAlign = 'left';
          ctx.font = `900 ${is34 ? 24 : 26}px ${FONT_STACK}`;
          ctx.fillStyle = tv.primary;
          ctx.fillText(String(it.num || String(idx + 1).padStart(2, '0')), cx + 16, cy + 14);
          if (it.tag) {
            drawPill(ctx, String(it.tag).slice(0, 6), cx + cw - 14, cy + 13, 14.5, 9, 4, tv.primarySoftBg, tv.primarySoftInk);
          }

          ctx.font = `900 ${is34 ? 23 : 25}px ${FONT_STACK}`;
          ctx.fillStyle = tv.titleInk;
          let ly = drawTextLines(ctx, wrapLines(ctx, it.title || '', cw - 32, 2), cx + 16, cy + 52, is34 ? 29 : 31);

          if (it.metric) {
            ly += 8;
            ctx.font = `800 ${is34 ? 17 : 18.5}px ${FONT_STACK}`;
            const mw = Math.min(cw - 32, ctx.measureText(String(it.metric)).width + 20);
            roundRect(ctx, cx + 16, ly, mw, 28, 8);
            ctx.fillStyle = tv.accentSoftBg;
            ctx.fill();
            ctx.strokeStyle = tv.accentBorder;
            ctx.stroke();
            ctx.fillStyle = tv.accent;
            ctx.fillText(String(it.metric), cx + 26, ly + 5);
            ly += 38;
          } else ly += 10;

          ctx.font = `450 ${is34 ? 17 : 18.5}px ${FONT_STACK}`;
          ctx.fillStyle = tv.bodyInk;
          drawTextLines(ctx, wrapLines(ctx, it.desc || '', cw - 32, 3), cx + 16, ly, is34 ? 24 : 26);
        });
      });
    } else if (layout === 'editorial-list') {
      // 杂志大序号 + 左侧色条通栏清单
      const items = page.items || [];
      const gap = is34 ? 14 : 18;
      const ih = (bodyH - gap * Math.max(0, items.length - 1)) / Math.max(1, items.length);
      items.forEach((it, idx) => {
        const iy = bodyY + idx * (ih + gap);
        const p = clamp01((localT - (0.04 + (it.order ?? idx) * stagger)) / enterDur);
        const e = easeOutCubic(p);
        const alpha = e * (1 - exitFactor);
        if (alpha <= 0.01) return;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(0, (1 - e) * 10);
        roundRect(ctx, bodyX, iy, bodyW, ih, 16);
        ctx.fillStyle = tv.cardBg;
        ctx.fill();
        ctx.strokeStyle = tv.cardBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.save();
        roundRect(ctx, bodyX, iy, bodyW, ih, 16);
        ctx.clip();
        ctx.fillStyle = tv.primary;
        ctx.fillRect(bodyX, iy, 10, ih);
        ctx.restore();

        const midY = iy + ih / 2;
        ctx.save();
        ctx.globalAlpha = alpha * 0.34;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `900 ${is34 ? 62 : 70}px ${FONT_STACK}`;
        ctx.fillStyle = tv.primary;
        ctx.fillText(String(it.num || String(idx + 1).padStart(2, '0')), bodyX + 64, midY + 2);
        ctx.restore();

        const rightPad = 24;
        const maxRight = bodyX + bodyW - rightPad - 138;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.font = `900 ${is34 ? 28 : 31}px ${FONT_STACK}`;
        ctx.fillStyle = tv.titleInk;
        const tStr = String(it.title || '');
        ctx.fillText(tStr, bodyX + 124, midY - 34);
        const tw = ctx.measureText(tStr).width;
        if (it.sub && bodyX + 124 + tw + 12 < maxRight - 60) {
          ctx.font = `700 ${is34 ? 19 : 21}px ${FONT_STACK}`;
          ctx.fillStyle = tv.primary;
          ctx.fillText(String(it.sub).slice(0, 10), bodyX + 124 + tw + 12, midY - 26);
        }
        ctx.font = `450 ${is34 ? 19 : 21}px ${FONT_STACK}`;
        ctx.fillStyle = tv.bodyInk;
        drawTextLines(ctx, wrapLines(ctx, it.desc || '', maxRight - (bodyX + 124), 2), bodyX + 124, midY + 6, is34 ? 26 : 29);

        if (it.metric) {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.font = `900 ${is34 ? 26 : 29}px ${FONT_STACK}`;
          ctx.fillStyle = tv.accent;
          ctx.fillText(String(it.metric), bodyX + bodyW - rightPad, it.tag ? midY - 14 : midY);
        }
        if (it.tag) {
          drawPill(ctx, String(it.tag), bodyX + bodyW - rightPad, midY + 6, 16, 12, 5, tv.accentSoftBg, tv.accent, tv.accentBorder);
        }
        ctx.restore();
      });
    }
  }

  // 底部进度条与口径
  const footY = H - footerH - padBot + 8;
  if (!isRankingHeader) {
    roundRect(ctx, padX, footY, innerW, 4, 2);
    ctx.fillStyle = tv.cardBorder;
    ctx.fill();
    const pw = Math.max(0, Math.min(innerW, innerW * (t / totalDuration)));
    if (pw > 0) {
      roundRect(ctx, padX, footY, pw, 4, 2);
      ctx.fillStyle = tv.primary;
      ctx.fill();
    }
  }
  const ftSt = hdrStyles.footer || {};
  const ftAlign = ftSt.align || (isRankingHeader ? 'center' : 'left');
  const ftSize = Number(ftSt.fontSize) || (isRankingHeader ? (is34 ? 16 : 19) : (is34 ? 15.5 : 18));
  const ftLH = ftSize * (Number(ftSt.lineHeight) || (is34 ? 1.44 : 1.5));
  ctx.textBaseline = 'top';
  ctx.textAlign = ftAlign;
  ctx.font = `450 ${ftSize}px ${resolveFont(ftSt.fontFamily)}`;
  ctx.fillStyle = ftSt.color || tv.mutedInk;
  const footLines = wrapLines(ctx, project?.meta?.footer || '', innerW, 3);
  const footX = ftAlign === 'center' ? W / 2 : (ftAlign === 'right' ? W - padX : padX);
  drawTextLines(ctx, footLines, footX, footY + 13, ftLH);
  ctx.textAlign = 'left';
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

import { Muxer, ArrayBufferTarget } from './vendor/mp4-muxer.mjs';

const QUALITY_MAP = {
  '1080p': { scale: 1, label: '1080P', bitrate30: 14_000_000, bitrate60: 22_000_000 },
  '2k': { scale: 1.5, label: '2K 超清', bitrate30: 24_000_000, bitrate60: 36_000_000 },
  '4k': { scale: 2, label: '4K 极致', bitrate30: 38_000_000, bitrate60: 55_000_000 },
};

export function getExportDims(project, opts = {}) {
  const is34 = (project?.meta?.aspect || '3:4') !== '9:16';
  const baseW = 1080;
  const baseH = is34 ? 1440 : 1920;
  const qKey = String(opts.quality || project?.meta?.quality || '2k').toLowerCase();
  const q = QUALITY_MAP[qKey] || QUALITY_MAP['2k'];
  const fps = Number(opts.fps || project?.meta?.fps) === 60 ? 60 : 30;
  const width = Math.round((baseW * q.scale) / 2) * 2;
  const height = Math.round((baseH * q.scale) / 2) * 2;
  const bitrate = fps === 60 ? q.bitrate60 : q.bitrate30;
  return { scale: q.scale, quality: qKey in QUALITY_MAP ? qKey : '2k', qualityLabel: q.label, width, height, fps, bitrate, is34 };
}

function escXmlText(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function hasCustomHtmlPage(project) {
  return (project?.pages || []).some(p => p.layout === 'custom-html' && p.customTemplate);
}

async function renderCustomHtmlToCanvas(ctx, project, themes, tRaw, dims) {
  const pages = project?.pages || [];
  let cursor = 0, activeIdx = Math.max(0, pages.length - 1), pageStart = 0;
  for (let i = 0; i < pages.length; i++) {
    const d = Number(pages[i].duration) || 3;
    if (tRaw >= cursor && tRaw < cursor + d) { activeIdx = i; pageStart = cursor; break; }
    cursor += d;
  }
  const page = pages[activeIdx];
  const localT = tRaw - pageStart;
  const H = dims.is34 ? 1440 : 1920;
  const ct = page?.customTemplate || {};
  const stagger = page?.stagger ?? 0.12;
  const enterDur = page?.cardEnterDuration ?? 0.28;

  const sanitize = (str) => String(str || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const interp = (tpl, obj) => String(tpl || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => escXmlText(obj?.[k] ?? ''));
  const itemTpl = sanitize(ct.itemHtml || '<div class="ch-card">{{num}} {{title}}</div>');
  const itemsHtml = (page?.items || []).map((it, idx) => {
    const p = clamp01((localT - (0.04 + (it.order ?? idx) * stagger)) / enterDur);
    const e = easeOutCubic(p);
    const inner = interp(itemTpl, {
      num: it.num || String(idx + 1).padStart(2, '0'),
      title: it.title || '', sub: it.sub || '', metric: it.metric || it.value || '', tag: it.tag || it.badge || '', desc: it.desc || '',
    });
    return `<div class="ch-item" style="opacity:${e.toFixed(3)};transform:translateY(${((1 - e) * 14).toFixed(1)}px);">${inner}</div>`;
  }).join('');

  const pageHtml = sanitize(ct.pageHtml || '<div>{{items}}</div>')
    .replace(/\{\{\s*title\s*\}\}/g, escXmlText(project?.meta?.title || ''))
    .replace(/\{\{\s*titleAccent\s*\}\}/g, escXmlText(project?.meta?.titleAccent || ''))
    .replace(/\{\{\s*subtitle\s*\}\}/g, escXmlText(project?.meta?.subtitle || ''))
    .replace(/\{\{\s*eyebrow\s*\}\}/g, escXmlText(page?.eyebrow || project?.meta?.eyebrowBadge || ''))
    .replace(/\{\{\s*pageLabel\s*\}\}/g, escXmlText(page?.pageLabel || ''))
    .replace(/\{\{\s*footer\s*\}\}/g, escXmlText(project?.meta?.footer || ''))
    .replace(/\{\{\{\s*items\s*\}\}\}|\{\{\s*items\s*\}\}/g, itemsHtml);

  const wrapper = document.createElement('div');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrapper.style.width = '1080px';
  wrapper.style.height = `${H}px`;
  wrapper.style.overflow = 'hidden';
  wrapper.style.fontFamily = FONT_STACK;
  wrapper.innerHTML = `<style>${String(ct.css || '').replace(/<\/style>/gi, '')}</style>${pageHtml}`;
  const xhtml = new XMLSerializer().serializeToString(wrapper);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${H}"><foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('自由版式 SVG foreignObject 渲染失败，建议改用「连接本机工作台」无损 FFmpeg 渲染'));
      img.src = url;
    });
    ctx.setTransform(dims.scale, 0, 0, dims.scale, 0, 0);
    ctx.clearRect(0, 0, 1080, H);
    ctx.drawImage(img, 0, 0, 1080, H);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportCurrentPagePng(project, themes, timeSec, customName = null, opts = {}) {
  if (document.fonts?.ready) await document.fonts.ready;
  const dims = getExportDims(project, opts);
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (hasCustomHtmlPage(project)) {
    await renderCustomHtmlToCanvas(ctx, project, themes, timeSec, dims);
  } else {
    ctx.scale(dims.scale, dims.scale);
    drawProjectFrame(ctx, project, themes, timeSec);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
  const filename = customName || `${safeTitle}_${dims.is34 ? '3x4' : '9x16'}_${dims.quality}.png`;
  triggerDownload(blob, filename);
  return filename;
}

export async function exportAllPagesPng(project, themes, opts = {}) {
  const pages = project?.pages || [];
  let cursor = 0;
  const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
  const dims = getExportDims(project, opts);
  for (let i = 0; i < pages.length; i++) {
    const d = Number(pages[i].duration) || 3;
    const t = cursor + Math.max(0.6, d - 0.5);
    await exportCurrentPagePng(project, themes, t, `${safeTitle}_P${String(i + 1).padStart(2, '0')}_${dims.quality}.png`, opts);
    cursor += d;
    await new Promise(r => setTimeout(r, 220));
  }
  return pages.length;
}

function pickSupportedVideoMime() {
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.640032', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1.640028', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/mp4;codecs=avc1.4d4028', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return { mime: 'video/webm', ext: 'webm' };
}

async function probeH264WebCodecsConfig(width, height, fps, bitrate) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const codecs = [
    'avc1.640034', 'avc1.640033', 'avc1.640032', 'avc1.64002a',
    'avc1.4d4034', 'avc1.4d4033', 'avc1.4d4032', 'avc1.4d402a',
    'avc1.42e032', 'avc1.42e02a',
  ];
  const hwModes = ['prefer-hardware', 'no-preference', 'prefer-software'];
  for (const hw of hwModes) {
    for (const codec of codecs) {
      const cfg = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'quality',
        hardwareAcceleration: hw,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(cfg);
        if (support?.supported) return cfg;
      } catch {}
    }
  }
  return null;
}

async function encodeWithWebCodecs(project, themes, dims, totalDuration, onProgress) {
  const cfg = await probeH264WebCodecsConfig(dims.width, dims.height, dims.fps, dims.bitrate);
  if (!cfg) return null;

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: dims.width,
      height: dims.height,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => { encodeError = err; },
  });
  encoder.configure(cfg);

  // 计算每页起始帧，确保翻页首帧强制为关键帧（画质最锐利）
  const pageStartFrames = new Set([0]);
  let cursorSec = 0;
  for (const p of (project?.pages || [])) {
    cursorSec += Number(p.duration) || 3;
    pageStartFrames.add(Math.round(cursorSec * dims.fps));
  }

  const totalFrames = Math.max(1, Math.round(totalDuration * dims.fps));
  const frameDurUs = Math.round(1_000_000 / dims.fps);

  const isCustom = hasCustomHtmlPage(project);
  for (let f = 0; f < totalFrames; f++) {
    if (encodeError) throw encodeError;
    const t = f / dims.fps;
    if (isCustom) {
      await renderCustomHtmlToCanvas(ctx, project, themes, t, dims);
    } else {
      ctx.setTransform(dims.scale, 0, 0, dims.scale, 0, 0);
      drawProjectFrame(ctx, project, themes, t);
    }

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((f * 1_000_000) / dims.fps),
      duration: frameDurUs,
    });
    const isKey = (f % dims.fps === 0) || pageStartFrames.has(f);
    encoder.encode(frame, { keyFrame: isKey });
    frame.close();

    // 背压控制：防止队列堆积占用过多显存
    if (encoder.encodeQueueSize > 8) {
      await new Promise(r => setTimeout(r, 12));
    } else if (f % 3 === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
    if (onProgress && (f % 2 === 0 || f === totalFrames - 1)) {
      onProgress(Math.min(99, Math.round(((f + 1) / totalFrames) * 100)), t, totalDuration, `WebCodecs 逐帧超清 (${dims.width}×${dims.height} · ${dims.fps}fps)`);
    }
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw encodeError;
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
  const filename = `${safeTitle}_${dims.is34 ? '3x4' : '9x16'}_${dims.quality}_${dims.fps}fps_${Math.round(totalDuration)}s.mp4`;
  triggerDownload(blob, filename);
  if (onProgress) onProgress(100, totalDuration, totalDuration, `WebCodecs 逐帧超清 (${dims.width}×${dims.height} · ${dims.fps}fps)`);
  return {
    filename,
    ext: 'mp4',
    sizeMb: Number((blob.size / 1024 / 1024).toFixed(2)),
    engine: 'WebCodecs H.264 逐帧超清',
    resolution: `${dims.width}×${dims.height}`,
    fps: dims.fps,
    codec: cfg.codec,
  };
}

async function encodeWithMediaRecorder(project, themes, dims, totalDuration, onProgress) {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('当前浏览器不支持 WebCodecs 或 MediaRecorder，请改用新版 Chrome / Edge 或使用「导出全部页 PNG」');
  }
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(dims.scale, 0, 0, dims.scale, 0, 0);
  drawProjectFrame(ctx, project, themes, 0);

  const stream = canvas.captureStream(dims.fps);
  const picked = pickSupportedVideoMime();
  const targetBps = Math.min(35_000_000, dims.bitrate);
  const recorder = new MediaRecorder(stream, { mimeType: picked.mime, videoBitsPerSecond: targetBps });
  const chunks = [];
  recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

  const done = new Promise((resolve, reject) => {
    recorder.onerror = (ev) => reject(ev.error || new Error('录制失败'));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: picked.mime });
      const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
      const filename = `${safeTitle}_${dims.is34 ? '3x4' : '9x16'}_${dims.quality}_${dims.fps}fps_${Math.round(totalDuration)}s.${picked.ext}`;
      triggerDownload(blob, filename);
      resolve({
        filename,
        ext: picked.ext,
        sizeMb: Number((blob.size / 1024 / 1024).toFixed(2)),
        engine: `高码率 MediaRecorder (${Math.round(targetBps / 1_000_000)} Mbps)`,
        resolution: `${dims.width}×${dims.height}`,
        fps: dims.fps,
      });
    };
  });

  recorder.start(100);
  const startPerf = performance.now();

  await new Promise((resolve) => {
    function step(now) {
      const elapsed = (now - startPerf) / 1000;
      const t = Math.min(totalDuration, elapsed);
      ctx.setTransform(dims.scale, 0, 0, dims.scale, 0, 0);
      drawProjectFrame(ctx, project, themes, t);
      if (onProgress) onProgress(Math.min(100, Math.round((t / totalDuration) * 100)), t, totalDuration, `MediaRecorder 实时录制 (${dims.width}×${dims.height})`);
      if (elapsed >= totalDuration) {
        setTimeout(() => { recorder.stop(); resolve(); }, 120);
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
  return done;
}

export async function recordProjectVideo(project, themes, onProgress, opts = {}) {
  if (document.fonts?.ready) await document.fonts.ready;
  const dims = getExportDims(project, opts);
  const totalDuration = (project?.pages || []).reduce((a, p) => a + (Number(p.duration) || 3), 0) || 1;

  // 优先走 WebCodecs 逐帧离线 H.264 真 MP4 编码（无掉帧、开头不糊）
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    try {
      const res = await encodeWithWebCodecs(project, themes, dims, totalDuration, onProgress);
      if (res) return res;
    } catch (err) {
      console.warn('WebCodecs 编码失败，自动回退高码率 MediaRecorder:', err);
    }
  }
  return encodeWithMediaRecorder(project, themes, dims, totalDuration, onProgress);
}
