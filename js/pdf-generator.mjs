// High-level Vector PDF 1.4 builders: US Letter Proof with 6-inch ruler, Avery 5163/5164 & 4x6 Thermal Roll
import { fitWrappedText } from './text-metrics.mjs';
import { renderSelectedOtcPanel } from './otc-panel-layout.mjs';
import { computePackagedLabelLayout, computePackagedLabelPages } from './label-layout.mjs';
import {
  drawTextPdf,
  drawLinePdf,
  drawRectPdf,
  renderPrimitivesAt,
  assemblePdfDocument
} from './pdf-primitives.mjs';
export { encodePdfWinAnsi, normalizePdfText } from './pdf-primitives.mjs';

function drawCropMarks(ops, x, topY, w, h, pageH, len = 6, off = 2.5) {
  const corners = [
    [x - off - len, topY, x - off, topY], [x, topY - off - len, x, topY - off],
    [x + w + off, topY, x + w + off + len, topY], [x + w, topY - off - len, x + w, topY - off],
    [x - off - len, topY + h, x - off, topY + h], [x, topY + h + off, x, topY + h + off + len],
    [x + w + off, topY + h, x + w + off + len, topY + h], [x + w, topY + h + off, x + w, topY + h + off + len]
  ];
  for (const [x1, y1, x2, y2] of corners) drawLinePdf(ops, x1, y1, x2, y2, 0.35, '#94A3B8', pageH);
}

function drawCalibrationRuler(ops, x, topY, pageH) {
  // Exact 6.000 in = 432.00 pt calibration bar with top inch ticks and bottom 0-150 mm ticks
  const rulerW = 432.0;
  const barY = topY + 12;
  drawLinePdf(ops, x, barY, x + rulerW, barY, 0.9, '#000000', pageH);
  for (let q = 0; q <= 24; q += 1) {
    const tx = x + q * 18;
    const h = q % 4 === 0 ? 9 : q % 2 === 0 ? 6 : 3.5;
    drawLinePdf(ops, tx, barY - h, tx, barY, q % 4 === 0 ? 0.8 : 0.45, '#000000', pageH);
    if (q % 4 === 0) drawTextPdf(ops, tx, barY - 10.5, `${q / 4} in`, 6.4, true, '#000000', pageH, 'center');
  }
  const ptPerMm = 72 / 25.4;
  for (let mm = 0; mm <= 150; mm += 5) {
    const tx = x + mm * ptPerMm;
    const h = mm % 10 === 0 ? 6.5 : 3.5;
    drawLinePdf(ops, tx, barY, tx, barY + h, mm % 10 === 0 ? 0.65 : 0.35, '#475569', pageH);
    if (mm % 20 === 0 || mm === 150) {
      drawTextPdf(ops, tx, barY + 13, `${mm}${mm === 150 ? ' mm' : ''}`, 5.5, false, '#475569', pageH, 'center');
    }
  }
}

