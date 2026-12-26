// Packaged label layout for live SVG preview, Avery 5163/5164 & 4x6 Thermal imposition (zero truncation & zero Dist. by crush)
import { fitSingleLineFs, fitWrappedText, pushLine, pushRect, pushText } from './text-metrics.mjs';
import { renderSelectedOtcPanel, renderSplitTwoPanelPages } from './otc-panel-layout.mjs';

export function computeStandalonePanelLayout(evalRes) {
  const isTwo = evalRes.format === 'two-panel';
  const isMod = evalRes.format === 'modified-small';
  const widthPt = isTwo ? 504 : isMod ? 236 : 284;
  const pad = 6;
  const out = {
    box: { x: 0, y: 0, w: widthPt + pad * 2, h: 100, border: 0, bgFill: '#FFFFFF' },
    rects: [],
    lines: [],
    circles: [],
    polygons: [],
    texts: [],
    overflowWarnings: []
  };
  const res = renderSelectedOtcPanel(out, evalRes, pad, pad, widthPt, 0, { fixedHeight: false });
  out.box.h = Number((res.actualH + pad * 2).toFixed(2));
  out.overflowWarnings = res.overflowWarnings;
  out.scale = res.scale;
  return out;
}

function buildPackagedStickerFrame(state, evalRes, { widthPt, heightPt, includeDisclaimer = false, pageSuffix = '' }, panelRenderFn) {
  const pad = widthPt <= 290 ? 6 : 8;
  const headerH = 18;
  const innerW = widthPt - pad * 2;
  const distLine = [state.brandName, state.distributorName, state.distributorAddress].filter(Boolean).join(' | ');
  const dFit = distLine ? fitWrappedText(`Dist. by: ${distLine}`, innerW, 14, 5.2, 4.4, false, 1.12) : null;
  const distH = dFit ? Math.min(14, Math.ceil(dFit.totalH) + 2) : 0;
  const discH = includeDisclaimer ? 10 : 0;
  const footerH = distH + discH;

  const out = {
    box: { x: 0, y: 0, w: widthPt, h: heightPt, border: 0.75, bgFill: '#FFFFFF', innerFill: '#FFFFFF' },
    rects: [],
    lines: [],
    circles: [],
    polygons: [],
    texts: [],
    overflowWarnings: [],
    fits: true,
    overflowed: false
  };

  const baseTitle = `${state.productName || 'Untitled OTC Drug'}${state.netWeight ? ` (${state.netWeight})` : ''}`;
  const titleText = pageSuffix ? `${baseTitle} — ${pageSuffix}` : baseTitle;
  const titleFs = fitSingleLineFs(titleText, innerW, 7.6, 5.2, true, false);
  pushText(out, pad, pad + titleFs, titleText, titleFs, true, '#0F172A', 'left', false, { role: 'sticker-header' });
  pushLine(out, pad, pad + headerH - 4, widthPt - pad, pad + headerH - 4, 0.45, '#94A3B8');

  const panelTop = pad + headerH;
  const footerTop = heightPt - pad - footerH;
  const panelMaxBottom = footerTop - 3;
  const panelAvailH = Math.max(0, panelMaxBottom - panelTop);

  const panelRes = panelRenderFn({ pad, panelTop, innerW, panelAvailH });
  const panelBuf = panelRes.primitives;
  const panelBottom = panelTop + panelRes.actualH;
  const overflowsFrame = panelAvailH < 24 || panelBottom > panelMaxBottom + 0.5 || panelRes.overflowWarnings.length > 0;
  out.scale = panelRes.scale;
  out.panelNeededH = Number(panelRes.actualH.toFixed(2));
  out.panelAvailH = Number(panelAvailH.toFixed(2));

  if (overflowsFrame) {
    out.fits = false;
    out.overflowed = true;
    out.overflowWarnings.push(
      `Drug Facts panel (${Math.round(panelRes.actualH)}pt at 21 CFR 201.66 min font floor) exceeds ${Math.round(panelAvailH)}pt printable slot on ${widthPt}x${heightPt}pt stock. Switch to 4"x6" Thermal Roll, Avery 5164, or Modified (d)(10).`
    );
    const guardH = Math.max(18, panelAvailH);
    pushRect(out, pad, panelTop, innerW, guardH, '#FEF2F2', '#B91C1C', 0.8, { role: 'overflow-guard-box' });
    const guardMsg = `OVERFLOW BLOCKED: Drug Facts (${Math.round(panelRes.actualH)}pt) exceeds ${Math.round(panelAvailH)}pt stock height at >=6pt legal floor. Switch to 4"x6" Thermal Roll or Modified (d)(10).`;
    const gFit = fitWrappedText(guardMsg, innerW - 12, Math.max(12, guardH - 8), 6.2, 4.8, true, 1.2);
    const startY = panelTop + Math.max(8, (guardH - gFit.totalH) / 2);
    gFit.lines.forEach((ln, i) => {
      pushText(out, widthPt / 2, startY + gFit.fs + i * gFit.lh, ln, gFit.fs, true, '#B91C1C', 'center', false, { role: 'overflow-guard-text' });
    });
  } else {
    out.rects.push(...panelBuf.rects);
    out.lines.push(...panelBuf.lines);
    out.circles.push(...panelBuf.circles);
    out.polygons.push(...panelBuf.polygons);
    out.texts.push(...panelBuf.texts);
  }

  let fy = footerTop;
  if (dFit) {
    dFit.lines.forEach((ln, i) => {
      const baseline = fy + dFit.fs + i * dFit.lh;
      if (baseline <= heightPt - pad - discH) {
        pushText(out, pad, baseline, ln, dFit.fs, false, '#334155', 'left', false, { role: 'distributor-footer' });
      }
    });
    fy += distH;
  }
  if (includeDisclaimer) {
    const discFs = fitSingleLineFs(evalRes.disclaimer, innerW, 4.8, 3.8, false, false);
    pushText(out, widthPt / 2, heightPt - pad - 1.5, evalRes.disclaimer, discFs, false, '#475569', 'center', false, { role: 'disclaimer-footer' });
  }
  return out;
}

