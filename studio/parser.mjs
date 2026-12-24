/**
 * Quick Cards Studio · 文案 + 标题智能自动生成引擎（双引擎）
 * 1) generateProjectFromScript：零外部依赖、零 API Key 的本地中文语义解析与排版引擎
 * 2) generateProjectWithLLM：可选 OpenAI 兼容 / Gemini API 深度精炼（失败自动无感降级本地引擎）
 */

const THEME_RULES = [
  {
    id: 'navy-gold',
    label: '深海蓝 · 财经烫金',
    tealLegend: '深蓝 = 核心逻辑/定位',
    amberLegend: '烫金 ★ = 关键收益/亮点',
    keywords: ['财经', '金融', '基金', '股票', 'ETF', '债券', '资产', '理财', '商业', '创业', '房产', '买房', '赚钱', '薪资', '年薪', '税', '医保', '养老', '工资', '营收', '利润', '市值', '投资', '搞钱', '副业'],
  },
  {
    id: 'crimson-editorial',
    label: '朱红报刊 · 热点快讯',
    tealLegend: '朱红 = 关键风险/要点',
    amberLegend: '琥珀 ★ = 避坑/重磅提醒',
    keywords: ['避坑', '红黑榜', '黑榜', '警告', '政策', '新规', '严查', '热点', '必看', '千万别', '踩雷', '骗局', '套路', '紧急', '速报', '曝光', '翻车', '后悔', '别再', '禁用', '淘汰'],
  },
  {
    id: 'slate-tech',
    label: '冷灰靛蓝 · 科技效率',
    tealLegend: '靛蓝 = 核心功能/定位',
    amberLegend: '青蓝 ★ = 效率王牌/亮点',
    keywords: ['AI', '人工智能', '工具', '软件', 'App', 'APP', '大模型', 'LLM', 'ChatGPT', 'Claude', 'Gemini', '代码', '编程', '科技', '数码', '芯片', '效率', '插件', '开源', '自动化', '工作流', '提示词', 'Agent', '显卡', '电脑', '网站', '神器', '办公'],
  },
  {
    id: 'sage-minimal',
    label: '鼠尾草绿 · 极简健康',
    tealLegend: '森绿 = 核心功效/方向',
    amberLegend: '暖橙 ★ = 实用亮点/注意',
    keywords: ['健康', '养生', '医疗', '饮食', '睡眠', '减脂', '减肥', '健身', '心理', '书单', '阅读', '书籍', '成长', '习惯', '营养', '维生素', '护眼', '护肤', '抗衰', '焦虑', '情绪', '冥想', '医院', '体检'],
  },
  {
    id: 'warm-amber',
    label: '暖杏琥珀 · 干货清单',
    tealLegend: '琥珀 = 核心推荐/特色',
    amberLegend: '深青 ★ = 性价比/加分项',
    keywords: ['职场', '面试', '简历', '育儿', '带娃', '好物', '生活', '美食', '旅行', '旅游', '攻略', '消费', '母婴', '装修', '家电', '租房', '省钱', '平替', '技巧', '方法', '必买', '宝藏', '城市'],
  },
  {
    id: 'mint-academic',
    label: '薄荷青 · 学术教育',
    tealLegend: '青绿 = 核心优势/方向',
    amberLegend: '橙金 ★ = 门槛/王牌亮点',
    keywords: ['高考', '志愿', '大学', '院校', '中外合办', '4+0', '3+1', '2+2', '1+3', '考研', '保研', '留学', '专业', '学校', '985', '211', 'C9', '本科', '特控线', '学费', 'QS', '综评', '校测', '录取', '学科', '教育', '考生'],
  },
  {
    id: 'ice-blue-red',
    label: '冰蓝朱红 · 榜单排行',
    tealLegend: '蓝字 = 专业/学费',
    amberLegend: '红框 = 降分差值',
    keywords: ['降分榜', '排行榜', '投档分', '中外合作', '分差', '位次', '榜单', 'TOP榜'],
  },
];

const THEME_BY_ID = Object.fromEntries(THEME_RULES.map(r => [r.id, r]));

const CN_NUM_MAP = {
  '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5,
  '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
};

function parseChineseNum(str) {
  if (!str) return null;
  if (/^\d+$/.test(str)) return Number(str);
  if (str.length === 1 && CN_NUM_MAP[str] != null) return CN_NUM_MAP[str];
  if (str.startsWith('十')) return 10 + (CN_NUM_MAP[str.slice(1)] ?? 0);
  if (str.includes('十')) {
    const [a, b] = str.split('十');
    return (CN_NUM_MAP[a] ?? 1) * 10 + (CN_NUM_MAP[b] ?? 0);
  }
  return null;
}

export function detectTheme(text) {
  const lower = String(text || '').toLowerCase();
  let best = THEME_RULES.find(r => r.id === 'mint-academic');
  let bestScore = 0;

  for (const rule of THEME_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const k = kw.toLowerCase();
      const idx = lower.indexOf(k);
      if (idx >= 0) {
        // 统计出现次数，上限加权避免单一词刷爆
        const re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        const matches = lower.match(re);
        score += Math.min(4, matches ? matches.length : 1) * (kw.length >= 2 ? 2 : 1);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule;
    }
  }
  return bestScore > 0 ? best : THEME_BY_ID['warm-amber'];
}

function cleanText(s) {
  return String(s || '')
    .replace(/\r/g, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function smartTruncate(str, maxLen) {
  const s = cleanText(str).replace(/[。；，、,.!?！？]+$/g, '');
  if (s.length <= maxLen) return s;
  const sub = s.slice(0, maxLen);
  const cut = Math.max(sub.lastIndexOf('；'), sub.lastIndexOf('。'), sub.lastIndexOf('，'), sub.lastIndexOf('、'), sub.lastIndexOf(' '));
  if (cut >= Math.floor(maxLen * 0.58)) {
    return sub.slice(0, cut).replace(/[。；，、,.]+$/g, '');
  }
  return sub;
}

function formatNameForCard(name) {
  let n = cleanText(name)
    .replace(/^[第\s]*[\d一二两三四五六七八九十]+[所个款项条家种步类名位位\.、:：\)\]]\s*/u, '')
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]\s*/u, '')
    .replace(/^[【\[(]?\d+[】\])\.、]?\s*/u, '')
    .replace(/^[-•*]\s+/u, '')
    .replace(/[，。；：,:;]+$/g, '')
    .trim();

  if (n.length > 15) {
    n = n.slice(0, 15);
  }
  if (n.includes('\n')) return n;

  // 纯英文单词/品牌名（如 NotebookLM / DeepSeek / Perplexity）不从单词中间强行折断
  if (/^[A-Za-z0-9.+&_-]+$/.test(n)) return n;
  if (/^[A-Za-z0-9\s.+&_-]+$/.test(n)) {
    // 含空格的英文词组仅在长度超过 16 时按空格换行
    if (n.length > 16 && n.includes(' ')) {
      const sp = n.indexOf(' ', Math.floor(n.length / 3));
      if (sp > 0) return `${n.slice(0, sp)}\n${n.slice(sp + 1)}`;
    }
    return n;
  }

  // 中文 8~15 字在自然边界处换行，避免长标题撞右侧胶囊
  if (n.length >= 8) {
    const parenIdx = n.indexOf('（');
    if (parenIdx >= 4) {
      return `${n.slice(0, parenIdx)}\n${n.slice(parenIdx)}`;
    }
    const enParenIdx = n.indexOf('(');
    if (enParenIdx >= 4) {
      return `${n.slice(0, enParenIdx).trim()}\n${n.slice(enParenIdx)}`;
    }
    const midKeywords = ['大学', '学院', '中心', '国际', '电子', '悉尼', '中英', '莫斯科', '工科', 'AI', '工具', '神器', '清单', '指南'];
    for (const kw of midKeywords) {
      const idx = n.indexOf(kw);
      if (idx >= 2 && idx + kw.length < n.length - 1) {
        const splitPos = idx + kw.length;
        if (splitPos >= 4 && splitPos <= 8) {
          return `${n.slice(0, splitPos)}\n${n.slice(splitPos)}`;
        }
      }
    }
    const spaceIdx = n.indexOf(' ');
    if (spaceIdx >= 3 && spaceIdx <= 8 && n.length - spaceIdx >= 3) {
      return `${n.slice(0, spaceIdx)}\n${n.slice(spaceIdx + 1)}`;
    }
    const mid = Math.ceil(n.length / 2);
    return `${n.slice(0, mid)}\n${n.slice(mid)}`;
  }
  return n;
}