export function buildUsLetterProofPdf(state, evalRes, proofSpec) {
  const W = proofSpec.pageWidthPt;
  const H = proofSpec.pageHeightPt;
  const ops = [];
  const fmtLabels = {
    'standard-box': 'Standard Box (21 CFR 201.66(d)(1)-(9))',
    'modified-small': 'Modified Small-Package (21 CFR 201.66(d)(10))',
    'two-panel': 'Two-Panel Continuation (21 CFR 201.66(d)(5))'
  };

  drawTextPdf(ops, 36, 30, 'DrugLabel Local - US FDA 21 CFR 201.66 OTC Drug Facts Proof', 10.0, true, '#000000', H);
  const subTxt = `${state.productName || 'Untitled OTC Drug'}${state.netWeight ? ` (${state.netWeight})` : ''} | Print at 100% Actual Size`;
  const subFit = fitWrappedText(subTxt, 355, 20, 7.2, 5.2, false, 1.15);
  subFit.lines.forEach((ln, i) => drawTextPdf(ops, 36, 42 + i * subFit.lh, ln, subFit.fs, false, '#334155', H));

  drawTextPdf(ops, W - 36, 30, fmtLabels[evalRes.format] || evalRes.format, 7.4, true, '#1E3A8A', H, 'right');
  drawTextPdf(ops, W - 36, 42, 'US Letter (612 x 792 pt)', 6.8, false, '#475569', H, 'right');
  drawLinePdf(ops, 36, 56, W - 36, 56, 0.8, '#000000', H);

  drawTextPdf(ops, 36, 67, 'Calibration Check: Verify the 0-6 in (152.4 mm) ruler below against a physical ruler before production printing.', 6.5, false, '#334155', H);
  drawCalibrationRuler(ops, 90, 74, H);

  const slot = proofSpec.panelSlots[evalRes.format] || proofSpec.panelSlots['standard-box'];
  const panelX = (W - slot.widthPt) / 2;
  const panelY = 124;
  const panelLayout = { rects: [], lines: [], circles: [], polygons: [], texts: [] };
  const maxAvailH = H - panelY - 124;
  const res = renderSelectedOtcPanel(panelLayout, evalRes, 0, 0, slot.widthPt, Math.min(slot.heightPt, maxAvailH), {
    fixedHeight: false
  });
  renderPrimitivesAt(ops, panelLayout, panelX, panelY, H, false);
  drawCropMarks(ops, panelX, panelY, res.actualW, res.actualH, H, 7, 3);

  // Compliance Metadata & Distributor Summary Block below panel
  const blockY = Math.min(panelY + res.actualH + 22, H - 104);
  const blockW = W - 72;
  const blockH = Math.max(54, H - 46 - blockY);
  drawRectPdf(ops, 36, blockY, blockW, blockH, { fill: '#FFFFFF', stroke: '#000000', strokeWidth: 0.7 }, H);

  let cy = blockY + 13;
  drawTextPdf(ops, 46, cy, 'PREPRESS & 21 CFR 201.66 CHECKLIST SUMMARY', 7.4, true, '#1E3A8A', H);
  cy += 4.5;
  drawLinePdf(ops, 46, cy, W - 46, cy, 0.45, '#94A3B8', H);
  cy += 9;

  const modeNote = evalRes.inactiveMode === 'drug-cosmetic'
    ? 'Inactive Ingredients Mode: OTC Drug + Cosmetic (21 CFR 701.3 descending predominance).'
    : `Inactive Ingredients Mode: OTC Drug Only (21 CFR 201.66(c)(8) alphabetical: ${evalRes.inactiveIsAlphabetical ? 'Verified A-Z' : 'Check order'}).`;
  drawTextPdf(ops, 46, cy, modeNote, 6.8, false, '#0F172A', H);
  cy += 11;

  const structNote = `Bullets: ${evalRes.bulletStyle === 'circle' ? 'Solid circle' : 'Solid square'} | Directions Table (d)(9): ${evalRes.useDirectionsTable ? 'Active' : 'Standard list'} | Hairlines (d)(8): (c)(5)(ii)(A)-(G) exception enforced.`;
  drawTextPdf(ops, 46, cy, structNote, 6.6, false, '#334155', H);
  cy += 11;

  const distLine = [state.brandName, state.distributorName, state.distributorAddress].filter(Boolean).join(' | ');
  if (distLine) {
    const dFit = fitWrappedText(`Manufactured / Distributed by: ${distLine}`, blockW - 20, 20, 6.8, 5.0, false, 1.15);
    dFit.lines.forEach((ln, i) => drawTextPdf(ops, 46, cy + i * dFit.lh, ln, dFit.fs, false, '#0F172A', H));
  }

  drawLinePdf(ops, 36, H - 36, W - 36, H - 36, 0.5, '#94A3B8', H);
  drawTextPdf(ops, W / 2, H - 23, evalRes.disclaimer, 6.6, false, '#334155', H, 'center');
  return assemblePdfDocument([{ w: W, h: H, ops }]);
}

export function buildAveryBatchPdf(items, templateSpec, disclaimer) {
  const W = templateSpec.pageWidthPt;
  const H = templateSpec.pageHeightPt;
  const perPage = templateSpec.perPage;
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const pages = [];

  for (let p = 0; p < totalPages; p += 1) {
    const ops = [];
    const slice = items.slice(p * perPage, (p + 1) * perPage);
    drawTextPdf(ops, templateSpec.marginLeftPt, 20, `DrugLabel Local - ${templateSpec.name} | Print 100% Actual Size | Page ${p + 1}/${totalPages}`, 7.0, true, '#334155', H);
    drawTextPdf(ops, W - templateSpec.marginLeftPt, 20, `Labels ${p * perPage + 1}-${p * perPage + slice.length} of ${items.length}`, 6.8, false, '#475569', H, 'right');

    slice.forEach((item, idx) => {
      const col = idx % templateSpec.cols;
      const row = Math.floor(idx / templateSpec.cols);
      const x = templateSpec.marginLeftPt + col * templateSpec.hPitchPt;
      const y = templateSpec.marginTopPt + row * templateSpec.vPitchPt;
      const layout = computePackagedLabelLayout(item.state, item.evalRes, {
        widthPt: templateSpec.labelWidthPt,
        heightPt: templateSpec.labelHeightPt,
        includeDisclaimer: false
      });
      renderPrimitivesAt(ops, layout, x, y, H, true);
    });

    drawTextPdf(ops, W / 2, H - 14, disclaimer, 6.0, false, '#334155', H, 'center');
    pages.push({ w: W, h: H, ops });
  }
  return assemblePdfDocument(pages);
}

export function buildThermal4x6BatchPdf(items, thermalSpec) {
  const W = thermalSpec.pageWidthPt;
  const H = thermalSpec.pageHeightPt;
  const m = thermalSpec.quietMarginPt;
  const pages = [];
  for (const item of items) {
    const res = computePackagedLabelPages(item.state, item.evalRes, {
      widthPt: thermalSpec.labelWidthPt,
      heightPt: thermalSpec.labelHeightPt,
      includeDisclaimer: true,
      allowTwoPanelSplitPages: true
    });
    for (const layout of res.pages) {
      const ops = [];
      renderPrimitivesAt(ops, layout, m, m, H, true);
      pages.push({ w: W, h: H, ops });
    }
  }
  return assemblePdfDocument(pages);
}
