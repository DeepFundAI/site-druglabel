// Renders individual 21 CFR 201.66 Drug Facts sections into vector primitives (zero truncation, zero auto-hyphen)
import {
  measureTextPt,
  wrapTextNoHyphen,
  pushLine,
  pushRect,
  pushCircle,
  pushText
} from './text-metrics.mjs';

function drawBullet(out, x, baselineY, fs, style, color = '#000000') {
  const size = Math.max(2.1, Math.min(3.8, fs * 0.48));
  const cy = baselineY - fs * 0.34;
  if (style === 'circle') {
    pushCircle(out, x + size / 2, cy, size / 2, color, { role: 'bullet-circle' });
  } else {
    pushRect(out, x, cy - size / 2, size, size, color, '', 0, { role: 'bullet-square' });
  }
  return size;
}

function drawLabeledParagraph(out, x, y, w, label, body, fs, lh, color = '#000000') {
  const prefix = `${label} `;
  const prefixW = measureTextPt(prefix, fs, true, false);
  if (prefixW < w * 0.72) {
    const lines = wrapTextNoHyphen(body, w, fs, false, false, prefixW);
    if (lines.length === 0) {
      pushText(out, x, y + fs, label, fs, true, color, 'left', false);
      return y + lh;
    }
    pushText(out, x, y + fs, label, fs, true, color, 'left', false);
    pushText(out, x + prefixW, y + fs, lines[0], fs, false, color, 'left', false);
    for (let i = 1; i < lines.length; i += 1) {
      pushText(out, x, y + fs + i * lh, lines[i], fs, false, color, 'left', false);
    }
    return y + lines.length * lh;
  }
  const headLines = wrapTextNoHyphen(label, w, fs, true, false);
  let cy = y;
  for (const hl of headLines) {
    pushText(out, x, cy + fs, hl, fs, true, color, 'left', false);
    cy += lh;
  }
  const bodyLines = wrapTextNoHyphen(body, w, fs, false, false);
  for (const bl of bodyLines) {
    pushText(out, x, cy + fs, bl, fs, false, color, 'left', false);
    cy += lh;
  }
  return cy;
}

function drawBulletItems(out, x, y, w, items, fs, lh, bulletStyle, inlineBullets, color = '#000000') {
  if (!items || items.length === 0) return y;
  const bulletIndent = Math.max(6.5, fs * 1.15);
  if (inlineBullets && items.length > 1) {
    // 21 CFR 201.66(d)(10)(iii): Inline continuation bullets drawn as true vector shapes strictly matching bulletStyle
    const textX = x + bulletIndent;
    const availW = Math.max(24, w - bulletIndent);
    const bSize = Math.max(2.1, Math.min(3.8, fs * 0.48));
    const sepPad = Math.max(2.5, fs * 0.42);
    let lineIdx = 0;
    let runStartX = 0;
    let cx = 0;
    let lineBuf = '';

    const flushLine = () => {
      if (lineBuf) {
        pushText(out, textX + runStartX, y + fs + lineIdx * lh, lineBuf, fs, false, color, 'left', false);
        lineBuf = '';
      }
    };

    drawBullet(out, x, y + fs, fs, bulletStyle, color);

    items.forEach((rawItem, itemIdx) => {
      const words = String(rawItem || '').trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) return;
      if (itemIdx > 0) {
        flushLine();
        const firstWordW = measureTextPt(words[0], fs, false, false);
        if (cx + sepPad + bSize + sepPad + firstWordW <= availW) {
          drawBullet(out, textX + cx + sepPad, y + fs + lineIdx * lh, fs, bulletStyle, color);
          cx += sepPad + bSize + sepPad;
          runStartX = cx;
        } else {
          lineIdx += 1;
          runStartX = 0;
          cx = 0;
          drawBullet(out, x, y + fs + lineIdx * lh, fs, bulletStyle, color);
        }
      }
      for (const word of words) {
        const cand = lineBuf ? `${lineBuf} ${word}` : word;
        const candW = measureTextPt(cand, fs, false, false);
        if (runStartX + candW <= availW) {
          lineBuf = cand;
          cx = runStartX + candW;
        } else {
          if (lineBuf) {
            flushLine();
            lineIdx += 1;
            runStartX = 0;
            cx = 0;
          }
          const wordW = measureTextPt(word, fs, false, false);
          if (wordW <= availW) {
            lineBuf = word;
            cx = wordW;
          } else {
            const pieces = wrapTextNoHyphen(word, availW, fs, false, false);
            pieces.forEach((piece, pIdx) => {
              if (pIdx < pieces.length - 1) {
                pushText(out, textX, y + fs + lineIdx * lh, piece, fs, false, color, 'left', false);
                lineIdx += 1;
                runStartX = 0;
                cx = 0;
              } else {
                lineBuf = piece;
                runStartX = 0;
                cx = measureTextPt(piece, fs, false, false);
              }
            });
          }
        }
      }
    });
    flushLine();
    return y + (lineIdx + 1) * lh;
  }
  let cy = y;
  for (const item of items) {
    const lines = wrapTextNoHyphen(item, w - bulletIndent, fs, false, false);
    if (lines.length === 0) continue;
    drawBullet(out, x, cy + fs, fs, bulletStyle, color);
    lines.forEach((ln, i) => pushText(out, x + bulletIndent, cy + fs + i * lh, ln, fs, false, color, 'left', false));
    cy += lines.length * lh + 0.8;
  }
  return cy;
}