function extractCtaKeyword(script, explicitKw) {
  const manual = cleanText(explicitKw).replace(/[「」『』“”"【】]/g, '');
  if (manual) return manual;
  const m = String(script || '').match(/评论区(?:打|打出|扣|回复|留言|发|输|输入)[「『“"【\s]*([^\s，。！？,.\n「」『』“”"【】]{2,8})/);
  if (m && m[1]) return m[1];
  return '资料';
}

function extractAutoTitle(script) {
  const lines = String(script || '')
    .split(/\n+/)
    .map(l => cleanText(l).replace(/^#+\s*/, ''))
    .filter(Boolean);
  if (!lines.length) return '干货清单 全景速查';

  const first = lines[0];
  // 匹配 “XX所/个/款/种 + 关键词”
  const numTopic = first.match(/(\d+\s*[所个款项条家种大类步])\s*([^，。！？,.；;\n]{2,14})/);
  if (numTopic) {
    return smartTruncate(`${numTopic[1].replace(/\s+/g, '')}${numTopic[2]}`, 16);
  }
  // 否则取首句核心片段
  const firstClause = first.split(/[，。！？!?；;]/)[0];
  return smartTruncate(firstClause, 16) || '精选干货 全景速查';
}

function isHeadingLine(line) {
  const s = cleanText(line);
  if (!s) return false;
  if (/^#{1,4}\s+/.test(s)) return true;
  if (/^第[一二三四五六七八九十\d]+[梯队类部分章节篇]/.test(s) && s.length <= 48 && !/^第[一二三四五六七八九十\d]+[所个款项条家种名位]/.test(s)) return true;
  if (/^[一二三四五六七八九十]+、/.test(s) && s.length <= 36) return true;
  if (/^【[^】]{2,20}】$/.test(s)) return true;
  return false;
}

function matchItemStart(line) {
  const s = cleanText(line);
  if (!s) return null;

  // 例如 "第 1 所，上海纽约大学。..." / "第一所，..." / "第 3 个：Cursor..."
  let m = s.match(/^第\s*([\d一二两三四五六七八九十]+)\s*[所个款项条家种名位步]\s*[，,：:、.\s]\s*(.+)$/u);
  if (m) return { idx: parseChineseNum(m[1]), rest: m[2] };

  // 例如 "1. Notion AI：..." / "01、..." / "1) ..." / "【1】..."
  m = s.match(/^(?:【\s*(\d+)\s*】|(\d{1,2})\s*[\.、\)）:：\-])\s*(.+)$/u);
  if (m) return { idx: Number(m[1] || m[2]), rest: m[3] };

  // 圆圈数字
  const circled = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  const cIdx = circled.indexOf(s[0]);
  if (cIdx >= 0) return { idx: cIdx + 1, rest: s.slice(1).trim() };

  // Markdown 列表
  m = s.match(/^[-•*]\s+(.+)$/);
  if (m) return { idx: null, rest: m[1] };

  return null;
}

function isIntroOrOutro(text) {
  const s = cleanText(text);
  if (!s) return true;
  if (/(评论区.*(?:打|打出|扣|回复|留言)|以上就是|感谢观看|记得点赞|关注不迷路|下期再见)/.test(s) && s.length < 110) {
    return true;
  }
  if (/^(大家好|哈喽|今天给|今天带|刷到就是|这条视频|一口气讲透|用一条|准备好了吗|重点提醒|这里重点提醒)/.test(s) && s.length < 120) {
    return true;
  }
  return false;
}

function extractBadges(fullText, groupLabel) {
  const badges = [];
  const pushUnique = (txt) => {
    const t = cleanText(txt);
    if (!t || t.length > 8) return;
    if (!badges.some(b => b.text === t)) badges.push({ text: t, style: badges.length === 0 ? 'primary' : 'secondary' });
  };

  // 学费 / 价格
  let m = fullText.match(/(?:四年|4年|三年|3年)总?(?:学费|花费)\s*([\d.\-–~]+\s*万(?:以内|内)?)/);
  if (m) pushUnique(`总${m[1].replace(/\s+/g, '')}`);
  if (badges.length < 2) {
    m = fullText.match(/一年学费(?:只要|约|仅)?\s*([\d.\-–~]+\s*万)/);
    if (m) pushUnique(`年${m[1].replace(/\s+/g, '')}`);
  }
  if (badges.length < 2) {
    m = fullText.match(/([\d.]+\s*元(?:\/月|\/年|起)?|免费(?:可用|开源|版)?|开源免费|完全开源|限时免费)/);
    if (m) pushUnique(m[1].replace(/\s+/g, ''));
  }

  // QS / 院校层次 / 分数线 / 硬指标
  if (badges.length < 2) {
    m = fullText.match(/(20\d{2})?QS\s*(?:排名\s*)?(\d{1,3}|前十|前五十|前50|前百|前100)/i);
    if (m) pushUnique(`QS${m[2]}`);
  }
  if (badges.length < 2) {
    m = fullText.match(/(?:上海|沪)[^。；]{0,8}?(?:裸分)?(?:大约|约)?\s*(5\d{2}|6\d{2}|4\d{2})\s*分/);
    if (m) pushUnique(`沪${m[1]}分`);
  }
  if (badges.length < 2) {
    m = fullText.match(/(英语单科[≥>=]+\d+|C9|985|211|双证|双学位|特控线|本科线|4\+0|3\+0|3\+1|2\+2|1\+3|效率翻倍|省时\d+%|Top\s*\d+|TOP\s*\d+)/i);
    if (m) pushUnique(m[1].replace(/单科/g, '').replace(/\s+/g, ''));
  }

  if (badges.length === 0) {
    if (groupLabel) pushUnique(smartTruncate(groupLabel.replace(/[（(].*?[）)]/g, '').replace(/^第.+?[·•、\s]+/, ''), 6));
    pushUnique('重点推荐');
  } else if (badges.length === 1) {
    if (groupLabel) {
      const gShort = smartTruncate(groupLabel.replace(/[（(].*?[）)]/g, '').replace(/^第[一二三四五六七八九十\d]+[梯队类部篇][\s·•、:：]*/, ''), 6);
      if (gShort && gShort.length >= 2) pushUnique(gShort);
    }
    if (badges.length === 1 && /高性价比|性价比/.test(fullText)) pushUnique('高性价比');
    else if (badges.length === 1 && /推荐|首选|头部|标杆|王牌/.test(fullText)) pushUnique('精选推荐');
  }

  return badges.slice(0, 2);
}

function buildCardFromItem(rawItem, orderIdx, displayNum) {
  const full = cleanText(rawItem.text);
  // 拆出名称与正文
  let rawName = rawItem.title || '';
  let desc = full;

  if (!rawName) {
    // 优先用第一个中文句号/冒号/逗号拆分
    const splitMatch = full.match(/^([^，,。；：:\n]{2,22})[，,。；：:]\s*([\s\S]*)$/);
    if (splitMatch) {
      rawName = splitMatch[1];
      desc = splitMatch[2] || full;
    } else {
      rawName = smartTruncate(full, 12);
      desc = full;
    }
  }

  const name = formatNameForCard(rawName);
  const badges = extractBadges(`${rawName} ${desc}`, rawItem.group);

  // 将描述拆成细粒度短句（避免 teal/amber/body 重复）
  const rawClauses = desc
    .replace(/\r/g, '')
    .split(/[。！？；\n]+/)
    .map(c => cleanText(c))
    .filter(c => c.length >= 2);

  const subClauses = [];
  for (const rc of rawClauses) {
    const parts = rc.split(/[，,]/).map(p => cleanText(p)).filter(p => p.length >= 2);
    subClauses.push(...parts);
  }

  const fitRe = /(适合|建议|面向|人群|推荐给|闭眼冲|党$)/;
  const fitClause = rawClauses.find(c => fitRe.test(c)) || subClauses.find(c => fitRe.test(c)) || '';
  const nonFitSubs = subClauses.filter(c => !fitRe.test(c));

  // 核心亮点（teal）：优先取非“适合...”的前 1~2 个短语组合
  let tealClause = nonFitSubs[0] || subClauses[0] || rawName;
  if (tealClause.length < 10 && nonFitSubs[1] && !/(免费版|适合)/.test(nonFitSubs[1])) {
    tealClause = `${tealClause}，${nonFitSubs[1]}`;
  }
  tealClause = smartTruncate(tealClause, 22);

  // 橙金 ★ 卖点：优先从剩余短语中挑选高冲击力词句（避开与 teal 完全相同）
  const highlightRe = /(唯一|最大|最高|最低|首所|最早|降分|保研|免雅思|奖学金|红利|捡漏|认证|免费|开源|翻倍|神器|王牌|爆涨|暴涨|高达|\d+%|≥\d+|前十|前百|TOP\d+|双学位|双证|直录|互转|首选|低至|顶尖|丰富|高颜值|自动生成)/i;
  const amberCandidates = nonFitSubs.filter(p => p !== nonFitSubs[0] && !tealClause.includes(p));
  let amberClause = amberCandidates.find(p => highlightRe.test(p))
    || subClauses.find(p => !fitRe.test(p) && p !== nonFitSubs[0] && highlightRe.test(p))
    || amberCandidates[0]
    || nonFitSubs[1]
    || '';
  if (!amberClause) amberClause = '高价值核心推荐';
  amberClause = smartTruncate(amberClause, 14);

  // 精炼摘要（body）：优先放“适合...”句，否则放剩余未用信息
  let body = '';
  if (fitClause) {
    const fParts = fitClause.split(/[，,]/).map(p => cleanText(p)).filter(Boolean);
    const onlyFit = fParts.filter(p => fitRe.test(p) || (!tealClause.includes(p) && !amberClause.includes(p)));
    body = smartTruncate(onlyFit.join('，') || fitClause, 32);
  } else {
    const rest = nonFitSubs.filter(p => !tealClause.includes(p) && !amberClause.includes(p));
    body = smartTruncate(rest.join('，') || rawClauses[rawClauses.length - 1] || desc, 32);
  }
  if (!body.endsWith('。') && body.length > 0) body += '。';

  return {
    num: String(displayNum).padStart(2, '0'),
    name,
    badges,
    teal: tealClause,
    amber: amberClause.startsWith('★') ? amberClause : `★ ${amberClause}`,
    body,
    order: orderIdx,
  };
}

function parseScriptIntoItems(script) {
  const lines = String(script || '')
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const items = [];
  let currentGroup = '';
  let currentItem = null;

  const flush = () => {
    if (currentItem) {
      const joined = currentItem.parts.join(' ').trim();
      if (joined.length >= 2 || currentItem.title) {
        items.push({
          idx: currentItem.idx,
          title: currentItem.title,
          text: joined,
          group: currentItem.group,
        });
      }
      currentItem = null;
    }
  };

  for (const line of lines) {
    if (isHeadingLine(line)) {
      flush();
      currentGroup = cleanText(line).replace(/^#+\s*/, '').replace(/[：:]+$/, '');
      continue;
    }

    const m = matchItemStart(line);
    if (m) {
      flush();
      currentItem = {
        idx: m.idx,
        title: '',
        parts: [m.rest],
        group: currentGroup,
      };
      continue;
    }

    // 段落中如果本身包含“第X所/个”但前面没换行，尝试忽略开场白
    if (!currentItem) {
      if (isIntroOrOutro(line)) continue;
      // 检查行内是不是纯引导/过渡句
      if (/^(如果|接下来|前面这|下面这|好，咱们)/.test(line) && line.length < 70) continue;
      // 普通无编号段落暂作一条候选
      currentItem = {
        idx: null,
        title: '',
        parts: [line],
        group: currentGroup,
      };
    } else {
      // 若是纯结尾引流段则结束当前项
      if (isIntroOrOutro(line) && /(评论区|以上就是|感谢观看)/.test(line)) {
        flush();
        continue;
      }
      currentItem.parts.push(line);
    }
  }
  flush();

  // 如果检测到明显是有编号的列表，过滤掉混入的无编号过渡段
  const numbered = items.filter(it => it.idx != null);
  if (numbered.length >= 3) {
    return numbered;
  }
  return items;
}

function buildPages(rawItems, ctaKeyword, title, targetDuration) {
  const n = rawItems.length;
  const pageSpecs = [];

  if (n <= 5) {
    pageSpecs.push({ items: rawItems, layout: 'grid-2x3', hasCta: true });
  } else if (n === 6) {
    pageSpecs.push({ items: rawItems, layout: 'grid-2x3', hasCta: false });
  } else if (n === 7) {
    pageSpecs.push({ items: rawItems, layout: 'grid-2x4', hasCta: true });
  } else if (n === 8) {
    pageSpecs.push({ items: rawItems.slice(0, 4), layout: 'grid-2x3', hasCta: false });
    // 8 条直接用 1 页 grid-2x4 最饱满清晰！
    pageSpecs.length = 0;
    pageSpecs.push({ items: rawItems, layout: 'grid-2x4', hasCta: false });
  } else {
    // 动态混排 grid-2x3 (6格) 和 grid-2x4 (8格)，尾页留 1 格给 ctaCard
    let cursor = 0;
    while (cursor < n) {
      const remain = n - cursor;
      if (remain <= 5) {
        pageSpecs.push({ items: rawItems.slice(cursor), layout: 'grid-2x3', hasCta: true });
        break;
      }
      if (remain === 7) {
        pageSpecs.push({ items: rawItems.slice(cursor), layout: 'grid-2x4', hasCta: true });
        break;
      }
      if (remain === 6) {
        pageSpecs.push({ items: rawItems.slice(cursor, cursor + 3), layout: 'grid-2x3', hasCta: false });
        pageSpecs.pop();
        pageSpecs.push({ items: rawItems.slice(cursor), layout: 'grid-2x3', hasCta: false });
        break;
      }
      // 当剩余 >= 12 或总数 > 18 时优先使用 8 卡页控制总页数简洁
      const chunkSize = (remain >= 14 || n > 18) ? 8 : 6;
      pageSpecs.push({
        items: rawItems.slice(cursor, cursor + chunkSize),
        layout: chunkSize === 8 ? 'grid-2x4' : 'grid-2x3',
        hasCta: false,
      });
      cursor += chunkSize;
    }
  }

  // 若总数是 6 的倍数或 8 的倍数且需要结尾 CTA，给最后一页配上紧凑说明或仅保持满格对称
  const totalPages = pageSpecs.length;
  const safeTarget = Math.max(8, Math.min(120, Number(targetDuration) || 18));
  const weights = pageSpecs.map(ps => ps.items.length + (ps.hasCta ? 0.5 : 0));
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;

  // 精确按权重分配每页时长，保证总和等于 safeTarget（精确到 0.1s）
  let used = 0;
  const durations = pageSpecs.map((ps, idx) => {
    if (idx === totalPages - 1) {
      return Number(Math.max(2.0, safeTarget - used).toFixed(1));
    }
    const raw = (safeTarget * weights[idx]) / weightSum;
    const d = Number(Math.max(2.0, raw).toFixed(1));
    used += d;
    return d;
  });

  const isFast = safeTarget <= 22;
  let globalNum = 1;

  const pages = pageSpecs.map((spec, pIdx) => {
    const cards = spec.items.map((it, localIdx) => buildCardFromItem(it, localIdx, globalNum++));
    const groups = [...new Set(spec.items.map(it => it.group).filter(Boolean))];
    const eyebrow = groups.length > 0
      ? smartTruncate(`${groups[0]}（本页 ${cards.length} 项）`, 28)
      : `核心精选速查（第 ${pIdx + 1} 组 · ${cards.length} 项）`;

    const pageObj = {
      id: `page${String(pIdx + 1).padStart(2, '0')}`,
      pageLabel: `${String(pIdx + 1).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`,
      eyebrow,
      duration: durations[pIdx],
      layout: spec.layout,
      stagger: isFast ? (spec.layout === 'grid-2x4' ? 0.10 : 0.14) : (spec.layout === 'grid-2x4' ? 0.28 : 0.38),
      cardEnterDuration: isFast ? 0.22 : 0.42,
      exitDuration: pIdx === totalPages - 1 ? 0 : (isFast ? 0.20 : 0.38),
      cards,
    };

    if (spec.hasCta) {
      const slotCount = spec.layout === 'grid-2x4' ? 8 : 6;
      pageObj.ctaCard = {
        order: Math.min(slotCount - 1, cards.length),
        badge: `★ 完整清单领取`,
        title: `评论区打出\n「${ctaKeyword}」`,
        desc: `免费领取《${smartTruncate(title, 12)}》完整版对照清单与资料！`,
        sub: `点赞收藏防走丢 · 持续更新高价值干货`,
      };
    }

    // 如果 grid-2x3 有空位（例如只有 4 张卡且没有 cta），补一张简洁提示卡填满视觉平衡
    if (!spec.hasCta && spec.layout === 'grid-2x3' && cards.length === 5) {
      pageObj.tipCard = {
        order: 5,
        tag: '本页速览',
        title: smartTruncate(title, 12),
        points: [
          { label: '核心看点', value: `精选 ${cards.length} 项高价值条目` },
          { label: '快速筛选', value: '重点关注胶囊标签与 ★ 亮点' },
          { label: '领取资料', value: `评论区打出「${ctaKeyword}」` },
        ],
      };
    }

    return pageObj;
  });

  return pages;
}

function parseRankingRows(script) {
  const lines = String(script || '')
    .replace(/\r/g, '')
    .split('\n')
    .map(l => cleanText(l))
    .filter(Boolean);

  const rows = [];
  for (const line of lines) {
    // 跳过表头行/纯公式说明行
    if (/^(院校|学校|排名|序号)\s*[\/|\s,，]\s*(专业|投档)/.test(line)) continue;
    if (/^(降分\s*=|口径[:：]|说明[:：]|注[:：]|评论区)/.test(line)) continue;

    // 剥离前置序号（支持 01 / 1. / 第1所，）
    let rest = line;
    let explicitNum = null;
    const cnMatch = rest.match(/^\s*第\s*([\d一二两三四五六七八九十]+)\s*[所个款项条家种名位步]\s*[，,：:、.\s]\s*(.+)$/u);
    if (cnMatch) {
      explicitNum = parseChineseNum(cnMatch[1]);
      rest = cnMatch[2].trim();
    } else {
      const nm = rest.match(/^\s*(\d{1,3})\s*[\.、\)）\t\s]\s*(.+)$/);
      if (nm && !/^\d{3}\s*$/.test(nm[1])) {
        explicitNum = nm[1];
        rest = nm[2].trim();
      }
    }

    // 支持制表符 / | / 逗号 / 多空格切分
    let parts = rest.split(/[\t|｜]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length < 3) parts = rest.split(/[，,]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length < 3) parts = rest.split(/\s+/).map(s => s.trim()).filter(Boolean);

    // 优先检测“口播自然句”（含句号/学费/适合等长句且第 2 段并非纯数字分数）
    const hasOralSyntax = (/[。；]/.test(rest) && parts.length >= 2)
      || (parts.length >= 3 && !/^\d{2,3}(?:\.\d+)?$/.test(parts[2] || '') && /(学费|万|适合|offer|校测|保研|奖学金|新工科)/i.test(rest));

    if (parts.length >= 3 && !hasOralSyntax) {
      let school = parts[0];
      let major = parts[1];
      if (parts[0].includes('·')) {
        const sp = parts[0].split('·').map(x => x.trim());
        school = sp[0];
        major = sp.slice(1).join('·');
        parts = [school, major, ...parts.slice(1)];
      }
      const score = parts[2] || '';
      const extra = parts[3] || '-';
      const drop = parts[4] ? String(parts[4]).replace(/[-分\s]/g, '') : '';
      rows.push({
        num: String(explicitNum || rows.length + 1).padStart(2, '0'),
        school: smartTruncate(school, 14),
        major: smartTruncate(major, 14),
        score: smartTruncate(score, 12),
        extra: smartTruncate(extra, 12) || '-',
        drop: smartTruncate(drop, 8),
      });
    } else {
      // 自然语言兜底提取：同时兼容“有分数”与“口播盘点句”
      const scMatch = rest.match(/\b(4\d{2}|5\d{2}|6\d{2}|7\d{2})\s*分?\b/);
      const explicitFeeMatch = rest.match(/((?:四年|4年|三年|3年|一年)?总?学费(?:只要|约|仅)?\s*\d+(?:\.\d+)?(?:[-–~]\d+(?:\.\d+)?)?\s*万)/);
      const feeMatch = explicitFeeMatch || rest.match(/(\d+(?:\.\d+)?(?:[-–~]\d+(?:\.\d+)?)?\s*万)/);
      const dropMatch = rest.match(/(?:降分|低|降)\s*(\d{1,3})\s*分?/);

      const segs = rest.split(/[。！？；，,]+/).map(s => cleanText(s)).filter(Boolean);
      if (scMatch && segs.length <= 2) {
        const before = rest.slice(0, scMatch.index).trim();
        const bSegs = before.split(/[·•\s，,：:]+/).filter(Boolean);
        rows.push({
          num: String(explicitNum || rows.length + 1).padStart(2, '0'),
          school: smartTruncate(bSegs[0] || before, 14),
          major: smartTruncate(bSegs.slice(1).join(' '), 14),
          score: scMatch[1],
          extra: feeMatch ? feeMatch[1].replace(/\s+/g, '') : '-',
          drop: dropMatch ? dropMatch[1] : '',
        });
      } else if (segs.length >= 2) {
        // 口播盘点句：校名 + 简短亮点 + 核心特色（列2）+ 学费/分数（列3）
        const schoolName = smartTruncate(segs[0], 14);
        const highlight = segs.find((s, idx) => idx > 0 && !/(学费|适合|建议|面向)/.test(s) && s.length <= 16) || segs[1] || '';
        const feeText = feeMatch ? feeMatch[1].replace(/\s+/g, '') : (scMatch ? `${scMatch[1]}分` : '-');
        rows.push({
          num: String(explicitNum || rows.length + 1).padStart(2, '0'),
          school: schoolName,
          major: smartTruncate(segs[1] && segs[1] !== highlight ? segs[1] : '', 10),
          score: smartTruncate(highlight, 10),
          extra: smartTruncate(feeText, 10) || '-',
          drop: dropMatch ? dropMatch[1] : '',
        });
      }
    }
  }
  return rows;
}

function generateRankingProject(input = {}) {
  const script = String(input.script || '').trim();
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const targetDuration = Math.max(8, Math.min(120, Number(input.targetDuration) || 18));
  const rawTitle = cleanText(input.title) || extractAutoTitle(script) || '中外合作降分榜';

  // 自动将结尾 “降分榜 / 排行榜 / 榜单 / Top榜” 拆为朱红强调词
  let title = rawTitle;
  let titleAccent = '';
  const am = rawTitle.match(/^(.+?)\s*(降分榜|排行榜|实力榜|分数榜|避坑榜|榜单|红黑榜|TOP\s*榜)$/i);
  if (am) {
    title = am[1].trim();
    titleAccent = am[2].trim();
  }

  let themeId = 'ice-blue-red';
  if (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) {
    themeId = input.themeMode;
  }
  const themeRule = THEME_BY_ID[themeId];

  const allRows = parseRankingRows(script);
  if (allRows.length === 0) {
    throw new Error('未能识别排行榜行数据，请按「校名 专业 分数 学费 降分」每行一条输入');
  }

  // 检测列2是否主要为非纯数字中文短语，如果是则自动优化列宽与初始字号防溢出
  const textScoreCount = allRows.filter(r => /[^\d.,+\-%\s]/.test(String(r.score || ''))).length;
  const isTextScore = textScoreCount > allRows.length * 0.4;
  const hasAnyDrop = allRows.some(r => String(r.drop || '').trim() !== '');
  const defaultCols = isTextScore
    ? ['院校 / 名称', '核心特色', '学费 / 分数', hasAnyDrop ? '降分' : '亮点']
    : ['院校 / 专业', '投档分', '学费', '降分'];

  const buildDefaultTableStyle = () => {
    if (isTextScore) {
      return {
        rowHeight: 0,
        rowGap: aspect === '9:16' ? 9 : 8,
        colWidths: [0, 200, 162, hasAnyDrop ? 100 : 88],
        headers: [
          { align: 'left' },
          { align: 'center' },
          { align: 'center' },
          { align: 'center', hidden: !hasAnyDrop },
        ],
        cols: [
          { align: 'left', fontSize: aspect === '9:16' ? 23 : 22, lineHeight: 1.2 },
          { align: 'center', fontSize: aspect === '9:16' ? 20 : 19, lineHeight: 1.22, fontWeight: 700 },
          { align: 'center', fontSize: aspect === '9:16' ? 19 : 18, lineHeight: 1.2 },
          { align: 'center', hidden: !hasAnyDrop },
        ],
      };
    }
    return {
      rowHeight: 0,
      rowGap: aspect === '9:16' ? 9 : 8,
      colWidths: aspect === '9:16' ? [0, 126, 106, 104] : [0, 122, 104, 100],
      headers: [{ align: 'left' }, { align: 'center' }, { align: 'center' }, { align: 'center' }],
      cols: [{ align: 'left' }, { align: 'center' }, { align: 'center' }, { align: 'center' }],
    };
  };

  const slotCount = aspect === '9:16' ? 16 : 12;
  const pageChunks = [];
  for (let i = 0; i < allRows.length; i += slotCount) {
    pageChunks.push(allRows.slice(i, i + slotCount));
  }
  const totalPages = pageChunks.length;
  const isFast = targetDuration <= 22;
  let used = 0;
  const pages = pageChunks.map((chunk, pIdx) => {
    const dur = pIdx === totalPages - 1
      ? Number(Math.max(2.0, targetDuration - used).toFixed(1))
      : Number(Math.max(2.0, targetDuration / totalPages).toFixed(1));
    if (pIdx < totalPages - 1) used += dur;
    return {
      id: `page${String(pIdx + 1).padStart(2, '0')}`,
      pageLabel: `${pIdx + 1}/${totalPages}`,
      eyebrow: cleanText(input.eyebrowBadge) || '数据排行速查',
      duration: dur,
      layout: 'ranking-table',
      slots: slotCount,
      stagger: isFast ? 0.11 : 0.18,
      cardEnterDuration: isFast ? 0.24 : 0.30,
      exitDuration: pIdx === totalPages - 1 ? 0 : (isFast ? 0.20 : 0.30),
      columns: [...defaultCols],
      tableStyle: buildDefaultTableStyle(),
      rows: chunk.map((r, ri) => ({ ...r, order: ri })),
    };
  });

  const safeFile = `${rawTitle.replace(/[\\/:*?"<>|\s]+/g, '_')}_${aspect.replace(':', 'x')}_${Math.round(targetDuration)}s.mp4`;
  return {
    engine: 'local-ranking',
    themePreset: themeId,
    themeName: themeRule.label,
    cardCount: allRows.length,
    pageCount: totalPages,
    totalDuration: Number(pages.reduce((a, p) => a + p.duration, 0).toFixed(1)),
    data: {
      meta: {
        aspect,
        width: 1080,
        height: aspect === '9:16' ? 1920 : 1440,
        fps: 30,
        theme: themeId,
        headerStyle: 'ranking',
        eyebrowBadge: cleanText(input.eyebrowBadge) || '2026 数据榜单',
        title,
        titleAccent,
        subtitle: `共汇总 ${allRows.length} 条 · 按录入顺序展示 · ${totalPages} 页速查`,
        formula: '降分 = 普通批同专业最低分 - 本项目投档分（留空表示无对照）',
        legend: `共 ${allRows.length} 条数据`,
        legendTeal: themeRule.tealLegend,
        legendAmber: themeRule.amberLegend,
        footer: '口径：依据录入脚本自动整理生成排行表，具体投档分与学费以最新官方公布为准。',
        outputFile: safeFile,
      },
      pages,
    },
  };
}

function extractGenericItems(script) {
  const rankRows = parseRankingRows(script);
  if (rankRows.length >= 2 && rankRows.some(r => r.score && /\d/.test(r.score))) {
    return rankRows.map((r, i) => ({
      num: r.num || String(i + 1).padStart(2, '0'),
      title: r.school || `条目 ${i + 1}`,
      sub: r.major || '',
      metric: r.score || '',
      value: r.score || r.extra || '',
      tag: r.drop ? `降${r.drop}` : (r.extra && r.extra !== '-' ? r.extra : ''),
      badge: r.drop ? `降${r.drop}` : (r.extra && r.extra !== '-' ? r.extra : ''),
      desc: [r.major, r.extra && r.extra !== '-' ? `参考：${r.extra}` : '', r.drop ? `降分/优势：${r.drop}` : ''].filter(Boolean).join(' · ') || '重点推荐项目',
      group: '',
    }));
  }
  const raw = parseScriptIntoItems(script);
  return raw.map((it, i) => {
    const card = buildCardFromItem(it, i, i + 1);
    const numMatch = `${it.text}`.match(/(\d+(?:\.\d+)?\s*(?:万|分|%|元|倍|年|名))/);
    const b0 = card.badges?.[0]?.text || '';
    const metricVal = numMatch ? numMatch[1].replace(/\s+/g, '') : b0;
    return {
      num: card.num,
      title: String(card.name || '').replace(/\n/g, ' '),
      sub: card.badges?.[1]?.text || '',
      metric: metricVal,
      value: metricVal,
      tag: b0 || '推荐',
      badge: b0 || '重点',
      desc: `${card.teal || ''}${card.body ? `。${card.body}` : ''}`.replace(/^。/, ''),
      group: it.group || '',
    };
  });
}

function makeTimedPages(chunks, targetDuration, layout, mapFn, extraMeta = {}) {
  const totalPages = Math.max(1, chunks.length);
  const safeTarget = Math.max(8, Math.min(120, Number(targetDuration) || 18));
  const isFast = safeTarget <= 22;
  let used = 0;
  return chunks.map((chunk, pIdx) => {
    const dur = pIdx === totalPages - 1
      ? Number(Math.max(2.0, safeTarget - used).toFixed(1))
      : Number(Math.max(2.0, safeTarget / totalPages).toFixed(1));
    if (pIdx < totalPages - 1) used += dur;
    return {
      id: `page${String(pIdx + 1).padStart(2, '0')}`,
      pageLabel: `${pIdx + 1}/${totalPages}`,
      eyebrow: extraMeta.eyebrow || `核心速查（第 ${pIdx + 1} 页）`,
      duration: dur,
      layout,
      stagger: isFast ? 0.11 : 0.18,
      cardEnterDuration: isFast ? 0.24 : 0.34,
      exitDuration: pIdx === totalPages - 1 ? 0 : (isFast ? 0.20 : 0.30),
      ...mapFn(chunk, pIdx, totalPages),
    };
  });
}

function buildGenericResult(input, layout, themeRule, title, itemsCount, pages, extraMeta = {}) {
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const targetDuration = Math.max(8, Math.min(120, Number(input.targetDuration) || 18));
  const safeFile = `${title.replace(/[\\/:*?"<>|\s]+/g, '_')}_${aspect.replace(':', 'x')}_${Math.round(targetDuration)}s.mp4`;
  return {
    engine: `local-${layout}`,
    themePreset: themeRule.id,
    themeName: themeRule.label,
    cardCount: itemsCount,
    pageCount: pages.length,
    totalDuration: Number(pages.reduce((a, p) => a + p.duration, 0).toFixed(1)),
    data: {
      meta: {
        aspect,
        width: 1080,
        height: aspect === '9:16' ? 1920 : 1440,
        fps: 30,
        theme: themeRule.id,
        title,
        legend: `共汇总 ${itemsCount} 项精选内容`,
        legendTeal: themeRule.tealLegend,
        legendAmber: themeRule.amberLegend,
        footer: '口径：依据录入脚本自动整理排版，具体数据以最新官方发布为准。',
        outputFile: safeFile,
        ...extraMeta,
      },
      pages,
    },
  };
}

function generateBarChartProject(input = {}) {
  const script = String(input.script || '').trim();
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const title = cleanText(input.title) || extractAutoTitle(script) || '核心数据对比榜';
  const themeRule = (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) ? THEME_BY_ID[input.themeMode] : detectTheme(`${title}\n${script}`);
  const items = extractGenericItems(script);
  if (!items.length) throw new Error('未能从文案中识别出有效条目');

  // 解析数值计算百分比条宽度
  const nums = items.map(it => { const m = String(it.value || '').match(/[\d.]+/); return m ? Number(m[0]) : NaN; });
  const validNums = nums.filter(n => Number.isFinite(n) && n > 0);
  const maxN = validNums.length ? Math.max(...validNums) : 100;
  const minN = validNums.length ? Math.min(...validNums) : 0;
  const span = Math.max(1, maxN - minN * 0.7);
  const enriched = items.map((it, idx) => ({
    ...it,
    pct: Number.isFinite(nums[idx]) && validNums.length > 0
      ? Math.round(28 + 72 * Math.max(0, (nums[idx] - minN * 0.7) / span))
      : Math.max(38, 96 - (idx % 8) * 8),
    value: it.value || it.metric || `#${idx + 1}`,
  }));

  const perPage = aspect === '9:16' ? 12 : 8;
  const chunks = [];
  for (let i = 0; i < enriched.length; i += perPage) chunks.push(enriched.slice(i, i + perPage));
  const pages = makeTimedPages(chunks, input.targetDuration, 'bar-chart', (ch) => ({
    items: ch.map((it, i) => ({ ...it, order: i })),
  }), { eyebrow: cleanText(input.eyebrowBadge) || '数据对比榜' });
  return buildGenericResult(input, 'bar-chart', themeRule, title, enriched.length, pages);
}

function generateSplitCompareProject(input = {}) {
  const script = String(input.script || '').trim();
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const title = cleanText(input.title) || extractAutoTitle(script) || '双栏核心对比';
  const themeRule = (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) ? THEME_BY_ID[input.themeMode] : detectTheme(`${title}\n${script}`);
  const items = extractGenericItems(script);
  if (!items.length) throw new Error('未能从文案中识别出有效条目');

  const negRe = /(避坑|踩雷|不推荐|慎选|缺点|黑榜|风险|退学|偏高|门槛高|冷门)/;
  let leftAll = items.filter(it => !negRe.test(`${it.title} ${it.desc}`));
  let rightAll = items.filter(it => negRe.test(`${it.title} ${it.desc}`));
  let leftTitle = '优选推荐', leftTag = '亮点', rightTitle = '重点留意', rightTag = '对比';
  if (rightAll.length === 0 || leftAll.length === 0) {
    const mid = Math.ceil(items.length / 2);
    leftAll = items.slice(0, mid);
    rightAll = items.slice(mid);
    leftTitle = 'A 组 · 核心梯队'; leftTag = `${leftAll.length} 项`;
    rightTitle = 'B 组 · 进阶备选'; rightTag = `${rightAll.length} 项`;
  }
  const perCol = aspect === '9:16' ? 7 : 5;
  const pageCount = Math.max(1, Math.ceil(Math.max(leftAll.length, rightAll.length) / perCol));
  const chunks = [];
  for (let i = 0; i < pageCount; i++) {
    chunks.push({
      left: leftAll.slice(i * perCol, (i + 1) * perCol),
      right: rightAll.slice(i * perCol, (i + 1) * perCol),
    });
  }
  const pages = makeTimedPages(chunks, input.targetDuration, 'split-compare', (ch) => ({
    leftCol: { title: leftTitle, tag: leftTag, items: ch.left },
    rightCol: { title: rightTitle, tag: rightTag, items: ch.right },
  }), { eyebrow: cleanText(input.eyebrowBadge) || '左右双栏对比' });
  return buildGenericResult(input, 'split-compare', themeRule, title, items.length, pages);
}

function generateGrid3ColProject(input = {}) {
  const script = String(input.script || '').trim();
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const title = cleanText(input.title) || extractAutoTitle(script) || '三栏速查矩阵';
  const themeRule = (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) ? THEME_BY_ID[input.themeMode] : detectTheme(`${title}\n${script}`);
  const items = extractGenericItems(script);
  if (!items.length) throw new Error('未能从文案中识别出有效条目');
  const perPage = aspect === '9:16' ? 12 : 9;
  const chunks = [];
  for (let i = 0; i < items.length; i += perPage) chunks.push(items.slice(i, i + perPage));
  const pages = makeTimedPages(chunks, input.targetDuration, 'grid-3col', (ch) => ({
    items: ch.map((it, i) => ({ ...it, order: i })),
  }), { eyebrow: cleanText(input.eyebrowBadge) || '三栏矩阵速查' });
  return buildGenericResult(input, 'grid-3col', themeRule, title, items.length, pages);
}

function generateEditorialListProject(input = {}) {
  const script = String(input.script || '').trim();
  const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
  const title = cleanText(input.title) || extractAutoTitle(script) || '精选清单盘点';
  const themeRule = (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) ? THEME_BY_ID[input.themeMode] : detectTheme(`${title}\n${script}`);
  const items = extractGenericItems(script);
  if (!items.length) throw new Error('未能从文案中识别出有效条目');
  const perPage = aspect === '9:16' ? 7 : 5;
  const chunks = [];
  for (let i = 0; i < items.length; i += perPage) chunks.push(items.slice(i, i + perPage));
  const pages = makeTimedPages(chunks, input.targetDuration, 'editorial-list', (ch) => ({
    items: ch.map((it, i) => ({ ...it, order: i })),
  }), { eyebrow: cleanText(input.eyebrowBadge) || '精选深度盘点' });
  return buildGenericResult(input, 'editorial-list', themeRule, title, items.length, pages);
}

function generateCustomHtmlProject(input = {}, tpl) {
  const script = String(input.script || '').trim();
  const title = cleanText(input.title) || tpl?.sampleMeta?.title || extractAutoTitle(script) || '自由版式视频';
  const themeRule = THEME_BY_ID['mint-academic'];
  const items = extractGenericItems(script);
  if (!items.length) throw new Error('未能从文案中识别出有效条目');
  const ch = tpl?.customHtml || {};
  const perPage = Math.max(1, Math.min(18, Number(ch.slotsPerPage) || 6));
  const chunks = [];
  for (let i = 0; i < items.length; i += perPage) chunks.push(items.slice(i, i + perPage));
  const pages = makeTimedPages(chunks, input.targetDuration, 'custom-html', (chunk) => ({
    customTemplate: JSON.parse(JSON.stringify(ch)),
    items: chunk.map((it, i) => ({ ...it, order: i })),
  }), { eyebrow: cleanText(input.eyebrowBadge) || tpl?.sampleMeta?.eyebrowBadge || '自由版式' });
  return buildGenericResult(input, 'custom-html', themeRule, title, items.length, pages, {
    subtitle: tpl?.sampleMeta?.subtitle || `共汇总 ${items.length} 项精选内容`,
    titleAccent: tpl?.sampleMeta?.titleAccent || '',
    eyebrowBadge: tpl?.sampleMeta?.eyebrowBadge || '精选盘点',
  });
}

function applyCustomTemplateToResult(result, tpl, input = {}) {
  if (!tpl || !result?.data) return result;
  const effectiveMode = tpl.baseLayout || input.templateMode;
  const m = result.data.meta;
  if (tpl.theme) m.theme = JSON.parse(JSON.stringify(tpl.theme));
  if (tpl.headerStyle) m.headerStyle = tpl.headerStyle;
  if (tpl.headerStyles) m.headerStyles = JSON.parse(JSON.stringify(tpl.headerStyles));
  if (tpl.cardStyle) m.cardStyle = JSON.parse(JSON.stringify(tpl.cardStyle));
  if (tpl.sampleMeta?.eyebrowBadge && !input.eyebrowBadge) m.eyebrowBadge = tpl.sampleMeta.eyebrowBadge;
  if (tpl.sampleMeta?.formula && m.headerStyle === 'ranking') m.formula = tpl.sampleMeta.formula;
  if (tpl.sampleMeta?.footer && !input.footer) m.footer = tpl.sampleMeta.footer;
  if (effectiveMode === 'ranking-table') {
    result.data.pages.forEach(pg => {
      if (tpl.sampleMeta?.eyebrowBadge && !input.eyebrowBadge) pg.eyebrow = tpl.sampleMeta.eyebrowBadge;
      if (Array.isArray(tpl.columns) && tpl.columns.length === 4) pg.columns = [...tpl.columns];
      if (tpl.tableStyle) pg.tableStyle = JSON.parse(JSON.stringify(tpl.tableStyle));
    });
  }
  result.themeName = `复刻模板 · ${tpl.name || '自定义'}`;
  return result;
}

export function generateProjectFromScript(input = {}) {
  const script = String(input.script || '').trim();
  if (!script) {
    throw new Error('文案内容不能为空');
  }
  const tpl = input.customTemplate && typeof input.customTemplate === 'object' ? input.customTemplate : null;
  const effectiveMode = tpl?.baseLayout || input.templateMode;
  let result;

  if (effectiveMode === 'custom-html' && tpl?.customHtml) {
    result = generateCustomHtmlProject(input, tpl);
  } else if (effectiveMode === 'ranking-table') {
    result = generateRankingProject(input);
  } else if (effectiveMode === 'bar-chart') {
    result = generateBarChartProject(input);
  } else if (effectiveMode === 'split-compare') {
    result = generateSplitCompareProject(input);
  } else if (effectiveMode === 'grid-3col') {
    result = generateGrid3ColProject(input);
  } else if (effectiveMode === 'editorial-list') {
    result = generateEditorialListProject(input);
  } else {
    const aspect = input.aspect === '9:16' ? '9:16' : '3:4';
    const width = 1080;
    const height = aspect === '9:16' ? 1920 : 1440;
    const targetDuration = Math.max(8, Math.min(120, Number(input.targetDuration) || 18));
    const title = cleanText(input.title) || extractAutoTitle(script);
    const ctaKeyword = extractCtaKeyword(script, input.ctaKeyword);

    let themeRule = detectTheme(`${title}\n${script}`);
    if (input.themeMode && input.themeMode !== 'auto' && THEME_BY_ID[input.themeMode]) {
      themeRule = THEME_BY_ID[input.themeMode];
    }

    const rawItems = parseScriptIntoItems(script);
    if (rawItems.length === 0) {
      throw new Error('未能从文案中识别出有效条目，请检查换行或编号格式');
    }

    const pages = buildPages(rawItems, ctaKeyword, title, targetDuration);
    const safeFile = `${title.replace(/[\\/:*?"<>|\s]+/g, '_')}_${aspect.replace(':', 'x')}_${Math.round(targetDuration)}s.mp4`;

    const data = {
      meta: {
        aspect,
        width,
        height,
        fps: 30,
        theme: themeRule.id,
        title,
        legend: `共汇总 ${rawItems.length} 项精选内容 · 快速速查`,
        legendTeal: themeRule.tealLegend,
        legendAmber: themeRule.amberLegend,
        footer: `口径：本视频内容依据所提供脚本自动提炼整理，供信息速查与参考；具体数据、价格及规则请以最新官方发布为准。`,
        outputFile: safeFile,
      },
      pages,
    };

    const totalDuration = Number(pages.reduce((a, p) => a + p.duration, 0).toFixed(1));
    result = {
      engine: 'local',
      themePreset: themeRule.id,
      themeName: themeRule.label,
      cardCount: rawItems.length,
      pageCount: pages.length,
      totalDuration,
      data,
    };
  }

  // 套用自定义复刻模板（完整色板、头部样式、表格列宽/表头/字体/行高/对齐、卡片样式）
  if (tpl) applyCustomTemplateToResult(result, tpl, input);
  return result;
}

function normalizeAndValidateLLMData(rawJson, fallbackInput) {
  const aspect = fallbackInput.aspect === '9:16' ? '9:16' : '3:4';
  const targetDuration = Math.max(8, Math.min(120, Number(fallbackInput.targetDuration) || 18));
  const title = cleanText(rawJson?.meta?.title) || cleanText(fallbackInput.title) || extractAutoTitle(fallbackInput.script);

  let themeId = rawJson?.meta?.theme;
  if (typeof themeId === 'object' && themeId?.preset) themeId = themeId.preset;
  if (!THEME_BY_ID[themeId]) {
    themeId = (fallbackInput.themeMode && fallbackInput.themeMode !== 'auto' && THEME_BY_ID[fallbackInput.themeMode])
      ? fallbackInput.themeMode
      : detectTheme(`${title}\n${fallbackInput.script}`).id;
  }
  const themeRule = THEME_BY_ID[themeId];

  if (!Array.isArray(rawJson?.pages) || rawJson.pages.length === 0) {
    throw new Error('AI 返回结果缺少有效的 pages 数组');
  }

  const isFast = targetDuration <= 22;
  const totalPages = rawJson.pages.length;
  let globalCardCount = 0;

  const pages = rawJson.pages.map((pg, pIdx) => {
    const layout = ['grid-2x3', 'grid-2x4'].includes(pg.layout) ? pg.layout : ((pg.cards?.length || 0) > 6 ? 'grid-2x4' : 'grid-2x3');
    const cards = (Array.isArray(pg.cards) ? pg.cards : []).slice(0, layout === 'grid-2x4' ? 8 : 6).map((c, idx) => {
      globalCardCount++;
      const badges = (Array.isArray(c.badges) ? c.badges : []).slice(0, 2).map((b, bi) => ({
        text: smartTruncate(typeof b === 'string' ? b : b?.text, 8),
        style: bi === 0 ? 'primary' : 'secondary',
      })).filter(b => b.text);
      const amber = cleanText(c.amber || '核心亮点');
      return {
        num: String(c.num || globalCardCount).padStart(2, '0'),
        name: formatNameForCard(c.name || `条目${globalCardCount}`),
        badges: badges.length ? badges : [{ text: '推荐', style: 'primary' }],
        teal: smartTruncate(c.teal || '', 24),
        amber: amber.startsWith('★') ? smartTruncate(amber, 16) : `★ ${smartTruncate(amber, 14)}`,
        body: smartTruncate(c.body || '', 34),
        order: idx,
      };
    });

    const out = {
      id: `page${String(pIdx + 1).padStart(2, '0')}`,
      pageLabel: `${String(pIdx + 1).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`,
      eyebrow: smartTruncate(pg.eyebrow || `核心速查（第 ${pIdx + 1} 组）`, 28),
      duration: Math.max(2, Number(pg.duration) || Number((targetDuration / totalPages).toFixed(1))),
      layout,
      stagger: isFast ? (layout === 'grid-2x4' ? 0.10 : 0.14) : 0.35,
      cardEnterDuration: isFast ? 0.22 : 0.42,
      exitDuration: pIdx === totalPages - 1 ? 0 : (isFast ? 0.20 : 0.38),
      cards,
    };

    if (pg.ctaCard && cards.length < (layout === 'grid-2x4' ? 8 : 6)) {
      out.ctaCard = {
        order: cards.length,
        badge: smartTruncate(pg.ctaCard.badge || '★ 完整资料领取', 14),
        title: String(pg.ctaCard.title || `评论区打出\n「${extractCtaKeyword(fallbackInput.script, fallbackInput.ctaKeyword)}」`),
        desc: smartTruncate(pg.ctaCard.desc || '免费领取完整对照清单与最新资料！', 34),
        sub: smartTruncate(pg.ctaCard.sub || '点赞收藏防走丢', 22),
      };
    }
    return out;
  });

  // 归一化总时长精确等于 targetDuration
  const rawSum = pages.reduce((a, p) => a + p.duration, 0) || 1;
  let used = 0;
  pages.forEach((p, idx) => {
    if (idx === pages.length - 1) p.duration = Number(Math.max(2, targetDuration - used).toFixed(1));
    else {
      p.duration = Number(Math.max(2, (targetDuration * p.duration) / rawSum).toFixed(1));
      used += p.duration;
    }
  });

  const safeFile = `${title.replace(/[\\/:*?"<>|\s]+/g, '_')}_${aspect.replace(':', 'x')}_${Math.round(targetDuration)}s.mp4`;
  return {
    themePreset: themeId,
    themeName: themeRule.label,
    cardCount: globalCardCount,
    pageCount: pages.length,
    totalDuration: Number(pages.reduce((a, p) => a + p.duration, 0).toFixed(1)),
    data: {
      meta: {
        aspect,
        width: 1080,
        height: aspect === '9:16' ? 1920 : 1440,
        fps: 30,
        theme: fallbackInput.themeMode && fallbackInput.themeMode !== 'auto' ? fallbackInput.themeMode : themeId,
        title,
        legend: smartTruncate(rawJson?.meta?.legend || `共汇总 ${globalCardCount} 项精选内容`, 22),
        legendTeal: cleanText(rawJson?.meta?.legendTeal || themeRule.tealLegend),
        legendAmber: cleanText(rawJson?.meta?.legendAmber || themeRule.amberLegend),
        footer: smartTruncate(rawJson?.meta?.footer || '口径：依据脚本内容精炼整理，仅供参考，具体以最新官方发布为准。', 78),
        outputFile: safeFile,
      },
      pages,
    },
  };
}

export async function generateProjectWithLLM(input = {}, aiConfig = {}) {
  const apiKey = cleanText(aiConfig?.apiKey);
  if (!apiKey) {
    return generateProjectFromScript(input);
  }

  const provider = aiConfig.provider === 'gemini' ? 'gemini' : 'openai';
  const targetDuration = Math.max(8, Math.min(120, Number(input.targetDuration) || 18));
  const systemPrompt = `你是短视频数据卡片主编。请将用户的标题与文案精炼为极速速查卡片视频 JSON（严禁输出 Markdown 代码块以外的解释）。
严格规则：
1. meta.theme 只能从以下 6 个中选择最匹配文案情绪与行业的：mint-academic, navy-gold, warm-amber, crimson-editorial, slate-tech, sage-minimal。
2. meta.title 控制在 16 字以内，有吸引力。
3. pages 数组每页 layout 只能是 "grid-2x3"（最多 6 格）或 "grid-2x4"（最多 8 格），尾页留 1 格放 ctaCard。
4. 每张 card 字段长度严格控制防溢出：name≤14字（8字以上用\\n换行）、badges最多2枚每枚≤7字、teal≤22字、amber以"★ "开头且≤14字、body≤32字。
5. 各页 duration 之和必须精确等于 ${targetDuration}。
返回 JSON 结构：
{"meta":{"theme":"...","title":"...","legend":"...","legendTeal":"...","legendAmber":"...","footer":"..."},"pages":[{"eyebrow":"...","layout":"grid-2x3","duration":4,"cards":[{"num":"01","name":"...","badges":[{"text":"...","style":"primary"}],"teal":"...","amber":"★ ...","body":"..."}],"ctaCard":{"badge":"★ 领取资料","title":"评论区打出\\n「关键词」","desc":"...","sub":"..."}}]`;

  const userPrompt = `标题（留空请自行拟定）：${input.title || ''}\n画幅：${input.aspect || '3:4'}\n目标总时长：${targetDuration} 秒\n偏好主题：${input.themeMode || 'auto'}\n评论区关键词（留空请提取）：${input.ctaKeyword || ''}\n文案：\n${input.script}`;

  try {
    let textOut = '';
    if (provider === 'gemini') {
      const model = cleanText(aiConfig.model) || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: userPrompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
        }),
      });
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const json = await resp.json();
      textOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      const baseUrl = (cleanText(aiConfig.baseUrl) || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
      const model = cleanText(aiConfig.model) || 'deepseek-chat';
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.4,
        }),
      });
      if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}`);
      const json = await resp.json();
      textOut = json?.choices?.[0]?.message?.content || '';
    }

    const cleaned = textOut.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const normalized = normalizeAndValidateLLMData(parsed, input);
    const out = {
      engine: provider === 'gemini' ? 'llm-gemini' : 'llm-openai',
      ...normalized,
    };
    return input.customTemplate ? applyCustomTemplateToResult(out, input.customTemplate, input) : out;
  } catch (err) {
    const fallback = generateProjectFromScript(input);
    return {
      ...fallback,
      engine: 'local-fallback',
      fallbackReason: err.message,
    };
  }
}
