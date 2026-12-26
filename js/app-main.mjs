// Single OTC Drug Facts Label Workbench (/) — 100% client-side, zero network calls
import { FDA_OTC_RULES, US_TEMPLATES, US_PRESETS } from './data-bundle.mjs';
import { evaluateOtcLabel, sortInactiveAlphabetical } from './otc-engine.mjs';
import { computeStandalonePanelLayout, computePackagedLabelPages } from './label-layout.mjs';
import { renderLayoutToSvg } from './label-svg-renderer.mjs';
import { buildUsLetterProofPdf, buildThermal4x6BatchPdf } from './pdf-generator.mjs';
import {
  downloadSvgFile, downloadPng300Dpi, downloadPdfBytes, downloadJsonFile,
  parseImportedDrugJson, sanitizeFilename
} from './export-utils.mjs';
import {
  renderActiveRows, renderDirectionRows, writeStateToInputs, readInputsIntoState, WARNING_FIELD_MAP
} from './app-main-form.mjs';

let state = structuredClone(US_PRESETS.presets[0].state);
let activePresetId = US_PRESETS.presets[0].id;
let lastEval = null;
let lastLayout = null;
let lastSvg = '';

function escHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function setStatus(msg, level = 'info') {
  const el = document.getElementById('statusBanner');
  if (!el) return;
  el.textContent = msg;
  el.className = level === 'danger' ? 'status-line danger-banner' : level === 'warn' ? 'status-line warn-banner' : 'status-line';
}

function syncOptionChips() {
  document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('active', b.dataset.preset === activePresetId));
  document.querySelectorAll('[data-format]').forEach((b) => b.classList.toggle('active', b.dataset.format === state.format));
  document.querySelectorAll('[data-bullet]').forEach((b) => b.classList.toggle('active', b.dataset.bullet === state.bulletStyle));
  document.querySelectorAll('[data-inactive-mode]').forEach((b) => b.classList.toggle('active', b.dataset.inactiveMode === state.inactiveMode));
  const modRow = document.getElementById('modifiedOptionsRow');
  if (modRow) modRow.style.display = state.format === 'modified-small' ? 'flex' : 'none';
}

function setExportsDisabled(disabled) {
  ['btnExportSvg', 'btnExportPng', 'btnExportLetterPdf', 'btnExportThermalPdf', 'btnExportJson'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = Boolean(disabled);
  });
}

