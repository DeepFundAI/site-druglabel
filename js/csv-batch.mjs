// Offline 100-row CSV parser, formula-injection-safe template builder & dynamic shared-header merger
import {
  createBlankState,
  evaluateOtcLabel,
  FIELD_LIMITS,
  VALID_FORMATS,
  VALID_INACTIVE_MODES,
  isValidPhone
} from './otc-engine.mjs';

export const FREE_CSV_ROW_LIMIT = 100;

export const CSV_COLUMNS = [
  'product_name', 'net_weight', 'format', 'inactive_mode', 'active_ingredients',
  'uses', 'route_warning', 'special_alert_type', 'special_alert_text',
  'do_not_use', 'when_using', 'stop_use', 'keep_out_children',
  'directions', 'other_info', 'inactive_ingredients'
];

function escapeCsvCellFormulaSafe(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildBlankCsvTemplate() {
  const sample = [
    'SPF 30 Mineral Sunscreen Lotion', '3.4 fl oz (100 mL)', 'standard-box', 'drug-cosmetic',
    'Zinc oxide|20%|Sunscreen', 'helps prevent sunburn', 'For external use only', '', '',
    'on damaged or broken skin', 'keep out of eyes', 'rash occurs',
    'If swallowed, get medical help or contact a Poison Control Center right away.',
    'General|apply liberally 15 minutes before sun exposure;Reapply|reapply every 2 hours',
    'Store at 20°C to 25°C.', 'water, caprylic/capric triglyceride, glycerin, tocopherol'
  ];
  return [CSV_COLUMNS.join(','), sample.map(escapeCsvCellFormulaSafe).join(','), ''].join('\n');
}

export function parseCsvMatrix(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; }
        else inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c || '').trim() !== ''));
}

function parseActiveSpec(raw) {
  return String(raw || '').split(';').map((s) => s.trim()).filter(Boolean).map((seg) => {
    const parts = seg.split('|').map((p) => p.trim());
    return { name: parts[0] || '', strength: parts[1] || '', purpose: parts[2] || '' };
  });
}

function parseDirectionsSpec(raw) {
  return String(raw || '').split(';').map((s) => s.trim()).filter(Boolean).map((seg) => {
    const idx = seg.indexOf('|');
    if (idx >= 0) return { ageGroup: seg.substring(0, idx).trim(), instruction: seg.substring(idx + 1).trim() };
    return { ageGroup: '', instruction: seg };
  });
}

export function validateSharedHeader(sharedHeader = {}) {
  const errors = [];
  const checks = [
    ['Brand Name', sharedHeader.brandName, FIELD_LIMITS.brandName],
    ['Distributor Name', sharedHeader.distributorName, FIELD_LIMITS.distributorName],
    ['Distributor Address', sharedHeader.distributorAddress, FIELD_LIMITS.distributorAddress],
    ['Questions Phone', sharedHeader.questionsPhone, FIELD_LIMITS.questionsPhone],
    ['Questions Hours', sharedHeader.questionsHours, FIELD_LIMITS.questionsHours]
  ];
  for (const [label, val, limit] of checks) {
    const str = String(val ?? '').trim();
    if (str.length > limit) {
      errors.push(`Shared ${label} exceeds maximum ${limit} characters (got ${str.length}).`);
    }
  }
  const phone = String(sharedHeader.questionsPhone ?? '').trim();
  if (phone && !isValidPhone(phone)) {
    errors.push('Shared Questions Phone is invalid (7-15 digits using numbers, spaces, +, -, or parentheses).');
  }
  return errors;
}

