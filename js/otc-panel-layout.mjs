// Full US FDA 21 CFR 201.66 Drug Facts Panel Layout (Standard Box, Modified Small-Package, Two-Panel Continuation)
import { measureTextPt, pushLine, pushRect, pushPolygon, pushText } from './text-metrics.mjs';
import { renderSectionBlock } from './otc-sections-layout.mjs';

// Hard-locked 21 CFR 201.66(d)(2) & (d)(10)(ii) statutory minimum typography floors (zero sub-floor micro-shrinking)
export const STATUTORY_FONT_FLOORS = {
  standard: { bodyFs: 6.0, subFs: 6.0, headFs: 8.0, contFs: 8.0, titleFs: 10.0, lh: 6.5 },
  modified: { bodyFs: 6.0, subFs: 6.0, headFs: 7.0, contFs: 7.0, titleFs: 9.0, lh: 6.2 }
};

const COMPLIANT_TIERS = [1.0, 0.96, 0.92, 0.88, 0.84, 0.80, 0.76, 0.72];

function buildMetrics(evalRes, scale, compact = false) {
  const isMod = evalRes.format === 'modified-small';
  const floor = isMod ? STATUTORY_FONT_FLOORS.modified : STATUTORY_FONT_FLOORS.standard;
  const bodyFs = Math.max(floor.bodyFs, Number(((isMod ? 6.0 : 6.2) * scale).toFixed(2)));
  const subFs = Math.max(floor.subFs, Number(((isMod ? 6.1 : 6.4) * scale).toFixed(2)));
  const headFs = Math.max(floor.headFs, Number(((isMod ? 7.0 : 8.0) * scale).toFixed(2)));
  const titleFs = Math.max(floor.titleFs, Number(((isMod ? 9.0 : 14.0) * scale).toFixed(2)));
  const contFs = Math.max(floor.contFs, Number(((isMod ? 7.0 : 8.5) * scale).toFixed(2)));
  const rawLh = Number((bodyFs * (isMod ? (compact ? 1.04 : 1.09) : (compact ? 1.085 : 1.16))).toFixed(2));
  const lh = Math.max(floor.lh, rawLh);
  const sectionBarPt = isMod ? 1.5 : 2.5;
  const outerBarPt = evalRes.borderlessContrast ? 0 : sectionBarPt;
  return {
    padX: Math.max(isMod ? 3.8 : 4.5, Number(((isMod ? 4.5 : 6.0) * scale).toFixed(2))),
    gapScale: Math.max(isMod ? 0.55 : 0.65, scale),
    titleFs,
    contFs,
    headFs,
    subFs,
    bodyFs,
    lh,
    outerBarPt,
    sectionBarPt,
    hairlinePt: 0.5,
    hairlineInset: isMod ? 3.0 : 4.0,
    inlineBullets: isMod,
    bulletStyle: evalRes.bulletStyle,
    fg: '#000000'
  };
}

function drawPanelFrameAndTitle(out, x, y, w, h, metrics, isContinued, borderlessContrast) {
  if (borderlessContrast) {
    // 21 CFR 201.66(d)(10)(v): High-contrast borderless visual barrier via subtle clean tint + solid top/bottom bars
    pushRect(out, x, y, w, h, '#F1F5F9', '', 0, { role: 'contrast-backdrop' });
    pushLine(out, x, y + 1.0, x + w, y + 1.0, 2.0, '#000000', { role: 'contrast-top-bar' });
    pushLine(out, x, y + h - 1.0, x + w, y + h - 1.0, 2.0, '#000000', { role: 'contrast-bottom-bar' });
  } else {
    pushRect(out, x, y, w, h, '#FFFFFF', '#000000', metrics.outerBarPt, { role: 'panel-outer-box' });
  }

  const titleX = x + metrics.padX;
  let cy = y + (isContinued ? 3.5 : 4.0);
  if (isContinued) {
    const prefix = 'Drug Facts';
    const suffix = ' (continued)';
    // 21 CFR 201.66(d)(2): "Drug Facts" Bold Italic, "(continued)" strictly Regular
    pushText(out, titleX, cy + metrics.contFs, prefix, metrics.contFs, true, '#000000', 'left', true, { role: 'title-continued-prefix' });
    const pw = measureTextPt(prefix, metrics.contFs, true, true);
    pushText(out, titleX + pw, cy + metrics.contFs, suffix, metrics.contFs, false, '#000000', 'left', false, { role: 'title-continued-suffix' });
    cy += metrics.contFs * 1.32;
  } else {
    pushText(out, titleX, cy + metrics.titleFs, 'Drug Facts', metrics.titleFs, true, '#000000', 'left', true, { role: 'title-main' });
    cy += metrics.titleFs * 1.24;
  }
  // 21 CFR 201.66(d)(8): 0.5pt horizontal hairline immediately follows Title & Continued Title
  pushLine(out, x + metrics.hairlineInset, cy, x + w - metrics.hairlineInset, cy, metrics.hairlinePt, '#000000', {
    role: isContinued ? 'continued-title-hairline' : 'title-hairline'
  });
  return cy + 1.4;
}

