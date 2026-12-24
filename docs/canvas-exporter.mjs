/**
 * Quick Cards Studio · 浏览器原生 Canvas 2D 高清渲染与视频录制引擎
 * 零第三方依赖、零 CORS 污染，直接在浏览器中导出 1080×1440 / 1080×1920 高清 PNG 与 MP4/WebM 视频。
 */

const FONT_STACK = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "WenQuanYi Micro Hei", system-ui, sans-serif';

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

function drawSchoolCard(ctx, card, rect, tv, compact, is34) {
  const { x, y, w, h } = rect;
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
  const nameSize = compact ? 22 : (is34 ? 25 : 28);
  const pillFont = compact ? 15 : (is34 ? 16 : 18);
  const pillPadX = compact ? 9 : 11;
  const pillPadY = compact ? 4 : 5;
  const tealSize = compact ? 18.5 : (is34 ? 21 : 23);
  const amberSize = compact ? 17.5 : (is34 ? 19.5 : 21.5);
  const bodySize = compact ? 18 : (is34 ? 20 : 22.5);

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
  ctx.font = `900 ${numSize}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primary;
  const numStr = String(card.num || '');
  ctx.fillText(numStr, x + padX, y + padY + 1);
  const numW = ctx.measureText(numStr).width + 9;

  // 校名
  const nameMaxW = Math.max(80, w - padX * 2 - numW - badgeAreaW - 12);
  ctx.font = `800 ${nameSize}px ${FONT_STACK}`;
  ctx.fillStyle = tv.titleInk;
  const nameLines = wrapLines(ctx, card.name || '', nameMaxW, 2);
  const nameEndY = drawTextLines(ctx, nameLines, x + padX + numW, y + padY, nameSize * 1.24);

  let cy = Math.max(nameEndY, by) + (compact ? 10 : (is34 ? 14 : 18));
  const contentW = w - padX * 2;

  // 主色亮点
  ctx.font = `700 ${tealSize}px ${FONT_STACK}`;
  ctx.fillStyle = tv.primary;
  const tealLines = wrapLines(ctx, card.teal || '', contentW, 2);
  cy = drawTextLines(ctx, tealLines, x + padX, cy, tealSize * 1.35) + (compact ? 8 : 11);

  // 强调色 ★ 胶囊
  if (card.amber) {
    ctx.font = `800 ${amberSize}px ${FONT_STACK}`;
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
    ctx.font = `450 ${bodySize}px ${FONT_STACK}`;
    ctx.fillStyle = tv.bodyInk;
    const maxBodyLines = Math.max(1, Math.floor((y + h - padY - cy) / (bodySize * 1.42)));
    const bLines = wrapLines(ctx, card.body, contentW, Math.min(3, maxBodyLines));
    drawTextLines(ctx, bLines, x + padX, cy, bodySize * 1.42);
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

  // 顶部固定区
  ctx.textBaseline = 'top';
  if (isRankingHeader) {
    // 复刻降分榜头部：左上蓝胶囊 + 右上页码 + 居中双色超大标题 + 副标题 + 红框公式条
    const badgeTxt = page?.eyebrow || project?.meta?.eyebrowBadge || '2026 数据榜单';
    const bFont = is34 ? 22 : 26;
    ctx.font = `800 ${bFont}px ${FONT_STACK}`;
    const bw = ctx.measureText(badgeTxt).width + 40;
    const bh = bFont + 14;
    roundRect(ctx, padX, padTop, bw, bh, bh / 2);
    ctx.fillStyle = tv.primary;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(badgeTxt, padX + 20, padTop + 7);

    ctx.textAlign = 'right';
    ctx.font = `700 ${is34 ? 26 : 32}px ${FONT_STACK}`;
    ctx.fillStyle = tv.mutedInk;
    ctx.fillText(page?.pageLabel || `${activeIdx + 1}/${pages.length}`, W - padX, padTop + 6);

    const tFont = is34 ? 62 : 74;
    ctx.font = `900 ${tFont}px ${FONT_STACK}`;
    const t1 = String(project?.meta?.title || '');
    const t2 = String(project?.meta?.titleAccent || '');
    const gapTitle = t2 ? 14 : 0;
    const w1 = ctx.measureText(t1).width;
    const w2 = t2 ? ctx.measureText(t2).width : 0;
    const startX = (W - (w1 + gapTitle + w2)) / 2;
    const titleY = padTop + bh + (is34 ? 12 : 16);
    ctx.textAlign = 'left';
    ctx.fillStyle = tv.primaryInk;
    ctx.fillText(t1, startX, titleY);
    if (t2) {
      ctx.fillStyle = tv.accent;
      ctx.fillText(t2, startX + w1 + gapTitle, titleY);
    }

    const subY = titleY + tFont + (is34 ? 12 : 16);
    const subTxt = String(project?.meta?.subtitle || '');
    if (subTxt) {
      const sFont = is34 ? 20 : 23;
      const parts = subTxt.split('·');
      ctx.font = `800 ${sFont}px ${FONT_STACK}`;
      const p0 = parts.length > 1 ? `${parts[0].trim()} · ` : subTxt;
      const pRest = parts.length > 1 ? parts.slice(1).join('·').trim() : '';
      const wp0 = ctx.measureText(p0).width;
      ctx.font = `600 ${sFont}px ${FONT_STACK}`;
      const wpRest = pRest ? ctx.measureText(pRest).width : 0;
      const sx = (W - wp0 - wpRest) / 2;
      ctx.font = `800 ${sFont}px ${FONT_STACK}`;
      ctx.fillStyle = tv.primary;
      ctx.fillText(p0, sx, subY);
      if (pRest) {
        ctx.font = `600 ${sFont}px ${FONT_STACK}`;
        ctx.fillStyle = tv.primaryInk;
        ctx.fillText(pRest, sx + wp0, subY);
      }
    }

    const fTxt = String(project?.meta?.formula || '');
    if (fTxt) {
      const fFont = is34 ? 16.5 : 19;
      ctx.font = `600 ${fFont}px ${FONT_STACK}`;
      const fw = Math.min(innerW, ctx.measureText(fTxt).width + 36);
      const fh = fFont + 12;
      const fx = (W - fw) / 2;
      const fy = subY + (is34 ? 32 : 40);
      roundRect(ctx, fx, fy, fw, fh, fh / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.strokeStyle = tv.accentBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = tv.accent;
      ctx.fillText(fTxt, W / 2, fy + 6);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.textAlign = 'left';
    ctx.font = `700 ${is34 ? 22 : 25}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primary;
    ctx.fillText(page?.eyebrow || '', padX, padTop);

    ctx.textAlign = 'right';
    ctx.font = `800 ${is34 ? 26 : 32}px ${FONT_STACK}`;
    ctx.fillStyle = tv.primaryInk;
    ctx.fillText(page?.pageLabel || `${String(activeIdx + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`, W - padX, padTop - 2);

    ctx.textAlign = 'left';
    ctx.font = `900 ${is34 ? 50 : 62}px ${FONT_STACK}`;
    ctx.fillStyle = tv.titleInk;
    ctx.fillText(project?.meta?.title || '', padX, padTop + (is34 ? 36 : 48));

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
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, false, is34));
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
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, true, is34));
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
        animateDraw(c.order ?? 0, () => drawSchoolCard(ctx, c, r, tv, false, is34));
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
        animateDraw(c.order ?? i, () => drawSchoolCard(ctx, c, { x: bodyX + i * (cw + 18), y: bodyY, w: cw, h: topH }, tv, false, is34));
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
        animateDraw(c.order ?? i, () => drawSchoolCard(ctx, c, { x: bodyX + i * (cw + 18), y: bodyY, w: cw, h: topH }, tv, false, is34));
      });
      if (page.overviewCard) {
        animateDraw(page.overviewCard.order ?? 2, () => drawOverviewCard(ctx, page.overviewCard, { x: bodyX, y: bodyY + topH + gap, w: bodyW, h: ovH }, tv, is34));
      }
      if (page.compareCard) {
        animateDraw(page.compareCard.order ?? 3, () => drawCompareCard(ctx, page.compareCard, { x: bodyX, y: bodyY + topH + ovH + gap * 2, w: bodyW, h: cmpH }, tv, is34));
      }
    } else if (layout === 'ranking-table') {
      const cols = page.columns || ['院校 / 专业', '投档分', '学费', '降分'];
      const colDropW = is34 ? 100 : 104;
      const colExtraW = is34 ? 104 : 106;
      const colScoreW = is34 ? 122 : 126;
      const colDropX = bodyX + bodyW - 18;
      const colExtraCx = colDropX - colDropW - colExtraW / 2;
      const colScoreCx = colDropX - colDropW - colExtraW - colScoreW / 2;

      // 表头行
      const thH = is34 ? 44 : 50;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `800 ${is34 ? 22 : 24}px ${FONT_STACK}`;
      ctx.fillStyle = tv.primaryInk;
      ctx.fillText(cols[0] || '', bodyX + 18, bodyY + thH / 2);

      ctx.textAlign = 'center';
      ctx.fillText(cols[1] || '', colScoreCx, bodyY + thH / 2);
      ctx.fillText(cols[2] || '', colExtraCx, bodyY + thH / 2);

      // 朱红实心表头徽章
      const dTxt = cols[3] || '降分';
      const dw = ctx.measureText(dTxt).width + 34;
      const dh = is34 ? 36 : 40;
      roundRect(ctx, colDropX - dw, bodyY + (thH - dh) / 2, dw, dh, 10);
      ctx.fillStyle = tv.accent;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${is34 ? 22 : 24}px ${FONT_STACK}`;
      ctx.fillText(dTxt, colDropX - dw / 2, bodyY + thH / 2 + 1);

      // 固定槽位斑马纹圆角长条
      const slotCount = Number(page.slots) || (is34 ? 12 : 18);
      const rowsTop = bodyY + thH + 8;
      const gap = is34 ? 8 : 9;
      const rowH = (bodyH - thH - 8 - gap * (slotCount - 1)) / slotCount;
      const dataRows = page.rows || [];

      for (let i = 0; i < slotCount; i++) {
        const ry = rowsTop + i * (rowH + gap);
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
        ctx.textBaseline = 'middle';

        // 序号
        ctx.textAlign = 'right';
        ctx.font = `700 ${is34 ? 20 : 21}px ${FONT_STACK}`;
        ctx.fillStyle = '#8EA3BC';
        ctx.fillText(String(r.num ?? String(i + 1).padStart(2, '0')), bodyX + 54, midY);

        // 校名 + 亮蓝专业
        const maxNameRight = colScoreCx - colScoreW / 2 - 12;
        ctx.textAlign = 'left';
        ctx.font = `700 ${is34 ? 24 : 25}px ${FONT_STACK}`;
        ctx.fillStyle = tv.primaryInk;
        const schoolStr = String(r.school || '');
        const sx = bodyX + 66;
        ctx.fillText(schoolStr, sx, midY);
        const sw = ctx.measureText(schoolStr).width;
        if (r.major) {
          ctx.font = `600 ${is34 ? 24 : 25}px ${FONT_STACK}`;
          ctx.fillStyle = tv.primary;
          let mStr = String(r.major);
          const avail = Math.max(40, maxNameRight - (sx + sw + 10));
          while (mStr.length > 2 && ctx.measureText(mStr).width > avail) {
            mStr = mStr.slice(0, -1);
          }
          if (mStr !== String(r.major)) mStr += '…';
          ctx.fillText(mStr, sx + sw + 10, midY);
        }

        // 投档分（纯黑特粗）
        ctx.textAlign = 'center';
        ctx.font = `900 ${is34 ? 31 : 32}px ${FONT_STACK}`;
        ctx.fillStyle = '#081226';
        ctx.fillText(String(r.score ?? ''), colScoreCx, midY);

        // 学费
        const extraStr = String(r.extra ?? '-').trim();
        ctx.font = `600 ${is34 ? 21 : 22}px ${FONT_STACK}`;
        ctx.fillStyle = extraStr === '-' ? '#9BB0C9' : tv.primary;
        ctx.fillText(extraStr, colExtraCx, midY);

        // 降分徽章（留空不画框）
        const hasDrop = r.drop !== undefined && r.drop !== null && String(r.drop).trim() !== '';
        if (hasDrop) {
          const dt = String(r.drop);
          ctx.font = `900 ${is34 ? 25 : 26}px ${FONT_STACK}`;
          const bpw = Math.max(is34 ? 68 : 72, ctx.measureText(dt).width + 22);
          const bph = Math.min(rowH - 12, is34 ? 42 : 44);
          roundRect(ctx, colDropX - bpw, ry + (rowH - bph) / 2, bpw, bph, 9);
          ctx.fillStyle = tv.accentSoftBg;
          ctx.fill();
          ctx.strokeStyle = tv.accentBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = tv.accent;
          ctx.textAlign = 'center';
          ctx.fillText(dt, colDropX - bpw / 2, ry + rowH / 2 + 1);
        }
        ctx.restore();
      }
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
  ctx.textBaseline = 'top';
  ctx.textAlign = isRankingHeader ? 'center' : 'left';
  ctx.font = `450 ${isRankingHeader ? (is34 ? 16 : 19) : (is34 ? 15.5 : 18)}px ${FONT_STACK}`;
  ctx.fillStyle = tv.mutedInk;
  const footLines = wrapLines(ctx, project?.meta?.footer || '', innerW, 3);
  drawTextLines(ctx, footLines, isRankingHeader ? W / 2 : padX, footY + 13, is34 ? 23 : 27);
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

export async function exportCurrentPagePng(project, themes, timeSec, customName = null) {
  if (document.fonts?.ready) await document.fonts.ready;
  const is34 = (project?.meta?.aspect || '3:4') !== '9:16';
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = is34 ? 1440 : 1920;
  const ctx = canvas.getContext('2d');
  drawProjectFrame(ctx, project, themes, timeSec);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
  const filename = customName || `${safeTitle}_${is34 ? '3x4' : '9x16'}.png`;
  triggerDownload(blob, filename);
  return filename;
}

export async function exportAllPagesPng(project, themes) {
  const pages = project?.pages || [];
  let cursor = 0;
  const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
  for (let i = 0; i < pages.length; i++) {
    const d = Number(pages[i].duration) || 3;
    const t = cursor + Math.max(0.6, d - 0.5);
    await exportCurrentPagePng(project, themes, t, `${safeTitle}_P${String(i + 1).padStart(2, '0')}.png`);
    cursor += d;
    await new Promise(r => setTimeout(r, 220));
  }
  return pages.length;
}

function pickSupportedVideoMime() {
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return { mime: 'video/webm', ext: 'webm' };
}

export async function recordProjectVideo(project, themes, onProgress) {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('当前浏览器不支持 MediaRecorder 视频录制，请改用新版 Chrome / Edge 或使用「导出全部页 PNG」');
  }
  if (document.fonts?.ready) await document.fonts.ready;

  const is34 = (project?.meta?.aspect || '3:4') !== '9:16';
  const totalDuration = (project?.pages || []).reduce((a, p) => a + (Number(p.duration) || 3), 0) || 1;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = is34 ? 1440 : 1920;
  const ctx = canvas.getContext('2d');

  drawProjectFrame(ctx, project, themes, 0);
  const stream = canvas.captureStream(30);
  const picked = pickSupportedVideoMime();
  const recorder = new MediaRecorder(stream, { mimeType: picked.mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

  const done = new Promise((resolve, reject) => {
    recorder.onerror = (ev) => reject(ev.error || new Error('录制失败'));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: picked.mime });
      const safeTitle = String(project?.meta?.title || 'quick-cards').replace(/[\\/:*?"<>|\s]+/g, '_');
      const filename = `${safeTitle}_${is34 ? '3x4' : '9x16'}_${Math.round(totalDuration)}s.${picked.ext}`;
      triggerDownload(blob, filename);
      resolve({ filename, ext: picked.ext, sizeMb: Number((blob.size / 1024 / 1024).toFixed(2)) });
    };
  });

  recorder.start(100);
  const startPerf = performance.now();

  await new Promise((resolve) => {
    function step(now) {
      const elapsed = (now - startPerf) / 1000;
      const t = Math.min(totalDuration, elapsed);
      drawProjectFrame(ctx, project, themes, t);
      if (onProgress) onProgress(Math.min(100, Math.round((t / totalDuration) * 100)), t, totalDuration);
      if (elapsed >= totalDuration) {
        setTimeout(() => {
          recorder.stop();
          resolve();
        }, 120);
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });

  return done;
}