export function parseOtcCsvBatch(rawCsv, rulesDict, sharedHeader = {}) {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length < 2) {
    return { ok: false, blocked: true, headerErrors: [], fatalError: 'CSV must contain a header row and at least 1 product row.', rows: [] };
  }
  const headers = matrix[0].map((h) => String(h || '').trim().toLowerCase());
  if (!headers.includes('product_name') || !headers.includes('active_ingredients')) {
    return { ok: false, blocked: true, headerErrors: [], fatalError: 'Missing required CSV headers: product_name and active_ingredients.', rows: [] };
  }

  const [, ...dataRows] = matrix;
  if (dataRows.length > FREE_CSV_ROW_LIMIT) {
    return {
      ok: false, blocked: true, headerErrors: [],
      fatalError: `CSV has ${dataRows.length} rows, exceeding the ${FREE_CSV_ROW_LIMIT}-row free local batch limit. Split file and re-parse.`,
      rows: []
    };
  }

  const validAlertKeys = new Set(rulesDict.warningSubheadings.filter((w) => w.id.startsWith('alert_')).map((w) => w.id));
  const parsedRows = dataRows.map((cols, idx) => {
    const get = (key) => {
      const cIdx = headers.indexOf(key);
      return cIdx >= 0 ? String(cols[cIdx] ?? '').trim() : '';
    };
    const base = createBlankState();
    const rawFmt = get('format') || 'standard-box';
    const rawMode = get('inactive_mode') || 'drug-only';
    const rowWarnings = [];
    const rowErrors = [];
    if (!VALID_FORMATS.includes(rawFmt)) rowErrors.push(`Invalid format "${rawFmt}" (use standard-box, modified-small, or two-panel).`);
    if (!VALID_INACTIVE_MODES.includes(rawMode)) rowErrors.push(`Invalid inactive_mode "${rawMode}" (use drug-only or drug-cosmetic).`);

    const alertType = get('special_alert_type');
    const alertText = get('special_alert_text');
    if (alertType && !validAlertKeys.has(alertType)) {
      rowErrors.push(`Unknown special_alert_type "${alertType}".`);
    }
    if (Boolean(alertType) !== Boolean(alertText)) {
      rowErrors.push(
        alertType
          ? `special_alert_type "${alertType}" requires non-empty special_alert_text (paired OTC safety warning required).`
          : 'special_alert_text is provided without special_alert_type (paired OTC safety warning required).'
      );
    }

    const warnings = { ...base.warnings };
    warnings.route = get('route_warning');
    if (alertType && validAlertKeys.has(alertType) && alertText) warnings[alertType] = alertText;
    warnings.do_not_use = get('do_not_use');
    warnings.when_using = get('when_using');
    warnings.stop_use = get('stop_use');
    warnings.keep_out_children = get('keep_out_children');

    const state = {
      ...base,
      productName: get('product_name'),
      netWeight: get('net_weight'),
      format: VALID_FORMATS.includes(rawFmt) ? rawFmt : 'standard-box',
      inactiveMode: VALID_INACTIVE_MODES.includes(rawMode) ? rawMode : 'drug-only',
      activeIngredients: parseActiveSpec(get('active_ingredients')),
      uses: get('uses').split(';').map((s) => s.trim()).filter(Boolean),
      warnings,
      directions: parseDirectionsSpec(get('directions')),
      otherInfo: get('other_info'),
      inactiveIngredients: get('inactive_ingredients'),
      brandName: String(sharedHeader.brandName ?? '').trim(),
      distributorName: String(sharedHeader.distributorName ?? '').trim(),
      distributorAddress: String(sharedHeader.distributorAddress ?? '').trim(),
      questionsPhone: String(sharedHeader.questionsPhone ?? '').trim(),
      questionsHours: String(sharedHeader.questionsHours ?? '').trim()
    };

    const evalRes = evaluateOtcLabel(state, rulesDict);
    const csvRowErrors = [...rowErrors];
    const allErrors = [...csvRowErrors, ...evalRes.errors];
    return {
      rowNumber: idx + 2,
      state,
      csvRowErrors,
      evalRes: { ...evalRes, errors: allErrors, ok: allErrors.length === 0, blocked: allErrors.length > 0 },
      rowWarnings: [...rowWarnings, ...evalRes.warnings]
    };
  });

  const headerErrors = validateSharedHeader(sharedHeader);
  const blockedCount = parsedRows.filter((r) => r.evalRes.blocked).length;
  return {
    ok: headerErrors.length === 0 && blockedCount === 0,
    blocked: headerErrors.length > 0 || blockedCount > 0,
    headerErrors,
    fatalError: '',
    blockedCount,
    rows: parsedRows
  };
}

export function applySharedHeaderToBatch(parsedBatch, rulesDict, sharedHeader) {
  if (!parsedBatch || !Array.isArray(parsedBatch.rows) || parsedBatch.rows.length === 0) return parsedBatch;
  const headerErrors = validateSharedHeader(sharedHeader);
  const updatedRows = parsedBatch.rows.map((r) => {
    const mergedState = {
      ...r.state,
      brandName: String(sharedHeader.brandName ?? '').trim(),
      distributorName: String(sharedHeader.distributorName ?? '').trim(),
      distributorAddress: String(sharedHeader.distributorAddress ?? '').trim(),
      questionsPhone: String(sharedHeader.questionsPhone ?? '').trim(),
      questionsHours: String(sharedHeader.questionsHours ?? '').trim()
    };
    const evalRes = evaluateOtcLabel(mergedState, rulesDict);
    const csvRowErrors = Array.isArray(r.csvRowErrors) ? r.csvRowErrors : [];
    const allErrors = [...csvRowErrors, ...evalRes.errors];
    const mergedEval = {
      ...evalRes,
      errors: allErrors,
      ok: allErrors.length === 0,
      blocked: allErrors.length > 0
    };
    return { ...r, state: mergedState, csvRowErrors, evalRes: mergedEval };
  });
  const blockedCount = updatedRows.filter((r) => r.evalRes.blocked).length;
  return {
    ...parsedBatch,
    headerErrors,
    blockedCount,
    ok: headerErrors.length === 0 && blockedCount === 0,
    blocked: headerErrors.length > 0 || blockedCount > 0,
    rows: updatedRows
  };
}