function measureSectionsHeight(sections, evalRes, w, metrics) {
  const probe = { rects: [], lines: [], circles: [], polygons: [], texts: [] };
  let cy = 0;
  sections.forEach((sec, idx) => {
    if (idx > 0) cy += metrics.sectionBarPt + 1.0;
    cy = renderSectionBlock(probe, sec, evalRes, 0, cy, w, metrics);
  });
  return cy;
}

function renderSinglePanelInto(out, sections, evalRes, x, y, w, targetH, metrics, { isContinued = false, showContinueArrow = false } = {}) {
  const titleOffset = isContinued ? (3.5 + metrics.contFs * 1.32 + 1.4) : (4.0 + metrics.titleFs * 1.24 + 1.4);
  const contentH = measureSectionsHeight(sections, evalRes, w, metrics);
  const footerReserve = showContinueArrow ? 12.0 : 4.0;
  const neededH = titleOffset + contentH + footerReserve;
  const finalH = targetH > 0 ? Math.max(targetH, neededH) : neededH;

  let cy = drawPanelFrameAndTitle(out, x, y, w, finalH, metrics, isContinued, evalRes.borderlessContrast);
  sections.forEach((sec, idx) => {
    if (idx > 0) {
      cy += 0.6;
      pushLine(out, x, cy, x + w, cy, metrics.sectionBarPt, '#000000', { role: 'section-barline', beforeSection: sec.id });
      cy += metrics.sectionBarPt * 0.5 + 0.6;
    }
    cy = renderSectionBlock(out, sec, evalRes, x, cy, w, metrics);
  });

  if (showContinueArrow) {
    // 21 CFR 201.66(d)(5): Bottom-right vector continuation arrow ▶
    const ax = x + w - metrics.padX - 6.5;
    const ay = y + finalH - 9.0;
    pushPolygon(out, [[ax, ay], [ax + 6.2, ay + 3.1], [ax, ay + 6.2]], '#000000', { role: 'continuation-arrow' });
  }
  return { usedH: neededH, finalH };
}

