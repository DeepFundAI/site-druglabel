// Offline 100-Row Batch CSV Studio (/batch-csv/) — Per-Template Overflow Guard + Dynamic Shared Header + Dirty-State Clear
import { FDA_OTC_RULES, US_TEMPLATES, CSV_SAMPLES } from './data-bundle.mjs';
import { MANDATORY_DISCLAIMER } from './otc-engine.mjs';
import {
  buildBlankCsvTemplate,
  parseOtcCsvBatch,
  applySharedHeaderToBatch,
  FREE_CSV_ROW_LIMIT
} from './csv-batch.mjs';
import { checkBatchTemplateCompatibility } from './label-layout.mjs';
import { buildAveryBatchPdf, buildThermal4x6BatchPdf } from './pdf-generator.mjs';
import { downloadPdfBytes, downloadCsvText } from './export-utils.mjs';

let parsedBatch = null;
let templateCompat = null;
let isCsvDirty = false;
let selectedTemplateId = 'avery-5164';

const TPL_SHORT_LABELS = {
  'avery-5163': 'Avery 5163 (10-Up, 4"x2")',
  'avery-5164': 'Avery 5164 (6-Up, 4"x3.33")',
  'thermal-4x6': '4"x6" Thermal Roll (1/Page)'
};

function escHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getSharedHeader() {
  const val = (id) => document.getElementById(id)?.value ?? '';
  return {
    brandName: val('batchBrandName'),
    distributorName: val('batchDistName'),
    distributorAddress: val('batchDistAddr'),
    questionsPhone: val('batchPhone'),
    questionsHours: val('batchHours')
  };
}

function setBanner(id, msg, level = 'info') {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = level === 'danger' ? 'status-line danger-banner mt-10' : level === 'warn' ? 'status-line warn-banner mt-10' : 'status-line mt-10';
}

function refreshTemplateChips() {
  document.querySelectorAll('[data-batch-tpl]').forEach((b) => {
    const tid = b.dataset.batchTpl;
    const base = TPL_SHORT_LABELS[tid] || tid;
    const info = !isCsvDirty && templateCompat ? templateCompat[tid] : null;
    b.classList.toggle('active', tid === selectedTemplateId);
    b.classList.toggle('chip-overflow', Boolean(info && !info.compatible));
    b.classList.toggle('chip-fit', Boolean(info && info.compatible));
    if (!info) {
      b.textContent = base;
    } else if (info.compatible) {
      b.textContent = `${base} · Fits`;
    } else {
      b.textContent = `${base} · Overflow (${info.overflowRows.length})`;
    }
  });
}

function syncBatchExports() {
  const selCompat = templateCompat ? templateCompat[selectedTemplateId] : null;
  const tplBlocked = Boolean(selCompat && !selCompat.compatible);
  const canExport = Boolean(parsedBatch && !parsedBatch.blocked && !isCsvDirty && parsedBatch.rows.length > 0 && !tplBlocked);
  const btnPdf = document.getElementById('btnExportBatchPdf');
  if (btnPdf) btnPdf.disabled = !canExport;
  refreshTemplateChips();
}

