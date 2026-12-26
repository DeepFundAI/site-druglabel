// Pure client-side export & strict whitelist JSON import helpers (zero network calls, zero silent truncation)
import {
  createBlankState,
  FIELD_LIMITS,
  VALID_FORMATS,
  VALID_INACTIVE_MODES,
  VALID_BULLET_STYLES,
  VALID_QUESTIONS_HEADINGS
} from './otc-engine.mjs';

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadSvgFile(svgString, filename) {
  triggerBlobDownload(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }), filename);
}

export function downloadPdfBytes(pdfBytes, filename) {
  triggerBlobDownload(new Blob([pdfBytes], { type: 'application/pdf' }), filename);
}

export function downloadCsvText(csvString, filename) {
  triggerBlobDownload(new Blob([csvString], { type: 'text/csv;charset=utf-8' }), filename);
}

export function downloadJsonFile(dataObj, filename) {
  triggerBlobDownload(new Blob([JSON.stringify(dataObj, null, 2) + '\n'], { type: 'application/json;charset=utf-8' }), filename);
}

export function downloadPng300Dpi(svgString, widthPt, heightPt, filename) {
  return new Promise((resolve, reject) => {
    const pxPerPt = 300 / 72;
    const targetW = Math.max(480, Math.round(widthPt * pxPerPt));
    const targetH = Math.max(300, Math.round(heightPt * pxPerPt));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('PNG_ENCODE_FAILED'));
        triggerBlobDownload(blob, filename);
        resolve({ width: targetW, height: targetH, dpi: 300 });
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('SVG_IMAGE_DECODE_FAILED'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
  });
}

export function sanitizeFilename(name, fallback = 'druglabel') {
  const cleaned = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const parts = cleaned.split('-').filter(Boolean);
  let out = '';
  for (const p of parts) {
    if (out.length + p.length + 1 > 44) break;
    out = out ? `${out}-${p}` : p;
  }
  return out || fallback;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function checkStr(val, fieldName, maxLen) {
  if (val !== undefined && typeof val !== 'string') {
    throw new Error(`Import rejected: ${fieldName} must be a string.`);
  }
  const s = (val || '').trim();
  if (s.length > maxLen) {
    throw new Error(`Import rejected: ${fieldName} exceeds maximum ${maxLen} characters (got ${s.length}).`);
  }
  return s;
}

export function parseImportedDrugJson(text, rulesDict, templatesDict) {
  if (typeof text !== 'string' || text.length > 200000) {
    throw new Error('File exceeds 200 KB limit or is invalid. Current label preserved.');
  }
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('Malformed JSON syntax. Current label preserved.');
  }
  if (!isPlainObject(obj) || obj.format !== 'druglabel-local-v1' || !isPlainObject(obj.state)) {
    throw new Error('Unrecognized file format. Import a JSON backup exported by DrugLabel Local.');
  }

  const s = obj.state;
  const blank = createBlankState();
  const validTemplates = new Set(templatesDict.templates.map((t) => t.id));
  const validWarnKeys = new Set(rulesDict.warningSubheadings.map((w) => w.id));

  if (typeof s.productName !== 'string') throw new Error('Import rejected: productName must be a string.');
  const format = s.format === undefined ? 'standard-box' : s.format;
  if (!VALID_FORMATS.includes(format)) throw new Error('Import rejected: invalid FDA OTC format.');
  const templateId = s.templateId === undefined ? 'avery-5164' : s.templateId;
  if (!validTemplates.has(templateId)) throw new Error('Import rejected: invalid US templateId.');
  const inactiveMode = s.inactiveMode === undefined ? 'drug-only' : s.inactiveMode;
  if (!VALID_INACTIVE_MODES.includes(inactiveMode)) throw new Error('Import rejected: invalid inactiveMode.');
  const bulletStyle = s.bulletStyle === undefined ? 'square' : s.bulletStyle;
  if (!VALID_BULLET_STYLES.includes(bulletStyle)) throw new Error('Import rejected: invalid bulletStyle.');
  const questionsHeading = s.questionsHeading === undefined ? 'Questions?' : s.questionsHeading;
  if (!VALID_QUESTIONS_HEADINGS.includes(questionsHeading)) throw new Error('Import rejected: invalid questionsHeading.');

  if (!Array.isArray(s.activeIngredients) || s.activeIngredients.length > 15) {
    throw new Error('Import rejected: activeIngredients must be an array (max 15 items).');
  }
  const activeIngredients = s.activeIngredients.map((a, idx) => {
    if (!isPlainObject(a)) throw new Error(`Import rejected: activeIngredients[${idx}] invalid.`);
    return {
      name: checkStr(a.name, `activeIngredients[${idx}].name`, FIELD_LIMITS.activeName),
      strength: checkStr(a.strength, `activeIngredients[${idx}].strength`, FIELD_LIMITS.activeStrength),
      purpose: checkStr(a.purpose, `activeIngredients[${idx}].purpose`, FIELD_LIMITS.activePurpose)
    };
  });

  if (!Array.isArray(s.uses) || s.uses.length > 20) {
    throw new Error('Import rejected: uses must be an array of strings (max 20 items).');
  }
  const uses = s.uses.map((u, idx) => checkStr(u, `uses[${idx}]`, FIELD_LIMITS.useItem));

  const warnings = { ...blank.warnings };
  if (s.warnings !== undefined) {
    if (!isPlainObject(s.warnings)) throw new Error('Import rejected: warnings must be an object.');
    for (const [k, v] of Object.entries(s.warnings)) {
      if (!validWarnKeys.has(k)) throw new Error(`Import rejected: unknown warning key "${k}".`);
      warnings[k] = checkStr(v, `warnings.${k}`, FIELD_LIMITS.warningText);
    }
  }

  if (!Array.isArray(s.directions) || s.directions.length > 15) {
    throw new Error('Import rejected: directions must be an array (max 15 items).');
  }
  const directions = s.directions.map((d, idx) => {
    if (!isPlainObject(d)) throw new Error(`Import rejected: directions[${idx}] invalid.`);
    return {
      ageGroup: checkStr(d.ageGroup, `directions[${idx}].ageGroup`, FIELD_LIMITS.directionAge),
      instruction: checkStr(d.instruction, `directions[${idx}].instruction`, FIELD_LIMITS.directionText)
    };
  });

  return {
    format: obj.format,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    state: {
      ...blank,
      productName: checkStr(s.productName, 'productName', FIELD_LIMITS.productName),
      netWeight: checkStr(s.netWeight, 'netWeight', FIELD_LIMITS.netWeight),
      format,
      templateId,
      bulletStyle,
      borderlessContrast: Boolean(s.borderlessContrast),
      inactiveMode,
      activeIngredients,
      uses,
      warnings,
      directions,
      otherInfo: checkStr(s.otherInfo, 'otherInfo', FIELD_LIMITS.otherInfo),
      inactiveIngredients: checkStr(s.inactiveIngredients, 'inactiveIngredients', FIELD_LIMITS.inactiveIngredients),
      questionsHeading,
      questionsPhone: checkStr(s.questionsPhone, 'questionsPhone', FIELD_LIMITS.questionsPhone),
      questionsHours: checkStr(s.questionsHours, 'questionsHours', FIELD_LIMITS.questionsHours),
      brandName: checkStr(s.brandName, 'brandName', FIELD_LIMITS.brandName),
      distributorName: checkStr(s.distributorName, 'distributorName', FIELD_LIMITS.distributorName),
      distributorAddress: checkStr(s.distributorAddress, 'distributorAddress', FIELD_LIMITS.distributorAddress)
    }
  };
}
