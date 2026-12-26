// Pure vector SVG renderer consuming the exact same layout primitives as PDF 1.4

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function f(n) {
  return Number(n).toFixed(2);
}

export function renderLayoutToSvg(layout, { ariaLabel = 'US FDA 21 CFR 201.66 OTC Drug Facts Label' } = {}) {
  const { box, rects = [], lines = [], circles = [], polygons = [], texts = [] } = layout;
  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(box.w)} ${f(box.h)}" width="${f(box.w)}pt" height="${f(box.h)}pt" role="img" aria-label="${escXml(ariaLabel)}">`,
    `<rect x="0" y="0" width="${f(box.w)}" height="${f(box.h)}" fill="${box.bgFill || '#FFFFFF'}"/>`
  ];

  if (box.border > 0) {
    parts.push(
      `<rect x="${f(box.x + box.border / 2)}" y="${f(box.y + box.border / 2)}" width="${f(box.w - box.border)}" height="${f(box.h - box.border)}" fill="${box.innerFill || '#FFFFFF'}" stroke="#000000" stroke-width="${f(box.border)}"/>`
    );
  }

  for (const r of rects) {
    const fillAttr = r.fill ? ` fill="${r.fill}"` : ' fill="none"';
    const strokeAttr = r.stroke ? ` stroke="${r.stroke}" stroke-width="${f(r.strokeWidth || 0.5)}"` : '';
    parts.push(`<rect x="${f(r.x)}" y="${f(r.y)}" width="${f(r.w)}" height="${f(r.h)}"${fillAttr}${strokeAttr}/>`);
  }

  for (const c of circles) {
    parts.push(`<circle cx="${f(c.cx)}" cy="${f(c.cy)}" r="${f(c.r)}" fill="${c.fill || '#000000'}"/>`);
  }

  for (const p of polygons) {
    const pts = p.points.map(([px, py]) => `${f(px)},${f(py)}`).join(' ');
    parts.push(`<polygon points="${pts}" fill="${p.fill || '#000000'}"/>`);
  }

  for (const ln of lines) {
    parts.push(`<line x1="${f(ln.x1)}" y1="${f(ln.y1)}" x2="${f(ln.x2)}" y2="${f(ln.y2)}" stroke="${ln.color || '#000000'}" stroke-width="${f(ln.width || 0.5)}"/>`);
  }

  for (const t of texts) {
    const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start';
    const weight = t.bold ? '700' : '400';
    const style = t.italic ? ' font-style="italic"' : '';
    parts.push(
      `<text x="${f(t.x)}" y="${f(t.y)}" font-family="Helvetica, Arial, sans-serif" font-size="${f(t.fs)}" font-weight="${weight}"${style} fill="${t.color || '#000000'}" text-anchor="${anchor}">${escXml(t.text)}</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
