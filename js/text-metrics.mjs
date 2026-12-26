// Text measurement & zero-hyphenation wrapping per 21 CFR 201.66(d)(7)

const NARROW = new Set('ilI!.,;:\'|()[]fjrt ');
const WIDE = new Set('WMmw@#%QGODH');

export function measureTextPt(str, fs, bold = false, italic = false) {
  let units = 0;
  let digitUnits = 0;
  for (const ch of String(str || '')) {
    if (ch >= '0' && ch <= '9') {
      // Type1 Helvetica / Helvetica-Bold tabular numerals are 556/1000 em across 0-9
      digitUnits += 0.56;
    } else if (NARROW.has(ch)) {
      units += 0.30;
    } else if (WIDE.has(ch)) {
      units += 0.82;
    } else if ((ch >= 'A' && ch <= 'Z') || (ch >= '\u00C0' && ch <= '\u00DE' && ch !== '\u00D7')) {
      units += 0.68;
    } else if (ch === '°') {
      units += 0.40;
    } else if (ch === '±' || ch === '×' || ch === 'µ' || ch === 'μ') {
      units += 0.58;
    } else if (ch === '•' || ch === '®' || ch === '©') {
      units += 0.62;
    } else if (ch === '™') {
      units += 0.86;
    } else {
      units += 0.53;
    }
  }
  const styleFactor = (bold ? 1.09 : 1.02) * (italic ? 1.02 : 1.0);
  return (digitUnits + units * styleFactor) * fs;
}

// 21 CFR 201.66(d)(7): Never insert automatic hyphenation breaks.
// Only split an oversized unbroken token at existing slashes or user compound hyphens, or character boundary without adding '-'.
function splitOversizedTokenNoHyphen(token, maxW, fs, bold, italic) {
  if (measureTextPt(token, fs, bold, italic) <= maxW) return [token];
  const parts = [];
  const segs = token.split(/(?<=[/\-,])/);
  let cur = '';
  for (const seg of segs) {
    if (!cur) cur = seg;
    else if (measureTextPt(cur + seg, fs, bold, italic) <= maxW) cur += seg;
    else { parts.push(cur); cur = seg; }
  }
  if (cur) parts.push(cur);
  const out = [];
  for (const p of parts) {
    if (measureTextPt(p, fs, bold, italic) <= maxW) {
      out.push(p);
    } else {
      let chunk = '';
      for (const ch of p) {
        if (chunk && measureTextPt(chunk + ch, fs, bold, italic) > maxW) {
          out.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) out.push(chunk);
    }
  }
  return out;
}

export function wrapTextNoHyphen(text, maxW, fs, bold = false, italic = false, firstLineIndentPt = 0) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const availW = lines.length === 0 ? Math.max(18, maxW - firstLineIndentPt) : maxW;
    const pieces = splitOversizedTokenNoHyphen(w, availW, fs, bold, italic);
    for (const p of pieces) {
      const lineLimit = lines.length === 0 ? Math.max(18, maxW - firstLineIndentPt) : maxW;
      const cand = cur ? `${cur} ${p}` : p;
      if (!cur || measureTextPt(cand, fs, bold, italic) <= lineLimit) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = p;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function fitWrappedText(text, maxW, maxH, maxFs, minFs = 3.6, bold = false, lhMult = 1.18, italic = false) {
  for (let fs = maxFs; fs >= minFs; fs -= 0.25) {
    const lines = wrapTextNoHyphen(text, maxW, fs, bold, italic);
    const lh = fs * lhMult;
    if (lines.length * lh <= maxH + 0.2) {
      return { fs: Number(fs.toFixed(2)), lh, lines, totalH: lines.length * lh, overflowed: false };
    }
  }
  const lines = wrapTextNoHyphen(text, maxW, minFs, bold, italic);
  const lh = minFs * 1.12;
  const totalH = lines.length * lh;
  return { fs: minFs, lh, lines, totalH, overflowed: totalH > maxH + 0.5 };
}

export function fitSingleLineFs(text, maxW, maxFs, minFs = 3.5, bold = false, italic = false) {
  let fs = maxFs;
  while (fs > minFs && measureTextPt(text, fs, bold, italic) > maxW) {
    fs = Number((fs - 0.25).toFixed(2));
  }
  return Math.max(minFs, fs);
}

export function pushLine(out, x1, y1, x2, y2, width = 0.5, color = '#000000', meta = {}) {
  out.lines.push({ x1, y1, x2, y2, width, color, ...meta });
}

export function pushRect(out, x, y, w, h, fill = '#000000', stroke = '', strokeWidth = 0.5, meta = {}) {
  out.rects.push({ x, y, w, h, fill, stroke, strokeWidth, ...meta });
}

export function pushCircle(out, cx, cy, r, fill = '#000000', meta = {}) {
  if (!out.circles) out.circles = [];
  out.circles.push({ cx, cy, r, fill, ...meta });
}

export function pushPolygon(out, points, fill = '#000000', meta = {}) {
  if (!out.polygons) out.polygons = [];
  out.polygons.push({ points, fill, ...meta });
}

export function pushText(out, x, y, text, fs, bold = false, color = '#000000', align = 'left', italic = false, meta = {}) {
  out.texts.push({
    x, y, text: String(text ?? ''), fs: Number(fs.toFixed(2)), bold: Boolean(bold),
    italic: Boolean(italic), color, align, ...meta
  });
}