function renderBatchTable() {
  const tbody = document.getElementById('batchPreviewBody');
  const badge = document.getElementById('batchQueueBadge');
  if (!tbody) return;

  // Guardrail (P2-4): Dirty CSV text immediately clears/masks stale preview rows & locks export until re-parsed
  if (isCsvDirty) {
    templateCompat = null;
    setBanner('batchStatusBanner', 'CSV text modified — stale preview cleared. Click "Parse CSV Queue" to revalidate and unlock PDF export.', 'warn');
    setBanner('batchTemplateNotice', 'CSV edited — click "Parse CSV Queue" to re-check Avery 5163 / 5164 / 4"x6" Thermal physical fit.', 'warn');
    if (badge) { badge.textContent = 'DIRTY · RE-PARSE'; badge.className = 'badge warn'; }
    tbody.innerHTML = '<tr><td colspan="6"><div class="blocked-stage warn-stage" role="status"><strong>Stale Preview Cleared — CSV Text Modified</strong><p>Old parsed rows are hidden until you click "Parse CSV Queue" to revalidate rows and template fit.</p></div></td></tr>';
    syncBatchExports();
    return;
  }

  if (!parsedBatch || parsedBatch.fatalError) {
    templateCompat = null;
    tbody.innerHTML = `<tr><td colspan="6">${escHtml(parsedBatch?.fatalError || 'Click "Parse CSV Queue" to validate rows locally.')}</td></tr>`;
    setBanner('batchTemplateNotice', 'Fix CSV errors and re-parse to check physical template fit.', 'danger');
    if (badge) { badge.textContent = 'BLOCKED'; badge.className = 'badge danger'; }
    syncBatchExports();
    return;
  }

  templateCompat = checkBatchTemplateCompatibility(parsedBatch.rows, US_TEMPLATES.templates);
  const selCompat = templateCompat[selectedTemplateId];
  const overflowByRow = new Map((selCompat?.overflowRows || []).map((o) => [o.rowNumber, o]));

  if (parsedBatch.headerErrors.length > 0) {
    setBanner('batchStatusBanner', `BLOCKED (Shared Header): ${parsedBatch.headerErrors.join(' | ')}`, 'danger');
    setBanner('batchTemplateNotice', 'Resolve shared header validation error before exporting batch PDF.', 'danger');
    if (badge) { badge.textContent = 'HEADER BLOCKED'; badge.className = 'badge danger'; }
  } else if (parsedBatch.blocked) {
    setBanner('batchStatusBanner', `BLOCKED: ${parsedBatch.blockedCount} of ${parsedBatch.rows.length} CSV row(s) have validation errors. Fix CSV and re-parse.`, 'danger');
    setBanner('batchTemplateNotice', 'Fix blocked CSV rows before exporting batch PDF.', 'danger');
    if (badge) { badge.textContent = `${parsedBatch.blockedCount} BLOCKED`; badge.className = 'badge danger'; }
  } else if (selCompat && !selCompat.compatible) {
    const rowNums = selCompat.overflowRows.map((o) => `#${o.rowNumber}`).join(', ');
    const first = selCompat.overflowRows[0];
    const recText = selCompat.recommendedNames.length > 0
      ? `Switch to a larger compatible stock: ${selCompat.recommendedNames.join(' or ')}.`
      : 'Shorten text or use single-label US Letter Proof / Two-Panel format.';
    setBanner('batchStatusBanner', `TEMPLATE BLOCKED (${selCompat.templateName}): ${selCompat.overflowRows.length} row(s) exceed physical label height.`, 'danger');
    setBanner(
      'batchTemplateNotice',
      `EXPORT HARD-BLOCKED for ${selCompat.templateName} (${selCompat.labelWidthPt}x${selCompat.labelHeightPt}pt): Row(s) ${rowNums} overflow printable height (e.g. Row #${first.rowNumber} "${first.productName}" needs ${Math.round(first.neededH)}pt vs ${Math.round(first.availH)}pt available, preventing Dist. by overlap). ${recText}`,
      'danger'
    );
    if (badge) { badge.textContent = 'TEMPLATE BLOCKED'; badge.className = 'badge danger'; }
  } else {
    const tpl = US_TEMPLATES.templates.find((t) => t.id === selectedTemplateId);
    const pages = selCompat?.totalPages || Math.max(1, Math.ceil(parsedBatch.rows.length / (tpl?.perPage || 1)));
    setBanner('batchStatusBanner', `Ready: ${parsedBatch.rows.length} OTC label(s) validated for ${tpl?.name} (${pages} page${pages > 1 ? 's' : ''}).`, 'info');
    setBanner('batchTemplateNotice', `Template Fit Verified: All ${parsedBatch.rows.length} SKU(s) fit cleanly inside ${tpl?.name} (${tpl?.labelWidthPt}x${tpl?.labelHeightPt}pt) with zero frame overflow or Dist. by collision.`, 'info');
    if (badge) { badge.textContent = `${parsedBatch.rows.length} READY`; badge.className = 'badge ok'; }
  }

  tbody.innerHTML = parsedBatch.rows.map((r) => {
    const ov = overflowByRow.get(r.rowNumber);
    const statusHtml = r.evalRes.blocked
      ? `<span class="badge danger">BLOCKED</span><div class="muted-txt">${escHtml(r.evalRes.errors[0])}</div>`
      : ov
        ? `<span class="badge danger">OVERFLOW</span><div class="muted-txt">Needs ${Math.round(ov.neededH)}pt &gt; ${Math.round(ov.availH)}pt slot</div>`
        : r.evalRes.warnings.length > 0
          ? `<span class="badge warn">WARN</span><div class="muted-txt">${escHtml(r.evalRes.warnings[0])}</div>`
          : '<span class="badge ok">READY</span>';
    const actText = r.evalRes.sortedActives.map((a) => `${a.name} ${a.strength}`).join(', ');
    return `
      <tr>
        <td>${r.rowNumber}</td>
        <td><strong>${escHtml(r.state.productName)}</strong><div class="muted-txt">${escHtml(r.state.netWeight)}</div></td>
        <td>${escHtml(actText || '—')}</td>
        <td><span class="inline-code">${escHtml(r.state.format)}</span></td>
        <td>${r.evalRes.useDirectionsTable ? '<span class="badge ok">Table (d)(9)</span>' : `${r.evalRes.cleanDirs.length} step(s)`}</td>
        <td>${statusHtml}</td>
      </tr>
    `;
  }).join('');
  syncBatchExports();
}

