// Interactive US FDA 21 CFR 201.66 OTC Drug Facts Reference Guide (/fda-otc-guide/)
import { FDA_OTC_RULES } from './data-bundle.mjs';
import { parseInactiveList, isAlphabetical, sortInactiveAlphabetical } from './otc-engine.mjs';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderSectionOrderTable() {
  const tbody = document.getElementById('sectionOrderBody');
  if (!tbody) return;
  tbody.innerHTML = FDA_OTC_RULES.sectionOrder.map((s, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong><em>${esc(s.singular)}</em></strong>${s.plural !== s.singular ? ` / <strong><em>${esc(s.plural)}</em></strong>` : ''}${s.rightSingular ? ` + <strong><em>${esc(s.rightSingular)}</em></strong> (right)` : ''}</td>
      <td><span class="inline-code">${esc(s.citation)}</span></td>
      <td>${s.required ? '<span class="badge">Required</span>' : '<span class="badge neutral">Optional</span>'}${s.noSameLineContent ? ' <span class="badge warn">No text on heading line</span>' : ''}</td>
    </tr>
  `).join('');
}

function renderWarningsRuleTable() {
  const tbody = document.getElementById('warningsOrderBody');
  if (!tbody) return;
  tbody.innerHTML = FDA_OTC_RULES.warningSubheadings.map((w) => `
    <tr>
      <td>${w.order}</td>
      <td><strong>${esc(w.label)}</strong></td>
      <td><span class="inline-code">${esc(w.citation)}</span></td>
      <td>${w.noPrecedingHairline
        ? '<span class="badge warn">NO preceding 0.5pt hairline ((d)(8) exception)</span>'
        : '<span class="badge ok">0.5pt hairline required before subheading</span>'}</td>
    </tr>
  `).join('');
}

function renderFormatComparison() {
  const host = document.getElementById('formatCompareGrid');
  if (!host) return;
  host.innerHTML = FDA_OTC_RULES.formats.map((fm) => `
    <article class="guide-card">
      <h3>${esc(fm.name)}</h3>
      <p><strong>Barlines:</strong> ${fm.outerBarPt}pt outer / ${fm.sectionBarPt}pt section / ${fm.hairlinePt}pt hairline</p>
      <p><strong>Typography:</strong> Title ${fm.titlePt}pt Bold Italic · Headings ${fm.headingPt}pt Bold Italic · Body ${fm.bodyPt}pt Regular (min ${fm.minLeadingPt}pt leading)</p>
      <p><strong>Bullets:</strong> ${fm.bulletPt}pt solid square or circle · ${fm.inlineBullets ? 'Inline bullets allowed ((d)(10)(iv))' : 'Standard 2-em bullet indent'}</p>
    </article>
  `).join('');
}

function runInactiveChecker() {
  const input = document.getElementById('guideInactiveInput');
  const modeSel = document.getElementById('guideInactiveMode');
  const out = document.getElementById('guideInactiveResult');
  if (!input || !modeSel || !out) return;
  const items = parseInactiveList(input.value);
  const mode = modeSel.value;
  if (items.length === 0) {
    out.className = 'status-line warn-banner mt-8';
    out.textContent = 'Enter comma-separated inactive ingredients to check compliance.';
    return;
  }
  if (mode === 'drug-cosmetic') {
    out.className = 'status-line mt-8';
    out.textContent = `OTC Drug + Cosmetic (${items.length} items): Follow 21 CFR 701.3(a)/(f) descending order of predominance (e.g., water first in SPF lotions and acne cleansers).`;
    return;
  }
  const alpha = isAlphabetical(items);
  if (alpha) {
    out.className = 'status-line mt-8';
    out.textContent = `PASS — OTC Drug Only (${items.length} items): Strictly alphabetical A to Z per 21 CFR 201.66(c)(8).`;
  } else {
    out.className = 'status-line warn-banner mt-8';
    out.textContent = `CHECK ORDER — Not strictly alphabetical for OTC Drug Only. Suggested A-Z: ${sortInactiveAlphabetical(input.value)}`;
  }
}

function init() {
  renderSectionOrderTable();
  renderWarningsRuleTable();
  renderFormatComparison();
  const inp = document.getElementById('guideInactiveInput');
  const sel = document.getElementById('guideInactiveMode');
  const sortBtn = document.getElementById('guideSortAlphaBtn');
  if (inp) inp.addEventListener('input', runInactiveChecker);
  if (sel) sel.addEventListener('change', runInactiveChecker);
  if (sortBtn && inp) {
    sortBtn.addEventListener('click', () => {
      inp.value = sortInactiveAlphabetical(inp.value);
      runInactiveChecker();
    });
  }
  runInactiveChecker();
}

init();