function renderAll() {
  syncOptionChips();
  lastEval = evaluateOtcLabel(state, FDA_OTC_RULES);
  const stage = document.getElementById('svgPreviewStage');
  const badge = document.getElementById('complianceBadge');
  const alertsEl = document.getElementById('complianceAlerts');
  const dirBadge = document.getElementById('directionsModeBadge');
  const activeBadge = document.getElementById('activeOrderBadge');

  if (dirBadge) {
    dirBadge.textContent = lastEval.useDirectionsTable ? '2-Column Table Active ((d)(9))' : 'Standard List (<3 rows)';
    dirBadge.className = lastEval.useDirectionsTable ? 'badge ok' : 'badge neutral';
  }
  if (activeBadge) {
    activeBadge.textContent = lastEval.activeWasUnsorted ? 'Auto-Sorted A-Z ((d)(6))' : 'A-Z Order Verified';
    activeBadge.className = lastEval.activeWasUnsorted ? 'badge warn' : 'badge ok';
  }

  if (lastEval.blocked) {
    lastLayout = null;
    lastSvg = '';
    setExportsDisabled(true);
    if (badge) { badge.textContent = 'BLOCKED'; badge.className = 'badge danger'; }
    if (stage) {
      stage.innerHTML = `<div class="blocked-stage" role="alert"><strong>EXPORT BLOCKED — Stale Label Preview Cleared</strong><p>${escHtml(lastEval.errors[0])}</p></div>`;
    }
    setStatus(`BLOCKED: ${lastEval.errors.length} validation error(s). Fix highlighted issues or Import JSON Backup to recover.`, 'danger');
  } else {
    lastLayout = computeStandalonePanelLayout(lastEval);
    lastSvg = renderLayoutToSvg(lastLayout, { ariaLabel: `${state.productName} Drug Facts Label` });
    setExportsDisabled(false);
    const thermalSpec = US_TEMPLATES.templates.find((t) => t.id === 'thermal-4x6');
    const thermalCheck = thermalSpec ? computePackagedLabelPages(state, lastEval, {
      widthPt: thermalSpec.labelWidthPt, heightPt: thermalSpec.labelHeightPt, includeDisclaimer: true, allowTwoPanelSplitPages: true
    }) : null;
    const thermalOverflow = Boolean(thermalCheck && thermalCheck.overflowed);
    const btnThermal = document.getElementById('btnExportThermalPdf');
    if (btnThermal) btnThermal.disabled = thermalOverflow;
    if (thermalOverflow) {
      lastLayout.overflowWarnings.push(`4"x6" Thermal Roll blocked: panel (${Math.round(thermalCheck.panelNeededH)}pt at 21 CFR 201.66 min font floor) exceeds ${Math.round(thermalCheck.panelAvailH)}pt printable slot. Use US Letter Proof PDF or Two-Panel format.`);
    }
    if (stage) stage.innerHTML = lastSvg;
    const allWarns = [...lastEval.warnings, ...lastLayout.overflowWarnings];
    if (badge) {
      badge.textContent = allWarns.length > 0 ? `${allWarns.length} Warning(s)` : 'READY · 21 CFR 201.66';
      badge.className = allWarns.length > 0 ? 'badge warn' : 'badge ok';
    }
    if (allWarns.length > 0) {
      setStatus(`Preview ready with ${allWarns.length} compliance/layout notice(s). Zero text truncated.`, 'warn');
    } else {
      setStatus(`Ready: ${state.productName} (${lastEval.formatSpec.name}). All exports 100% client-side.`, 'info');
    }
  }

  if (alertsEl) {
    const items = [
      ...lastEval.errors.map((e) => `<li class="alert-danger"><strong>BLOCKED:</strong> ${escHtml(e)}</li>`),
      ...lastEval.warnings.map((w) => `<li class="alert-warn"><strong>CHECK:</strong> ${escHtml(w)}</li>`),
      ...(lastLayout ? lastLayout.overflowWarnings.map((o) => `<li class="alert-warn"><strong>LAYOUT:</strong> ${escHtml(o)}</li>`) : []),
      ...lastEval.notices.map((n) => `<li class="alert-info">${escHtml(n)}</li>`)
    ];
    alertsEl.innerHTML = items.length > 0 ? items.join('') : '<li class="alert-info">All 21 CFR 201.66 structure checks passed.</li>';
  }
}

function loadPreset(presetId) {
  const found = US_PRESETS.presets.find((p) => p.id === presetId);
  if (!found) return;
  activePresetId = found.id;
  state = structuredClone(found.state);
  writeStateToInputs(state);
  renderActiveRows(document.getElementById('activeRowsHost'), state.activeIngredients, renderAll);
  renderDirectionRows(document.getElementById('directionRowsHost'), state.directions, renderAll);
  renderAll();
}

