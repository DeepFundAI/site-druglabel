// US FDA 21 CFR 201.66 OTC Drug Facts compliance engine & single-source FIELD_LIMITS (zero silent truncation)

export const MANDATORY_DISCLAIMER = 'Formatting & prepress utility only — not FDA approval, monograph review, or SPL regulatory filing advice.';

export const VALID_FORMATS = ['standard-box', 'modified-small', 'two-panel'];
export const VALID_INACTIVE_MODES = ['drug-only', 'drug-cosmetic'];
export const VALID_BULLET_STYLES = ['square', 'circle'];
export const VALID_QUESTIONS_HEADINGS = ['Questions?', 'Questions or comments?'];

export const FIELD_LIMITS = Object.freeze({
  productName: 120,
  netWeight: 50,
  activeName: 80,
  activeStrength: 50,
  activePurpose: 80,
  useItem: 280,
  warningText: 600,
  directionAge: 60,
  directionText: 320,
  otherInfo: 600,
  inactiveIngredients: 1600,
  questionsPhone: 32,
  questionsHours: 80,
  brandName: 60,
  distributorName: 90,
  distributorAddress: 140
});

export function createBlankState() {
  return {
    productName: '',
    netWeight: '',
    format: 'standard-box',
    templateId: 'avery-5164',
    bulletStyle: 'square',
    borderlessContrast: false,
    inactiveMode: 'drug-only',
    activeIngredients: [{ name: '', strength: '', purpose: '' }],
    uses: [''],
    warnings: {
      route: '', alert_reyes: '', alert_allergy: '', alert_asthma: '', alert_flammable: '',
      alert_choking: '', alert_liver: '', alert_stomach: '', alert_sore_throat: '', alert_dosage: '',
      alert_std: '', do_not_use: '', ask_doctor: '', ask_pharmacist: '', when_using: '',
      stop_use: '', other_monograph: '', pregnancy: '', keep_out_children: ''
    },
    directions: [{ ageGroup: '', instruction: '' }],
    otherInfo: '',
    inactiveIngredients: '',
    questionsHeading: 'Questions?',
    questionsPhone: '',
    questionsHours: '',
    brandName: '',
    distributorName: '',
    distributorAddress: ''
  };
}

export function splitListItems(text) {
  return String(text || '').split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
}

export function parseInactiveList(str) {
  return String(str || '').split(',').map((s) => s.trim()).filter(Boolean);
}

export function isAlphabetical(items) {
  for (let i = 1; i < items.length; i += 1) {
    if (items[i - 1].toLowerCase().localeCompare(items[i].toLowerCase(), 'en') > 0) return false;
  }
  return true;
}

export function sortInactiveAlphabetical(str) {
  return parseInactiveList(str).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), 'en')).join(', ');
}

export function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 && /^[0-9+\-().\s]+$/.test(String(phone || '').trim());
}

function checkFieldLength(errors, fieldLabel, value, limit) {
  const str = String(value ?? '').trim();
  if (str.length > limit) {
    errors.push(`${fieldLabel} exceeds maximum ${limit} characters (got ${str.length}). Shorten text; zero silent truncation.`);
  }
}

