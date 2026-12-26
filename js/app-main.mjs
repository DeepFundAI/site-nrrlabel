// Main Workbench Controller for NRRLabel Local v1.0.1 (US EPA 40 CFR Part 211 Subpart A & B)
import { NRR_RULES, NRR_PRESETS } from './data-bundle.mjs';
import { FREQ9 } from './nrr-math.mjs';
import { createBlankState, evaluateCompliance } from './nrr-engine.mjs';
import { renderPrimarySvg, renderSecondarySvg } from './svg-renderer.mjs';
import { generatePrimaryLabelPdf, generateSecondaryCardPdf, generateLetterProofPdf } from './pdf-engine.mjs';
import {
  escapeHtml, sanitizeFilename, downloadPdfBytes, downloadSvgFile,
  downloadPng300Dpi, downloadJsonFile, parseImportedNrrJson
} from './export-utils.mjs';

const state = createBlankState();
let activePresetId = NRR_PRESETS[0].id;
let previewTab = 'primary';
let lastCompliance = null;

function setStatus(msg, isError = false) {
  const el = document.getElementById('export-status');
  if (!el) return;
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = msg;
  el.className = `status-line mt-8 ${isError ? 'danger-banner' : ''}`;
  el.classList.remove('hidden');
}

function syncDomFromState() {
  const valMap = {
    'f-sku': state.skuId, 'f-device-type': state.deviceType,
    'f-mfr-name': state.manufacturerName, 'f-mfr-city': state.manufacturerCityState,
    'f-model': state.modelId, 'f-prod-date': state.productionDateCode,
    'f-test-std': state.testStandard, 'f-labeled-nrr': state.labeledNrrOverride,
    'f-worst-pos': state.worstPositionName,
    'f-alt1-name': state.altPos1Name, 'f-alt1-nrr': state.altPos1Nrr,
    'f-alt2-name': state.altPos2Name, 'f-alt2-nrr': state.altPos2Nrr,
    'f-format-mode': state.formatMode, 'f-panel-w': state.panelWidthMm, 'f-panel-h': state.panelHeightMm,
    'f-size-preset': state.sizePreset, 'f-width-mm': state.widthMm, 'f-height-mm': state.heightMm,
    'f-palette': state.colorPalette,
    'f-fg-c': state.fgC, 'f-fg-m': state.fgM, 'f-fg-y': state.fgY, 'f-fg-k': state.fgK,
    'f-bg-c': state.bgC, 'f-bg-m': state.bgM, 'f-bg-y': state.bgY, 'f-bg-k': state.bgK,
    'f-instructions': state.insertionInstructions
  };
  for (const [id, v] of Object.entries(valMap)) {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  }
  for (const hz of FREQ9) {
    const aEl = document.getElementById(`f-att-${hz}`);
    const sEl = document.getElementById(`f-sd-${hz}`);
    if (aEl) aEl.value = state[`att${hz}`] ?? '';
    if (sEl) sEl.value = state[`sd${hz}`] ?? '';
  }
  const mpEl = document.getElementById('f-multipos');
  if (mpEl) mpEl.checked = Boolean(state.isMultiPosition);
  const thEl = document.getElementById('f-tag-hole');
  if (thEl) thEl.checked = Boolean(state.includeTagHole);

  document.getElementById('multipos-fields')?.classList.toggle('hidden', !state.isMultiPosition);
  document.getElementById('custom-size-fields')?.classList.toggle('hidden', state.sizePreset !== 'custom');
  document.getElementById('custom-cmyk-fields')?.classList.toggle('hidden', state.colorPalette !== 'custom_cmyk');
}

function readStateFromDom() {
  const g = (id) => document.getElementById(id)?.value ?? '';
  state.skuId = g('f-sku');
  state.deviceType = g('f-device-type');
  state.manufacturerName = g('f-mfr-name');
  state.manufacturerCityState = g('f-mfr-city');
  state.modelId = g('f-model');
  state.productionDateCode = g('f-prod-date');
  state.testStandard = g('f-test-std');
  for (const hz of FREQ9) {
    state[`att${hz}`] = g(`f-att-${hz}`);
    state[`sd${hz}`] = g(`f-sd-${hz}`);
  }
  state.labeledNrrOverride = g('f-labeled-nrr');
  state.isMultiPosition = Boolean(document.getElementById('f-multipos')?.checked);
  state.worstPositionName = g('f-worst-pos');
  state.altPos1Name = g('f-alt1-name');
  state.altPos1Nrr = g('f-alt1-nrr');
  state.altPos2Name = g('f-alt2-name');
  state.altPos2Nrr = g('f-alt2-nrr');
  state.formatMode = g('f-format-mode');
  state.panelWidthMm = g('f-panel-w');
  state.panelHeightMm = g('f-panel-h');
  state.sizePreset = g('f-size-preset');
  if (state.sizePreset !== 'custom') {
    const sp = NRR_RULES.sizePresets.find((p) => p.id === state.sizePreset);
    if (sp) { state.widthMm = String(sp.widthMm); state.heightMm = String(sp.heightMm); }
  } else {
    state.widthMm = g('f-width-mm');
    state.heightMm = g('f-height-mm');
  }
  state.includeTagHole = Boolean(document.getElementById('f-tag-hole')?.checked);
  state.colorPalette = g('f-palette');
  state.fgC = g('f-fg-c'); state.fgM = g('f-fg-m'); state.fgY = g('f-fg-y'); state.fgK = g('f-fg-k');
  state.bgC = g('f-bg-c'); state.bgM = g('f-bg-m'); state.bgY = g('f-bg-y'); state.bgK = g('f-bg-k');
  state.insertionInstructions = g('f-instructions');

  document.getElementById('multipos-fields')?.classList.toggle('hidden', !state.isMultiPosition);
  document.getElementById('custom-size-fields')?.classList.toggle('hidden', state.sizePreset !== 'custom');
  document.getElementById('custom-cmyk-fields')?.classList.toggle('hidden', state.colorPalette !== 'custom_cmyk');
}