function runParseCsv() {
  const raw = document.getElementById('csvTextarea')?.value || '';
  parsedBatch = parseOtcCsvBatch(raw, FDA_OTC_RULES, getSharedHeader());
  isCsvDirty = false;
  if (parsedBatch.fatalError) {
    setBanner('batchStatusBanner', `BLOCKED: ${parsedBatch.fatalError}`, 'danger');
  }
  renderBatchTable();
}

function init() {
  const sampleHost = document.getElementById('csvSampleChips');
  if (sampleHost) {
    sampleHost.innerHTML = CSV_SAMPLES.samples.map((s) =>
      `<button type="button" class="chip" data-csv-sample="${s.id}">${escHtml(s.name)}</button>`
    ).join('');
    sampleHost.querySelectorAll('[data-csv-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = CSV_SAMPLES.samples.find((s) => s.id === btn.dataset.csvSample);
        if (!found) return;
        const box = document.getElementById('csvTextarea');
        if (box) box.value = found.csv;
        selectedTemplateId = found.templateId;
        runParseCsv();
      });
    });
  }

  document.querySelectorAll('[data-batch-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTemplateId = btn.dataset.batchTpl;
      renderBatchTable();
    });
  });

  // Guardrail: Editing CSV textarea immediately marks dirty, clears stale preview & locks PDF export until re-parsed
  document.getElementById('csvTextarea')?.addEventListener('input', () => {
    isCsvDirty = true;
    renderBatchTable();
  });

  // Guardrail: Editing shared Brand / Distributor / Questions header NEVER clears parsed queue when clean
  ['batchBrandName', 'batchDistName', 'batchDistAddr', 'batchPhone', 'batchHours'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      if (parsedBatch && !parsedBatch.fatalError) {
        parsedBatch = applySharedHeaderToBatch(parsedBatch, FDA_OTC_RULES, getSharedHeader());
        renderBatchTable();
      }
    });
  });

  document.getElementById('btnParseCsv')?.addEventListener('click', runParseCsv);

  document.getElementById('btnDownloadTemplate')?.addEventListener('click', () => {
    downloadCsvText(buildBlankCsvTemplate(), 'druglabel-local-otc-template.csv');
  });

  document.getElementById('csvFileInput')?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (file.size > 512000) {
      setBanner('batchStatusBanner', `BLOCKED: CSV file exceeds 500 KB (${FREE_CSV_ROW_LIMIT}-row limit).`, 'danger');
      return;
    }
    const box = document.getElementById('csvTextarea');
    if (box) box.value = await file.text();
    runParseCsv();
  });

  document.getElementById('btnExportBatchPdf')?.addEventListener('click', () => {
    const selCompat = templateCompat ? templateCompat[selectedTemplateId] : null;
    if (!parsedBatch || parsedBatch.blocked || isCsvDirty || !selCompat || !selCompat.compatible) return;
    const tpl = US_TEMPLATES.templates.find((t) => t.id === selectedTemplateId) || US_TEMPLATES.templates[1];
    const items = parsedBatch.rows.map((r) => ({ state: r.state, evalRes: r.evalRes }));
    const bytes = tpl.id === 'thermal-4x6'
      ? buildThermal4x6BatchPdf(items, tpl)
      : buildAveryBatchPdf(items, tpl, MANDATORY_DISCLAIMER);
    downloadPdfBytes(bytes, `druglabel-batch-${tpl.id}-${items.length}skus.pdf`);
  });

  const first = CSV_SAMPLES.samples[0];
  const box = document.getElementById('csvTextarea');
  if (box && first) box.value = first.csv;
  selectedTemplateId = first?.templateId || 'avery-5164';
  runParseCsv();
}

init();
