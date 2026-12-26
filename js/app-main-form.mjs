// Dynamic form list renderers & state readers for DrugLabel Local single-label workbench
import { splitListItems } from './otc-engine.mjs';

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderActiveRows(container, actives, onChange) {
  container.innerHTML = actives.map((a, idx) => `
    <div class="row-item" data-active-idx="${idx}">
      <input type="text" data-k="name" placeholder="Active ingredient (e.g. Zinc oxide)" value="${escAttr(a.name)}" aria-label="Active ingredient name ${idx + 1}">
      <input type="text" data-k="strength" placeholder="Strength (e.g. 20%)" value="${escAttr(a.strength)}" aria-label="Active strength ${idx + 1}">
      <input type="text" data-k="purpose" placeholder="Purpose (e.g. Sunscreen)" value="${escAttr(a.purpose)}" aria-label="Active purpose ${idx + 1}">
      <button type="button" class="btn btn-sm" data-del-active="${idx}" aria-label="Remove active ${idx + 1}">×</button>
    </div>
  `).join('');

  container.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.closest('[data-active-idx]').dataset.activeIdx);
      actives[idx][inp.dataset.k] = inp.value;
      onChange();
    });
  });
  container.querySelectorAll('[data-del-active]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delActive);
      if (actives.length > 1) actives.splice(idx, 1);
      else actives[0] = { name: '', strength: '', purpose: '' };
      renderActiveRows(container, actives, onChange);
      onChange();
    });
  });
}

export function renderDirectionRows(container, directions, onChange) {
  container.innerHTML = directions.map((d, idx) => `
    <div class="row-item dir-item" data-dir-idx="${idx}">
      <input type="text" data-k="ageGroup" placeholder="Age / Group (e.g. Adults & 12+ yrs)" value="${escAttr(d.ageGroup)}" aria-label="Direction age group ${idx + 1}">
      <input type="text" data-k="instruction" placeholder="Dosage or application instruction" value="${escAttr(d.instruction)}" aria-label="Direction text ${idx + 1}">
      <button type="button" class="btn btn-sm" data-del-dir="${idx}" aria-label="Remove direction ${idx + 1}">×</button>
    </div>
  `).join('');

  container.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.closest('[data-dir-idx]').dataset.dirIdx);
      directions[idx][inp.dataset.k] = inp.value;
      onChange();
    });
  });
  container.querySelectorAll('[data-del-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delDir);
      if (directions.length > 1) directions.splice(idx, 1);
      else directions[0] = { ageGroup: '', instruction: '' };
      renderDirectionRows(container, directions, onChange);
      onChange();
    });
  });
}

export const WARNING_FIELD_MAP = [
  ['warnRoute', 'route'],
  ['warnFlammable', 'alert_flammable'],
  ['warnLiver', 'alert_liver'],
  ['warnAllergy', 'alert_allergy'],
  ['warnStomach', 'alert_stomach'],
  ['warnReyes', 'alert_reyes'],
  ['warnDoNotUse', 'do_not_use'],
  ['warnAskDoctor', 'ask_doctor'],
  ['warnAskPharmacist', 'ask_pharmacist'],
  ['warnWhenUsing', 'when_using'],
  ['warnStopUse', 'stop_use'],
  ['warnPregnancy', 'pregnancy'],
  ['warnKeepOut', 'keep_out_children']
];

export function writeStateToInputs(state) {
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
  setVal('productName', state.productName);
  setVal('netWeight', state.netWeight);
  setVal('usesInput', (state.uses || []).join('\n'));
  setVal('otherInfoInput', state.otherInfo);
  setVal('inactiveInput', state.inactiveIngredients);
  setVal('questionsHeading', state.questionsHeading);
  setVal('questionsPhone', state.questionsPhone);
  setVal('questionsHours', state.questionsHours);
  setVal('brandName', state.brandName);
  setVal('distributorName', state.distributorName);
  setVal('distributorAddress', state.distributorAddress);
  for (const [elId, key] of WARNING_FIELD_MAP) {
    setVal(elId, state.warnings?.[key] || '');
  }
  const bc = document.getElementById('borderlessContrast');
  if (bc) bc.checked = Boolean(state.borderlessContrast);
}

export function readInputsIntoState(state) {
  const val = (id) => (document.getElementById(id)?.value ?? '');
  state.productName = val('productName');
  state.netWeight = val('netWeight');
  state.uses = splitListItems(val('usesInput'));
  state.otherInfo = val('otherInfoInput');
  state.inactiveIngredients = val('inactiveInput');
  state.questionsHeading = val('questionsHeading') || 'Questions?';
  state.questionsPhone = val('questionsPhone');
  state.questionsHours = val('questionsHours');
  state.brandName = val('brandName');
  state.distributorName = val('distributorName');
  state.distributorAddress = val('distributorAddress');
  for (const [elId, key] of WARNING_FIELD_MAP) {
    state.warnings[key] = val(elId);
  }
  state.borderlessContrast = Boolean(document.getElementById('borderlessContrast')?.checked);
}
