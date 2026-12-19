// 在页面里跑的单容器体检（被 Playwright 序列化后 evaluate —— 不能引用本模块之外的任何变量）
export function auditInPage({ sel, minContrast }) {
  const out = { selector: sel, exists: false, issues: [], info: {} };
  const el = document.querySelector(sel);
  if (!el) {
    out.issues.push({ code: "TARGET_MISSING", detail: `找不到元素 ${sel}` });
    return out;
  }
  out.exists = true;
  const parseColor = (s) => {
    if (!s) return null;
    s = String(s).trim();
    if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    let m = s.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      if (p.length >= 3 && p.slice(0, 3).every((v) => Number.isFinite(v))) {
        return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] };
      }
    }
    m = s.match(/^color\(srgb\s+([^)]+)\)$/i);
    if (m) {
      const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
      if (p.length >= 3) return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p[3] === undefined ? 1 : p[3] };
    }
    return null;
  };
  const over = (top, base) => ({
    r: top.r * top.a + base.r * (1 - top.a),
    g: top.g * top.a + base.g * (1 - top.a),
    b: top.b * top.a + base.b * (1 - top.a),
    a: 1,
  });
  const lum = (c) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const contrast = (fg, bg) => {
    const a = lum(fg), b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const rgb = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

  const rect = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const own = parseColor(cs.backgroundColor) || { r: 0, g: 0, b: 0, a: 0 };
  out.info.rect = [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)];
  out.info.backgroundColor = cs.backgroundColor;
  out.info.bgAlpha = Math.round(own.a * 1000) / 1000;
  out.info.backgroundImage = cs.backgroundImage === "none" ? "none" : cs.backgroundImage.slice(0, 160);
  out.info.visible = rect.width > 1 && rect.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && parseFloat(cs.opacity) > 0;

  if (!out.info.visible) {
    out.issues.push({ code: "TARGET_INVISIBLE", detail: `${sel} 存在但不可见（rect=${out.info.rect.join("x")}，opacity=${cs.opacity}）` });
    return out;
  }

  // ① 容器自身底色必须不透明（alpha ≥ 0.98）
  if (own.a < 0.98 && cs.backgroundImage === "none") {
    out.issues.push({
      code: "SURFACE_NOT_OPAQUE",
      detail: `${sel} 自身底色 ${cs.backgroundColor}（alpha=${out.info.bgAlpha}）→ 底下内容会透上来叠字。请用实色底（如 var(--xxx-paper, #F2EAD9)），别用半透明水洗色变量。`,
    });
  } else if (own.a < 0.98) {
    // 有背景图（渐变）但底色本身半透明：渐变多半到透明为止，仍算风险
    const g = cs.backgroundImage;
    const hasOpaqueStop = /rgba?\([^)]*\)/.test(g) && !/transparent 120px/.test(g);
    out.info.gradientLayer = hasOpaqueStop ? "opaque-stop?" : "fades-to-transparent";
    if (!hasOpaqueStop) {
      out.issues.push({
        code: "SURFACE_NOT_OPAQUE",
        detail: `${sel} 底色 ${cs.backgroundColor}（alpha=${out.info.bgAlpha}）+ 渐层 → 不能确认不透明。请给容器一个实色 background-color。`,
      });
    } else {
      out.issues.push({
        code: "SURFACE_MAYBE_TRANSPARENT",
        detail: `${sel} 底色 ${cs.backgroundColor}（alpha=${out.info.bgAlpha}）依赖渐层；建议同时给实色 background-color。`,
      });
    }
  }

  // ② 命中测试：容器可见区域里按网格取样，elementFromPoint 必须落在容器内
  const vw = innerWidth, vh = innerHeight;
  const x0 = Math.max(0, rect.left), x1 = Math.min(vw, rect.right);
  const y0 = Math.max(0, rect.top), y1 = Math.min(vh, rect.bottom);
  let total = 0, inside = 0;
  const offenders = {};
  if (x1 > x0 && y1 > y0) {
    const GX = 9, GY = 13;
    for (let i = 0; i < GX; i++) {
      for (let j = 0; j < GY; j++) {
        const x = x0 + ((i + 0.5) / GX) * (x1 - x0);
        const y = y0 + ((j + 0.5) / GY) * (y1 - y0);
        total++;
        const at = document.elementFromPoint(x, y);
        if (at && (el.contains(at) || at.contains(el))) inside++;
        else if (at) {
          const key = at.tagName.toLowerCase() + (at.className && typeof at.className === "string" ? "." + at.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
          offenders[key] = (offenders[key] || 0) + 1;
        }
      }
    }
  }
  out.info.hitRatio = total ? Math.round((inside / total) * 100) / 100 : 0;
  out.info.hitSamples = total;
  if (total && inside / total < 0.98) {
    out.issues.push({
      code: "HIT_OUTSIDE",
      detail: `${sel} 的取样点只有 ${Math.round((inside / total) * 100)}% 命中它自己；被这些元素盖住了：${JSON.stringify(offenders).slice(0, 300)}`,
    });
  }

  // ③ 子树里每一段可见文字：跟按祖先链合成出来的底色算对比度
  const chainRoot = (node) => {
    const chain = [];
    let n = node;
    while (n && n.nodeType === 1) { chain.push(n); n = n.parentElement; }
    return chain.reverse();
  };
  const bgFor = (node) => {
    const chain = chainRoot(node);
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    let raster = false;
    for (const c of chain) {
      const s = getComputedStyle(c);
      if (s.backgroundImage && s.backgroundImage.includes("url(")) raster = true;
      const col = parseColor(s.backgroundColor);
      if (col && col.a > 0) bg = over(col, bg);
    }
    return { bg, raster };
  };
  const low = [];
  let textCount = 0;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = (node.nodeValue || "").replace(/\s+/g, " ").trim();
    if (!t) continue;
    const p = node.parentElement;
    if (!p) continue;
    const s = getComputedStyle(p);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) continue;
    if (p.closest('[aria-hidden="true"]')) continue;
    const r = p.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    // 只看落在容器可见区域 + 视口内的字
    if (r.right < x0 || r.left > x1 || r.bottom < y0 || r.top > y1) continue;
    // 祖先链里有 opacity<1 或 raster 背景：对比度不可靠，跳过（不误报）
    let skip = false;
    for (const c of chainRoot(p)) {
      const cs2 = getComputedStyle(c);
      if (parseFloat(cs2.opacity) < 0.99) { skip = true; break; }
    }
    const { bg, raster } = bgFor(p);
    if (raster) skip = true;
    if (skip) continue;
    const fg = parseColor(s.color);
    if (!fg) continue;
    const ratio = contrast(fg, bg);
    textCount++;
    if (ratio < minContrast) {
      low.push({ text: t.slice(0, 24), color: s.color, bg: rgb(bg), ratio: Math.round(ratio * 100) / 100, fontSize: parseFloat(s.fontSize) });
    }
  }
  out.info.textCount = textCount;
  out.info.lowContrast = low.slice(0, 6);
  if (low.length) {
    out.issues.push({
      code: "LOW_CONTRAST",
      detail: `${low.length} 段文字对比度 < ${minContrast}：` + low.slice(0, 3).map((x) => `「${x.text}」 ${x.ratio}:1（${x.color} on ${x.bg}）`).join("；"),
    });
  }
  return out;
}
