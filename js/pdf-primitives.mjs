// Zero-dependency ISO 32000-1 Vector PDF 1.4 primitives with 4 WinAnsi Type1 fonts
import { measureTextPt } from './text-metrics.mjs';

export function f(n) { return Number(n).toFixed(2); }

export function hexToRgbOps(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

// Native WinAnsiEncoding byte map preserving ° ± µ × • ® ™ © – —
const WINANSI_MAP = {
  '\u00B0': 0xB0,
  '\u00B1': 0xB1,
  '\u00B5': 0xB5,
  '\u03BC': 0xB5,
  '\u00D7': 0xD7,
  '\u2022': 0x95,
  '\u00AE': 0xAE,
  '\u2122': 0x99,
  '\u00A9': 0xA9,
  '\u2013': 0x96,
  '\u2014': 0x97,
  '\u2018': 0x91,
  '\u2019': 0x92,
  '\u201C': 0x93,
  '\u201D': 0x94
};

export function normalizePdfText(str) {
  return String(str ?? '')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...');
}

export function encodePdfWinAnsi(str) {
  const norm = normalizePdfText(str);
  let out = '';
  for (const ch of norm) {
    const code = ch.charCodeAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else if (code >= 0x20 && code <= 0x7E) out += ch;
    else if (Object.prototype.hasOwnProperty.call(WINANSI_MAP, ch)) {
      out += String.fromCharCode(WINANSI_MAP[ch]);
    } else if (code >= 0xA0 && code <= 0xFF) {
      out += String.fromCharCode(code);
    } else {
      out += ' ';
    }
  }
  return out;
}

function fontTag(bold, italic) {
  if (bold && italic) return 'F4';
  if (bold) return 'F2';
  if (italic) return 'F3';
  return 'F1';
}

export function drawTextPdf(ops, x, topY, text, fs, bold, color, pageH, align = 'left', italic = false) {
  const display = normalizePdfText(text);
  const encoded = encodePdfWinAnsi(display);
  let tx = x;
  if (align === 'center') tx = x - measureTextPt(display, fs, bold, italic) / 2;
  else if (align === 'right') tx = x - measureTextPt(display, fs, bold, italic);
  ops.push(`BT /${fontTag(bold, italic)} ${f(fs)} Tf ${hexToRgbOps(color)} rg ${f(tx)} ${f(pageH - topY)} Td (${encoded}) Tj ET`);
}

export function drawLinePdf(ops, x1, topY1, x2, topY2, width, color, pageH) {
  ops.push(`q ${hexToRgbOps(color)} RG ${f(width)} w ${f(x1)} ${f(pageH - topY1)} m ${f(x2)} ${f(pageH - topY2)} l S Q`);
}

export function drawRectPdf(ops, x, topY, w, h, { fill = '', stroke = '', strokeWidth = 0.8 } = {}, pageH) {
  const py = pageH - topY - h;
  ops.push('q');
  if (fill) ops.push(`${hexToRgbOps(fill)} rg`);
  if (stroke) ops.push(`${hexToRgbOps(stroke)} RG ${f(strokeWidth)} w`);
  ops.push(`${f(x)} ${f(py)} ${f(w)} ${f(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  ops.push('Q');
}

export function drawCirclePdf(ops, cx, topCy, r, fill, pageH) {
  const cy = pageH - topCy;
  const k = r * 0.55228475;
  ops.push(`q ${hexToRgbOps(fill)} rg`);
  ops.push(`${f(cx + r)} ${f(cy)} m`);
  ops.push(`${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c`);
  ops.push(`${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c`);
  ops.push(`${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c`);
  ops.push(`${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c f Q`);
}

export function drawPolygonPdf(ops, points, fill, pageH) {
  if (!points || points.length < 3) return;
  ops.push(`q ${hexToRgbOps(fill)} rg`);
  ops.push(`${f(points[0][0])} ${f(pageH - points[0][1])} m`);
  for (let i = 1; i < points.length; i += 1) {
    ops.push(`${f(points[i][0])} ${f(pageH - points[i][1])} l`);
  }
  ops.push('h f Q');
}

export function renderPrimitivesAt(ops, layout, ox, oy, pageH, drawOuterBox = true) {
  if (drawOuterBox && layout.box && layout.box.border > 0) {
    drawRectPdf(ops, ox + layout.box.x, oy + layout.box.y, layout.box.w, layout.box.h, {
      fill: '#FFFFFF', stroke: '#000000', strokeWidth: layout.box.border
    }, pageH);
  }
  for (const r of (layout.rects || [])) {
    drawRectPdf(ops, ox + r.x, oy + r.y, r.w, r.h, { fill: r.fill, stroke: r.stroke, strokeWidth: r.strokeWidth }, pageH);
  }
  for (const c of (layout.circles || [])) {
    drawCirclePdf(ops, ox + c.cx, oy + c.cy, c.r, c.fill || '#000000', pageH);
  }
  for (const p of (layout.polygons || [])) {
    drawPolygonPdf(ops, p.points.map(([px, py]) => [ox + px, oy + py]), p.fill || '#000000', pageH);
  }
  for (const ln of (layout.lines || [])) {
    drawLinePdf(ops, ox + ln.x1, oy + ln.y1, ox + ln.x2, oy + ln.y2, ln.width, ln.color || '#000000', pageH);
  }
  for (const t of (layout.texts || [])) {
    drawTextPdf(ops, ox + t.x, oy + t.y, t.text, t.fs, t.bold, t.color || '#000000', pageH, t.align || 'left', t.italic);
  }
}

export function assemblePdfDocument(pages) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
  const f4Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const pg of pages) {
    const stream = pg.ops.join('\n') + '\n';
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pg.w} ${pg.h}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R /F4 ${f4Id} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pid);
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(byteLen);
    const block = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(block);
    byteLen += block.length;
  }
  const xrefPos = byteLen;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const text = chunks.join('');
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}