function renderAll() {
  lastCompliance = evaluateCompliance(state, NRR_RULES);
  const c = lastCompliance.computed;
  const calc = c.nrrCalc;

  const gateBadge = document.getElementById('gate-badge');
  if (gateBadge) {
    gateBadge.className = `badge ${lastCompliance.ready ? 'ok' : 'danger'}`;
    gateBadge.textContent = lastCompliance.ready ? 'READY FOR PREPRESS' : `BLOCKED (${lastCompliance.errors.length})`;
  }
  document.getElementById('kpi-computed').textContent = calc ? `${calc.computedNrr} dB (Unrounded ${calc.unroundedNrr.toFixed(1)})` : 'Invalid Input';
  document.getElementById('kpi-labeled').textContent = calc ? `${c.labeledNrr} dB  ·  92 dBA -> ${c.exampleAt92Dba} dB(A)` : 'Blocked';
  document.getElementById('kpi-step8').textContent = calc ? `Step 8: ${calc.step8Rounded.toFixed(1)} dB (107.9 - ${calc.step8Rounded.toFixed(1)} - 3.0)` : '—';
  document.getElementById('kpi-size').textContent = `${c.widthMm.toFixed(1)} x ${c.heightMm.toFixed(1)} mm · Contrast ${c.palette.contrast}:1`;

  // Audit breakdown table (Step 1-9)
  const auditBody = document.getElementById('audit-7band-tbody');
  if (auditBody) {
    auditBody.innerHTML = calc
      ? calc.bands.map((b) => `<tr><td><strong>${b.label} Hz</strong></td><td>${b.step5.toFixed(1)}</td><td>${b.mean7.toFixed(1)}</td><td>${b.twoSd7.toFixed(1)}</td><td>${b.netProtection.toFixed(1)}</td><td>${b.protectedLevel1Dec.toFixed(1)}</td></tr>`).join('')
      : '<tr><td colspan="6">Enter valid 9-frequency attenuation and SD values to compute § 211.207 7-band breakdown.</td></tr>';
  }

  // Alerts panel
  const alertEl = document.getElementById('compliance-alerts');
  if (alertEl) {
    const items = [];
    for (const e of lastCompliance.errors) {
      items.push(`<li class="alert-danger">[${escapeHtml(e.code)}] ${escapeHtml(e.msg)}</li>`);
    }
    for (const w of lastCompliance.warnings) {
      items.push(`<li class="alert-warn">[NOTE] ${escapeHtml(w)}</li>`);
    }
    alertEl.innerHTML = items.length > 0
      ? `<ul class="alert-list">${items.join('')}</ul>`
      : '<div class="status-line">All 40 CFR Part 211 Subpart A &amp; B gates passed (exact § 211.207 math, Figure 1 ratios, contrast, WinAnsi, &amp; § 211.204-4 supporting card).</div>';
  }

  // Preview stage
  const stage = document.getElementById('preview-stage');
  if (!lastCompliance.ready) {
    const errList = lastCompliance.errors.slice(0, 3).map((e) => `<p>[${escapeHtml(e.code)}] ${escapeHtml(e.msg)}</p>`).join('');
    stage.innerHTML = `<div class="blocked-stage"><strong>PREPRESS EXPORT BLOCKED</strong>${errList}</div>`;
  } else {
    stage.innerHTML = previewTab === 'primary'
      ? `<div class="proof-svg-box">${renderPrimarySvg(lastCompliance, { showGuides: true })}</div>`
      : `<div class="proof-svg-box">${renderSecondarySvg(lastCompliance)}</div>`;
  }

  // Export buttons lock state
  ['btn-pdf-primary', 'btn-pdf-secondary', 'btn-pdf-letter', 'btn-svg-primary', 'btn-svg-secondary', 'btn-png-300'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.disabled = !lastCompliance.ready;
  });
}