export function renderSectionBlock(out, sec, evalRes, boxX, startY, boxW, metrics) {
  const { padX, headFs, subFs, bodyFs, lh, hairlinePt, hairlineInset, inlineBullets, bulletStyle, fg, gapScale = 1.0 } = metrics;
  const innerX = boxX + padX;
  const innerW = boxW - padX * 2;
  let cy = startY + 2.2 * gapScale;

  if (sec.id === 'active_ingredients') {
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    pushText(out, innerX + innerW, cy + headFs, sec.rightHeading, headFs, true, fg, 'right', true, { role: 'section-heading-right', sectionId: sec.id });
    cy += headFs * 1.24;
    const leftW = innerW * 0.60;
    const rightW = innerW * 0.36;
    for (const item of sec.items) {
      const leftTxt = item.strength ? `${item.name} ${item.strength}` : item.name;
      const lLines = wrapTextNoHyphen(leftTxt, leftW, bodyFs, false, false);
      const rLines = wrapTextNoHyphen(item.purpose, rightW, bodyFs, false, false);
      const rows = Math.max(lLines.length, rLines.length, 1);
      for (let i = 0; i < rows; i += 1) {
        if (lLines[i]) pushText(out, innerX, cy + bodyFs + i * lh, lLines[i], bodyFs, false, fg, 'left', false);
        if (rLines[i]) pushText(out, innerX + innerW, cy + bodyFs + i * lh, rLines[i], bodyFs, false, fg, 'right', false);
      }
      cy += rows * lh + 1.0;
    }
    return cy + 1.6;
  }

  if (sec.id === 'uses') {
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    cy += headFs * 1.22;
    cy = drawBulletItems(out, innerX, cy, innerW, sec.items, bodyFs, lh, bulletStyle, inlineBullets, fg);
    return cy + 1.6;
  }

  if (sec.id === 'warnings') {
    // 21 CFR 201.66(d)(6): No text on the same line as "Warnings"
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    cy += headFs * 1.26;
    sec.items.forEach((wBlock, idx) => {
      // 21 CFR 201.66(d)(8): 0.5pt hairline precedes each (c)(5) subheading EXCEPT (c)(5)(ii)(A)-(G)
      if (idx > 0 && !wBlock.noPrecedingHairline) {
        cy += 1.4;
        pushLine(out, boxX + hairlineInset, cy, boxX + boxW - hairlineInset, cy, hairlinePt, fg, {
          role: 'warning-hairline',
          beforeSubheading: wBlock.id
        });
        cy += 2.2;
      } else if (idx > 0) {
        cy += 1.6;
      }
      if (wBlock.isRouteLine) {
        const lines = wrapTextNoHyphen(wBlock.heading, innerW, subFs, true, false);
        lines.forEach((ln, i) => pushText(out, innerX, cy + subFs + i * lh, ln, subFs, true, fg, 'left', false, { role: 'warning-route' }));
        cy += lines.length * lh;
      } else if (wBlock.isInlineBody) {
        cy = drawLabeledParagraph(out, innerX, cy, innerW, wBlock.heading, wBlock.items.join(' '), bodyFs, lh, fg);
      } else {
        const hLines = wrapTextNoHyphen(wBlock.heading, innerW, subFs, true, false);
        hLines.forEach((ln, i) => pushText(out, innerX, cy + subFs + i * lh, ln, subFs, true, fg, 'left', false, { role: 'warning-subheading', subId: wBlock.id }));
        cy += hLines.length * lh + 0.5;
        cy = drawBulletItems(out, innerX, cy, innerW, wBlock.items, bodyFs, lh, bulletStyle, inlineBullets, fg);
      }
    });
    return cy + 1.6;
  }

  if (sec.id === 'directions') {
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    cy += headFs * 1.24;
    if (sec.isTable) {
      // 21 CFR 201.66(d)(9): Structured 2-column Directions table; bottom merges into next 2.5pt barline
      const colSplitX = innerX + innerW * 0.34;
      const leftColW = innerW * 0.34 - 5;
      const rightColW = innerW * 0.66 - 6;
      const tableTopY = cy;
      pushLine(out, boxX, tableTopY, boxX + boxW, tableTopY, hairlinePt, fg, { role: 'directions-table-top' });
      sec.items.forEach((row, rIdx) => {
        if (rIdx > 0) {
          pushLine(out, boxX, cy, boxX + boxW, cy, hairlinePt, fg, { role: 'directions-table-row' });
        }
        cy += 2.0;
        const aLines = wrapTextNoHyphen(row.ageGroup || `Group ${rIdx + 1}`, leftColW, bodyFs, true, false);
        const iLines = wrapTextNoHyphen(row.instruction, rightColW, bodyFs, false, false);
        const rows = Math.max(aLines.length, iLines.length, 1);
        for (let i = 0; i < rows; i += 1) {
          if (aLines[i]) pushText(out, innerX, cy + bodyFs + i * lh, aLines[i], bodyFs, true, fg, 'left', false);
          if (iLines[i]) pushText(out, colSplitX + 4, cy + bodyFs + i * lh, iLines[i], bodyFs, false, fg, 'left', false);
        }
        cy += rows * lh + 2.0;
      });
      pushLine(out, colSplitX, tableTopY, colSplitX, cy, hairlinePt, fg, { role: 'directions-table-divider' });
      return cy; // Bottom border seamlessly merges with next 2.5pt section barline
    }
    const flatItems = sec.items.map((d) => (d.ageGroup ? `${d.ageGroup}: ${d.instruction}` : d.instruction));
    cy = drawBulletItems(out, innerX, cy, innerW, flatItems, bodyFs, lh, bulletStyle, inlineBullets, fg);
    return cy + 1.6;
  }

  if (sec.id === 'other_info') {
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    cy += headFs * 1.22;
    cy = drawBulletItems(out, innerX, cy, innerW, sec.items, bodyFs, lh, bulletStyle, inlineBullets, fg);
    return cy + 1.6;
  }

  if (sec.id === 'inactive_ingredients') {
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    cy += headFs * 1.22;
    const lines = wrapTextNoHyphen(sec.text, innerW, bodyFs, false, false);
    lines.forEach((ln, i) => pushText(out, innerX, cy + bodyFs + i * lh, ln, bodyFs, false, fg, 'left', false));
    return cy + lines.length * lh + 1.8;
  }

  if (sec.id === 'questions') {
    // 21 CFR 201.66(c)(9): Phone min 6pt bold
    const qHeadW = measureTextPt(`${sec.heading} `, headFs, true, true);
    const phoneFs = Math.max(6.0, bodyFs);
    const phoneTxt = [sec.phone, sec.hours ? `(${sec.hours})` : ''].filter(Boolean).join(' ');
    pushText(out, innerX, cy + headFs, sec.heading, headFs, true, fg, 'left', true, { role: 'section-heading', sectionId: sec.id });
    if (qHeadW + measureTextPt(phoneTxt, phoneFs, true, false) <= innerW) {
      pushText(out, innerX + qHeadW, cy + headFs, sec.phone || '', phoneFs, true, fg, 'left', false, { role: 'questions-phone' });
      if (sec.hours) {
        const pw = measureTextPt(`${sec.phone || ''} `, phoneFs, true, false);
        pushText(out, innerX + qHeadW + pw, cy + headFs, sec.hours, bodyFs, false, fg, 'left', false);
      }
      return cy + headFs * 1.35 + 1.2;
    }
    cy += headFs * 1.24;
    if (sec.phone) {
      pushText(out, innerX, cy + phoneFs, sec.phone, phoneFs, true, fg, 'left', false, { role: 'questions-phone' });
      cy += phoneFs * 1.22;
    }
    if (sec.hours) {
      const hLines = wrapTextNoHyphen(sec.hours, innerW, bodyFs, false, false);
      hLines.forEach((ln, i) => pushText(out, innerX, cy + bodyFs + i * lh, ln, bodyFs, false, fg, 'left', false));
      cy += hLines.length * lh;
    }
    return cy + 1.4;
  }
  return cy;
}