export function evaluateOtcLabel(state, rulesDict) {
  const errors = [];
  const warnings = [];
  const notices = [];

  const productName = String(state.productName ?? '').trim();
  if (!productName) errors.push('Product Name is required.');
  checkFieldLength(errors, 'Product Name', productName, FIELD_LIMITS.productName);
  checkFieldLength(errors, 'Net Weight', state.netWeight, FIELD_LIMITS.netWeight);
  checkFieldLength(errors, 'Other Information', state.otherInfo, FIELD_LIMITS.otherInfo);
  checkFieldLength(errors, 'Inactive Ingredients', state.inactiveIngredients, FIELD_LIMITS.inactiveIngredients);
  checkFieldLength(errors, 'Questions Phone', state.questionsPhone, FIELD_LIMITS.questionsPhone);
  checkFieldLength(errors, 'Questions Hours', state.questionsHours, FIELD_LIMITS.questionsHours);
  checkFieldLength(errors, 'Brand Name', state.brandName, FIELD_LIMITS.brandName);
  checkFieldLength(errors, 'Distributor Name', state.distributorName, FIELD_LIMITS.distributorName);
  checkFieldLength(errors, 'Distributor Address', state.distributorAddress, FIELD_LIMITS.distributorAddress);

  const format = VALID_FORMATS.includes(state.format) ? state.format : 'standard-box';
  const inactiveMode = VALID_INACTIVE_MODES.includes(state.inactiveMode) ? state.inactiveMode : 'drug-only';
  const bulletStyle = VALID_BULLET_STYLES.includes(state.bulletStyle) ? state.bulletStyle : 'square';

  // Active ingredients (21 CFR 201.66(c)(2)-(3), (d)(6) alphabetical sort when >1)
  const rawActives = Array.isArray(state.activeIngredients) ? state.activeIngredients : [];
  const cleanActives = [];
  rawActives.forEach((a, idx) => {
    const name = String(a?.name ?? '').trim();
    const strength = String(a?.strength ?? '').trim();
    const purpose = String(a?.purpose ?? '').trim();
    if (!name && !strength && !purpose) return;
    checkFieldLength(errors, `Active ingredient #${idx + 1} name`, name, FIELD_LIMITS.activeName);
    checkFieldLength(errors, `Active ingredient #${idx + 1} strength`, strength, FIELD_LIMITS.activeStrength);
    checkFieldLength(errors, `Active ingredient #${idx + 1} purpose`, purpose, FIELD_LIMITS.activePurpose);
    if (!name || !purpose) {
      errors.push(`Active ingredient row #${idx + 1} must include both ingredient name and Purpose.`);
    } else {
      cleanActives.push({ name, strength, purpose });
    }
  });
  if (cleanActives.length === 0) errors.push('At least one Active Ingredient with Purpose is required per 21 CFR 201.66(c)(2)-(3).');

  const activeWasUnsorted = cleanActives.length > 1 && !isAlphabetical(cleanActives.map((a) => a.name));
  const sortedActives = [...cleanActives].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), 'en'));
  if (activeWasUnsorted) {
    notices.push('Active ingredients auto-sorted A to Z per 21 CFR 201.66(d)(6).');
  }

  // Uses (21 CFR 201.66(c)(4))
  const rawUses = Array.isArray(state.uses) ? state.uses : splitListItems(state.uses);
  const cleanUses = rawUses.map((u) => String(u ?? '').trim()).filter(Boolean);
  cleanUses.forEach((u, i) => checkFieldLength(errors, `Use #${i + 1}`, u, FIELD_LIMITS.useItem));
  if (cleanUses.length === 0) errors.push('At least one Use statement is required per 21 CFR 201.66(c)(4).');

  // Warnings ordered strictly per 21 CFR 201.66(c)(5)(i)-(x) with (d)(8) hairline flags
  const warnObj = state.warnings && typeof state.warnings === 'object' ? state.warnings : {};
  const orderedWarnings = [];
  for (const spec of rulesDict.warningSubheadings) {
    const val = String(warnObj[spec.id] ?? '').trim();
    if (!val) continue;
    checkFieldLength(errors, `Warning "${spec.label}"`, val, FIELD_LIMITS.warningText);
    const items = spec.id === 'route' || spec.id.startsWith('alert_') || spec.id === 'pregnancy' || spec.id === 'keep_out_children'
      ? [val]
      : splitListItems(val);
    orderedWarnings.push({
      id: spec.id,
      citation: spec.citation,
      heading: spec.id === 'route' ? val : spec.label,
      isRouteLine: spec.id === 'route',
      isInlineBody: spec.id.startsWith('alert_') || spec.id === 'pregnancy' || spec.id === 'keep_out_children',
      noPrecedingHairline: Boolean(spec.noPrecedingHairline),
      items
    });
  }
  if (orderedWarnings.length === 0) errors.push('At least one Warnings entry is required per 21 CFR 201.66(c)(5).');

  // Directions (21 CFR 201.66(c)(6) & (d)(9) table when >= 3 rows)
  const rawDirs = Array.isArray(state.directions) ? state.directions : [];
  const cleanDirs = [];
  rawDirs.forEach((d, idx) => {
    const ageGroup = String(d?.ageGroup ?? '').trim();
    const instruction = String(d?.instruction ?? '').trim();
    if (!ageGroup && !instruction) return;
    checkFieldLength(errors, `Directions #${idx + 1} age/group`, ageGroup, FIELD_LIMITS.directionAge);
    checkFieldLength(errors, `Directions #${idx + 1} text`, instruction, FIELD_LIMITS.directionText);
    if (!instruction) errors.push(`Directions row #${idx + 1} requires instruction text.`);
    else cleanDirs.push({ ageGroup, instruction });
  });
  if (cleanDirs.length === 0) errors.push('At least one Directions entry is required per 21 CFR 201.66(c)(6).');
  const useDirectionsTable = cleanDirs.length >= (rulesDict.directionsTableMinRows || 3);
  if (useDirectionsTable) {
    notices.push(`Directions rendered as 2-column table (${cleanDirs.length} rows) per 21 CFR 201.66(d)(9).`);
  }

  // Inactive ingredients (21 CFR 201.66(c)(8) vs 21 CFR 701.3)
  const inactiveList = parseInactiveList(state.inactiveIngredients);
  if (inactiveList.length === 0) {
    warnings.push('Inactive ingredients list is blank; populate unless product has zero inactive ingredients.');
  } else if (inactiveMode === 'drug-only' && !isAlphabetical(inactiveList)) {
    warnings.push('OTC Drug Only mode (21 CFR 201.66(c)(8)): Inactive ingredients are not in strict A-Z alphabetical order. Use "Sort A-Z" or switch to OTC Drug + Cosmetic mode.');
  } else if (inactiveMode === 'drug-cosmetic') {
    notices.push('OTC Drug + Cosmetic mode: Inactive ingredients follow 21 CFR 701.3(a)/(f) descending order of predominance.');
  }

  // Questions phone validation when provided
  const questionsPhone = String(state.questionsPhone ?? '').trim();
  const questionsHours = String(state.questionsHours ?? '').trim();
  if (questionsPhone && !isValidPhone(questionsPhone)) {
    errors.push('Questions phone number is invalid. Provide 7-15 digits using numbers, spaces, +, -, or parentheses.');
  }

  const questionsHeading = VALID_QUESTIONS_HEADINGS.includes(state.questionsHeading) ? state.questionsHeading : 'Questions?';
  const formatSpec = rulesDict.formats.find((fm) => fm.id === format) || rulesDict.formats[0];
  const sections = [
    { id: 'active_ingredients', heading: sortedActives.length > 1 ? 'Active ingredients' : 'Active ingredient', rightHeading: sortedActives.length > 1 ? 'Purposes' : 'Purpose', items: sortedActives },
    { id: 'uses', heading: cleanUses.length > 1 ? 'Uses' : 'Use', items: cleanUses },
    { id: 'warnings', heading: 'Warnings', items: orderedWarnings },
    { id: 'directions', heading: 'Directions', items: cleanDirs, isTable: useDirectionsTable },
    ...(String(state.otherInfo ?? '').trim() ? [{ id: 'other_info', heading: 'Other information', items: splitListItems(state.otherInfo) }] : []),
    ...(inactiveList.length > 0 ? [{ id: 'inactive_ingredients', heading: 'Inactive ingredients', text: inactiveList.join(', ') }] : []),
    ...(questionsPhone || questionsHours ? [{ id: 'questions', heading: questionsHeading, phone: questionsPhone, hours: questionsHours }] : [])
  ];

  return {
    ok: errors.length === 0,
    blocked: errors.length > 0,
    errors,
    warnings,
    notices,
    format,
    formatSpec,
    inactiveMode,
    bulletStyle,
    borderlessContrast: format === 'modified-small' && Boolean(state.borderlessContrast),
    activeWasUnsorted,
    inactiveIsAlphabetical: isAlphabetical(inactiveList),
    useDirectionsTable,
    sortedActives,
    orderedWarnings,
    cleanUses,
    cleanDirs,
    inactiveList,
    sections,
    disclaimer: MANDATORY_DISCLAIMER
  };
}