function loadPreset(presetId) {
  const p = NRR_PRESETS.find((x) => x.id === presetId) || NRR_PRESETS[0];
  activePresetId = p.id;
  Object.assign(state, createBlankState(), p.state);
  syncDomFromState();
  document.querySelectorAll('[data-preset]').forEach((el) => el.classList.toggle('active', el.dataset.preset === p.id));
  setStatus('');
  renderAll();
}

function init() {
  const presetBox = document.getElementById('preset-chips');
  presetBox.innerHTML = NRR_PRESETS.map((p) => `<button type="button" class="chip" data-preset="${escapeHtml(p.id)}">${escapeHtml(p.shortTag)}</button>`).join('');
  presetBox.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
  });

  document.querySelectorAll('[data-preview-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      previewTab = btn.dataset.previewTab;
      document.querySelectorAll('[data-preview-tab]').forEach((b) => b.classList.toggle('active', b.dataset.previewTab === previewTab));
      renderAll();
    });
  });

  document.getElementById('workbench-form')?.addEventListener('input', () => { readStateFromDom(); setStatus(''); renderAll(); });
  document.getElementById('workbench-form')?.addEventListener('change', () => { readStateFromDom(); setStatus(''); renderAll(); });

  const baseName = () => sanitizeFilename(state.skuId || state.modelId || 'nrrlabel');

  document.getElementById('btn-pdf-primary')?.addEventListener('click', () => {
    if (!lastCompliance?.ready) return;
    try {
      const bytes = generatePrimaryLabelPdf(lastCompliance, { includeBleed: true });
      downloadPdfBytes(bytes, `${baseName()}-primary-cmyk-1to1.pdf`);
      setStatus(`Exported 1:1 Primary NRR Label DeviceCMYK PDF (${bytes.length} bytes, 0.125" bleed + crop marks).`);
    } catch (err) { setStatus(`Primary PDF export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-pdf-secondary')?.addEventListener('click', () => {
    if (!lastCompliance?.ready) return;
    try {
      const bytes = generateSecondaryCardPdf(lastCompliance);
      downloadPdfBytes(bytes, `${baseName()}-supporting-card-cmyk.pdf`);
      setStatus(`Exported § 211.204-4 Supporting Card DeviceCMYK PDF (${bytes.length} bytes).`);
    } catch (err) { setStatus(`Secondary Card PDF export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-pdf-letter')?.addEventListener('click', () => {
    if (!lastCompliance?.ready) return;
    try {
      const bytes = generateLetterProofPdf(lastCompliance);
      downloadPdfBytes(bytes, `${baseName()}-us-letter-proof-cmyk.pdf`);
      setStatus(`Exported US Letter Prepress Proof DeviceCMYK PDF (${bytes.length} bytes).`);
    } catch (err) { setStatus(`US Letter Proof PDF export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-svg-primary')?.addEventListener('click', () => {
    if (!lastCompliance?.ready) return;
    try {
      const svg = renderPrimarySvg(lastCompliance, { showGuides: false });
      downloadSvgFile(svg, `${baseName()}-primary-nrr.svg`);
      setStatus(`Exported Primary NRR Label Vector SVG (${svg.length} bytes).`);
    } catch (err) { setStatus(`Primary SVG export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-svg-secondary')?.addEventListener('click', () => {
    if (!lastCompliance?.ready) return;
    try {
      const svg = renderSecondarySvg(lastCompliance);
      downloadSvgFile(svg, `${baseName()}-supporting-card.svg`);
      setStatus(`Exported § 211.204-4 Supporting Card Vector SVG (${svg.length} bytes).`);
    } catch (err) { setStatus(`Secondary SVG export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-png-300')?.addEventListener('click', async () => {
    if (!lastCompliance?.ready) return;
    const btn = document.getElementById('btn-png-300');
    btn.disabled = true;
    try {
      const L = lastCompliance.primaryLayout;
      const svg = renderPrimarySvg(lastCompliance, { showGuides: false });
      const dim = await downloadPng300Dpi(svg, L.wPt + 4, L.totalH + 4, `${baseName()}-primary-300dpi.png`);
      setStatus(`Exported 300 DPI PNG (${dim.width} x ${dim.height} px).`);
    } catch (err) { setStatus(`300 DPI PNG export failed: ${err.message}`, true); }
    finally { btn.disabled = !lastCompliance?.ready; }
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    try {
      downloadJsonFile({ format: 'nrrlabel-local-v1', version: '1.0.1', state: { ...state } }, `${baseName()}-nrrlabel-config.json`);
      setStatus('Exported local JSON preset configuration.');
    } catch (err) { setStatus(`JSON export failed: ${err.message}`, true); }
  });

  document.getElementById('input-import-json')?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseImportedNrrJson(await file.text());
      Object.assign(state, createBlankState(), parsed.state);
      syncDomFromState();
      renderAll();
      setStatus(`Imported JSON configuration (${state.skuId || state.modelId}).`);
    } catch (err) {
      setStatus(`JSON import rejected: ${err.message}`, true);
    } finally {
      ev.target.value = '';
    }
  });

  loadPreset(activePresetId);
}

init();