export function computePackagedLabelLayout(state, evalRes, { widthPt, heightPt, includeDisclaimer = false } = {}) {
  return buildPackagedStickerFrame(state, evalRes, { widthPt, heightPt, includeDisclaimer }, ({ pad, panelTop, innerW, panelAvailH }) => {
    const primitives = { rects: [], lines: [], circles: [], polygons: [], texts: [] };
    const res = renderSelectedOtcPanel(primitives, evalRes, pad, panelTop, innerW, Math.max(24, panelAvailH), {
      fixedHeight: false
    });
    return { ...res, primitives };
  });
}

export function computePackagedLabelPages(state, evalRes, { widthPt, heightPt, includeDisclaimer = false, allowTwoPanelSplitPages = false } = {}) {
  if (allowTwoPanelSplitPages && evalRes.format === 'two-panel') {
    const pad = widthPt <= 290 ? 6 : 8;
    const headerH = 18;
    const innerW = widthPt - pad * 2;
    const distLine = [state.brandName, state.distributorName, state.distributorAddress].filter(Boolean).join(' | ');
    const dFit = distLine ? fitWrappedText(`Dist. by: ${distLine}`, innerW, 14, 5.2, 4.4, false, 1.12) : null;
    const distH = dFit ? Math.min(14, Math.ceil(dFit.totalH) + 2) : 0;
    const discH = includeDisclaimer ? 10 : 0;
    const panelTop = pad + headerH;
    const panelAvailH = Math.max(0, heightPt - pad - distH - discH - 3 - panelTop);
    const splitPages = renderSplitTwoPanelPages(evalRes, pad, panelTop, innerW, Math.max(24, panelAvailH), { fixedHeight: false });
    const pages = splitPages.map((sp) =>
      buildPackagedStickerFrame(
        state,
        evalRes,
        { widthPt, heightPt, includeDisclaimer, pageSuffix: `Panel ${sp.pageIndex} of 2` },
        () => sp
      )
    );
    const overflowWarnings = pages.flatMap((p) => p.overflowWarnings);
    const overflowed = pages.some((p) => p.overflowed);
    return {
      pages,
      fits: !overflowed,
      overflowed,
      overflowWarnings,
      panelNeededH: Math.max(...pages.map((p) => p.panelNeededH)),
      panelAvailH: pages[0].panelAvailH
    };
  }
  const single = computePackagedLabelLayout(state, evalRes, { widthPt, heightPt, includeDisclaimer });
  return {
    pages: [single],
    fits: single.fits,
    overflowed: single.overflowed,
    overflowWarnings: single.overflowWarnings,
    panelNeededH: single.panelNeededH,
    panelAvailH: single.panelAvailH
  };
}

export function checkBatchTemplateCompatibility(rows, templates) {
  const validRows = Array.isArray(rows) ? rows.filter((r) => r && r.evalRes && !r.evalRes.blocked) : [];
  const rawMap = {};
  for (const tpl of templates) {
    const overflowRows = [];
    let totalStickers = 0;
    const isThermal = tpl.id === 'thermal-4x6';
    for (const r of validRows) {
      const ly = computePackagedLabelPages(r.state, r.evalRes, {
        widthPt: tpl.labelWidthPt,
        heightPt: tpl.labelHeightPt,
        includeDisclaimer: isThermal,
        allowTwoPanelSplitPages: isThermal
      });
      totalStickers += ly.pages.length;
      if (ly.overflowed || ly.overflowWarnings.length > 0) {
        overflowRows.push({
          rowNumber: r.rowNumber,
          productName: r.state.productName,
          neededH: ly.panelNeededH,
          availH: ly.panelAvailH,
          warning: ly.overflowWarnings[0] || 'Panel exceeds stock dimensions.'
        });
      }
    }
    rawMap[tpl.id] = {
      templateId: tpl.id,
      templateName: tpl.name,
      labelWidthPt: tpl.labelWidthPt,
      labelHeightPt: tpl.labelHeightPt,
      totalPages: Math.max(1, Math.ceil(totalStickers / (tpl.perPage || 1))),
      compatible: overflowRows.length === 0,
      overflowRows
    };
  }
  const compatibleTemplates = templates.filter((t) => rawMap[t.id].compatible);
  for (const tpl of templates) {
    const recs = compatibleTemplates.filter((t) => t.id !== tpl.id);
    rawMap[tpl.id].recommendedIds = recs.map((t) => t.id);
    rawMap[tpl.id].recommendedNames = recs.map((t) => t.name);
  }
  return rawMap;
}