function chooseTwoPanelSplit(sections, evalRes, panelW, metrics) {
  if (sections.length <= 1) return [sections, []];
  let bestSplit = Math.max(1, Math.floor(sections.length / 2));
  let bestDiff = Infinity;
  for (let i = 1; i < sections.length; i += 1) {
    const h1 = measureSectionsHeight(sections.slice(0, i), evalRes, panelW, metrics);
    const h2 = measureSectionsHeight(sections.slice(i), evalRes, panelW, metrics);
    const diff = Math.abs(h1 - h2);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [sections.slice(0, bestSplit), sections.slice(bestSplit)];
}

export function renderSplitTwoPanelPages(evalRes, x, y, maxW, maxH, { fixedHeight = false } = {}) {
  let chosenScale = 1.0;
  let split = [[], []];
  let p1H = 0;
  let p2H = 0;

  for (const s of COMPLIANT_TIERS) {
    const m = buildMetrics(evalRes, s, s < 0.92);
    const [leftSecs, rightSecs] = chooseTwoPanelSplit(evalRes.sections, evalRes, maxW, m);
    const h1 = (4.0 + m.titleFs * 1.24 + 1.4) + measureSectionsHeight(leftSecs, evalRes, maxW, m) + 12.0;
    const h2 = (3.5 + m.contFs * 1.32 + 1.4) + measureSectionsHeight(rightSecs, evalRes, maxW, m) + 4.0;
    chosenScale = s;
    split = [leftSecs, rightSecs];
    p1H = h1;
    p2H = h2;
    if (maxH <= 0 || Math.max(h1, h2) <= maxH) break;
  }

  const metrics = buildMetrics(evalRes, chosenScale, chosenScale < 0.92);
  return [
    { pageIndex: 1, sections: split[0], isContinued: false, showContinueArrow: true, neededH: p1H },
    { pageIndex: 2, sections: split[1], isContinued: true, showContinueArrow: false, neededH: p2H }
  ].map((cfg) => {
    const primitives = { rects: [], lines: [], circles: [], polygons: [], texts: [] };
    const drawH = fixedHeight && maxH > 0 ? maxH : cfg.neededH;
    const overflowWarnings = [];
    if (maxH > 0 && cfg.neededH > maxH + 1.0) {
      overflowWarnings.push(`Two-Panel Page ${cfg.pageIndex} height (${Math.round(cfg.neededH)}pt) exceeds ${Math.round(maxH)}pt slot at statutory minimum font size; zero text truncated.`);
    }
    renderSinglePanelInto(primitives, cfg.sections, evalRes, x, y, maxW, drawH, metrics, {
      isContinued: cfg.isContinued,
      showContinueArrow: cfg.showContinueArrow
    });
    return {
      pageIndex: cfg.pageIndex,
      primitives,
      actualW: maxW,
      actualH: Math.max(drawH, cfg.neededH),
      scale: chosenScale,
      overflowWarnings
    };
  });
}

export function renderSelectedOtcPanel(out, evalRes, x, y, maxW, maxH, { fixedHeight = false } = {}) {
  const overflowWarnings = [];
  const isTwoPanel = evalRes.format === 'two-panel';

  if (isTwoPanel) {
    const gap = 10;
    const panelW = (maxW - gap) / 2;
    let chosenScale = 1.0;
    let split = [[], []];
    let p1H = 0;
    let p2H = 0;

    for (const s of COMPLIANT_TIERS) {
      const m = buildMetrics(evalRes, s, s < 0.92);
      const [leftSecs, rightSecs] = chooseTwoPanelSplit(evalRes.sections, evalRes, panelW, m);
      const h1 = (4.0 + m.titleFs * 1.24 + 1.4) + measureSectionsHeight(leftSecs, evalRes, panelW, m) + 12.0;
      const h2 = (3.5 + m.contFs * 1.32 + 1.4) + measureSectionsHeight(rightSecs, evalRes, panelW, m) + 4.0;
      chosenScale = s;
      split = [leftSecs, rightSecs];
      p1H = h1;
      p2H = h2;
      if (maxH <= 0 || Math.max(h1, h2) <= maxH) break;
    }

    const metrics = buildMetrics(evalRes, chosenScale, chosenScale < 0.92);
    const neededH = Math.max(p1H, p2H);
    const panelH = fixedHeight && maxH > 0 ? maxH : neededH;
    if (maxH > 0 && neededH > maxH + 1.0) {
      overflowWarnings.push(`Two-Panel content height (${Math.round(neededH)}pt) exceeds ${Math.round(maxH)}pt slot at 21 CFR 201.66(d)(2) minimum font size; rendered complete with zero truncation.`);
    }
    renderSinglePanelInto(out, split[0], evalRes, x, y, panelW, panelH, metrics, { isContinued: false, showContinueArrow: true });
    renderSinglePanelInto(out, split[1], evalRes, x + panelW + gap, y, panelW, panelH, metrics, { isContinued: true, showContinueArrow: false });
    return { actualW: maxW, actualH: Math.max(panelH, neededH), scale: chosenScale, overflowWarnings };
  }

  let chosenScale = 1.0;
  let neededH = 0;
  for (const s of COMPLIANT_TIERS) {
    const m = buildMetrics(evalRes, s, s < 0.92);
    const titleH = 4.0 + m.titleFs * 1.24 + 1.4;
    neededH = titleH + measureSectionsHeight(evalRes.sections, evalRes, maxW, m) + 4.0;
    chosenScale = s;
    if (maxH <= 0 || neededH <= maxH) break;
  }
  const metrics = buildMetrics(evalRes, chosenScale, chosenScale < 0.92);
  const drawH = fixedHeight && maxH > 0 ? maxH : neededH;
  if (maxH > 0 && neededH > maxH + 1.0) {
    overflowWarnings.push(`Drug Facts panel height (${Math.round(neededH)}pt) exceeds ${Math.round(maxH)}pt slot at 21 CFR 201.66 minimum font size; switch to 4"x6" Thermal Roll, Two-Panel Continuation, or Modified (d)(10). Zero text truncated.`);
  }
  renderSinglePanelInto(out, evalRes.sections, evalRes, x, y, maxW, drawH, metrics, { isContinued: false, showContinueArrow: false });
  return { actualW: maxW, actualH: Math.max(drawH, neededH), scale: chosenScale, overflowWarnings };
}