function init() {
  const presetHost = document.getElementById('presetChips');
  if (presetHost) {
    presetHost.innerHTML = US_PRESETS.presets.map((p) =>
      `<button type="button" class="chip" data-preset="${p.id}">${escHtml(p.label)}</button>`
    ).join('');
    presetHost.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });
  }

  document.querySelectorAll('[data-format]').forEach((b) => b.addEventListener('click', () => { state.format = b.dataset.format; renderAll(); }));
  document.querySelectorAll('[data-bullet]').forEach((b) => b.addEventListener('click', () => { state.bulletStyle = b.dataset.bullet; renderAll(); }));
  document.querySelectorAll('[data-inactive-mode]').forEach((b) => b.addEventListener('click', () => { state.inactiveMode = b.dataset.inactiveMode; renderAll(); }));

  const directIds = [
    'productName', 'netWeight', 'usesInput', 'otherInfoInput', 'inactiveInput',
    'questionsHeading', 'questionsPhone', 'questionsHours', 'brandName',
    'distributorName', 'distributorAddress', 'borderlessContrast',
    ...WARNING_FIELD_MAP.map(([id]) => id)
  ];
  directIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => { readInputsIntoState(state); renderAll(); });
  });

  document.getElementById('btnAddActive')?.addEventListener('click', () => {
    state.activeIngredients.push({ name: '', strength: '', purpose: '' });
    renderActiveRows(document.getElementById('activeRowsHost'), state.activeIngredients, renderAll);
    renderAll();
  });
  document.getElementById('btnAddDirection')?.addEventListener('click', () => {
    state.directions.push({ ageGroup: '', instruction: '' });
    renderDirectionRows(document.getElementById('directionRowsHost'), state.directions, renderAll);
    renderAll();
  });
  document.getElementById('btnSortInactiveAlpha')?.addEventListener('click', () => {
    state.inactiveIngredients = sortInactiveAlphabetical(state.inactiveIngredients);
    const el = document.getElementById('inactiveInput');
    if (el) el.value = state.inactiveIngredients;
    renderAll();
  });

  document.getElementById('btnExportSvg')?.addEventListener('click', () => {
    if (lastEval?.blocked || !lastSvg) return;
    downloadSvgFile(lastSvg, `${sanitizeFilename(state.productName)}-drug-facts.svg`);
  });
  document.getElementById('btnExportPng')?.addEventListener('click', async () => {
    if (lastEval?.blocked || !lastSvg || !lastLayout) return;
    try {
      const res = await downloadPng300Dpi(lastSvg, lastLayout.box.w, lastLayout.box.h, `${sanitizeFilename(state.productName)}-300dpi.png`);
      setStatus(`Exported 300 DPI PNG (${res.width}x${res.height} px) locally.`, 'info');
    } catch (err) {
      setStatus(`PNG export error: ${err.message}`, 'danger');
    }
  });
  document.getElementById('btnExportLetterPdf')?.addEventListener('click', () => {
    if (lastEval?.blocked) return;
    const bytes = buildUsLetterProofPdf(state, lastEval, US_TEMPLATES.usLetterProof);
    downloadPdfBytes(bytes, `${sanitizeFilename(state.productName)}-us-letter-proof.pdf`);
  });
  document.getElementById('btnExportThermalPdf')?.addEventListener('click', () => {
    if (lastEval?.blocked) return;
    const thermal = US_TEMPLATES.templates.find((t) => t.id === 'thermal-4x6');
    const bytes = buildThermal4x6BatchPdf([{ state, evalRes: lastEval }], thermal);
    downloadPdfBytes(bytes, `${sanitizeFilename(state.productName)}-4x6-thermal.pdf`);
  });
  document.getElementById('btnExportJson')?.addEventListener('click', () => {
    if (lastEval?.blocked) return;
    downloadJsonFile({ format: 'druglabel-local-v1', exportedAt: new Date().toISOString(), state }, `${sanitizeFilename(state.productName)}-backup.json`);
  });
  document.getElementById('importJsonInput')?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const parsed = parseImportedDrugJson(await file.text(), FDA_OTC_RULES, US_TEMPLATES);
      activePresetId = '';
      state = parsed.state;
      writeStateToInputs(state);
      renderActiveRows(document.getElementById('activeRowsHost'), state.activeIngredients, renderAll);
      renderDirectionRows(document.getElementById('directionRowsHost'), state.directions, renderAll);
      renderAll();
      setStatus(`Imported JSON backup "${file.name}" locally.`, 'info');
    } catch (err) {
      setStatus(err.message, 'danger');
    }
  });

  loadPreset(US_PRESETS.presets[0].id);
}

init();
