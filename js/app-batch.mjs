// Batch CSV Controller for NRRLabel Local v1.0.1 (Up to 100 SKUs, Sticky Fatal Banner & Anti-Washout Shared Header)
import { NRR_RULES, CSV_SAMPLES } from './data-bundle.mjs';
import { parseBatchCsv, reevaluateBatchRows } from './csv-batch.mjs';
import { renderPrimarySvg, renderSecondarySvg } from './svg-renderer.mjs';
import { generateBatchProofPdf, generatePrimaryLabelPdf } from './pdf-engine.mjs';
import { downloadCsvText, downloadPdfBytes, downloadSvgFile, sanitizeFilename, escapeHtml } from './export-utils.mjs';

let batchRows = [];
let selectedIdx = 0;
let previewMode = 'primary';

function readSharedHeader() {
  return {
    manufacturerName: (document.getElementById('b-mfr-name')?.value || '').trim(),
    manufacturerCityState: (document.getElementById('b-mfr-city')?.value || '').trim(),
    productionDateCode: (document.getElementById('b-prod-date')?.value || '').trim(),
    overrideManufacturer: Boolean(document.getElementById('b-override-mfr')?.checked),
    overrideProdDate: Boolean(document.getElementById('b-override-prod')?.checked)
  };
}

function setBatchStatus(msg, isError = false) {
  const el = document.getElementById('batch-status');
  if (!el) return;
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = msg;
  el.className = `status-line mt-8 ${isError ? 'danger-banner' : ''}`;
  el.classList.remove('hidden');
}

function renderSelectedPreview() {
  const stage = document.getElementById('batch-preview-stage');
  const pdfBtn = document.getElementById('btn-row-pdf');
  const svgBtn = document.getElementById('btn-row-svg');
  const row = batchRows[selectedIdx] || batchRows[0];
  if (!row) {
    stage.innerHTML = '<div class="muted-txt">Parse a valid CSV to inspect individual SKU primary NRR labels and § 211.204-4 supporting cards.</div>';
    if (pdfBtn) pdfBtn.disabled = true;
    if (svgBtn) svgBtn.disabled = true;
    return;
  }
  if (!row.ready) {
    const firstErr = row.errors[0]?.msg || 'Blocked by 40 CFR Part 211 compliance gate.';
    stage.innerHTML = `<div class="blocked-stage"><strong>Row #${row.rowIndex} (${escapeHtml(row.skuId)}) BLOCKED</strong><p>${escapeHtml(firstErr)}</p></div>`;
    if (pdfBtn) pdfBtn.disabled = true;
    if (svgBtn) svgBtn.disabled = true;
    return;
  }
  const svg = previewMode === 'primary'
    ? renderPrimarySvg(row.compliance, { showGuides: true })
    : renderSecondarySvg(row.compliance);
  stage.innerHTML = `<div class="proof-svg-box">${svg}</div>`;
  if (pdfBtn) pdfBtn.disabled = false;
  if (svgBtn) svgBtn.disabled = false;
}

function renderBatchTableAndPreview({ preserveFatal = false } = {}) {
  const readyRows = batchRows.filter((r) => r.ready);
  const blockedCount = batchRows.length - readyRows.length;
  document.getElementById('batch-summary').innerHTML =
    `<span class="badge">Total: ${batchRows.length}</span> <span class="badge ok">Ready: ${readyRows.length}</span> <span class="badge ${blockedCount ? 'danger' : ''}">Blocked: ${blockedCount}</span>`;

  const tbody = document.getElementById('batch-tbody');
  tbody.innerHTML = batchRows.map((r, idx) => {
    const statusBadge = r.ready
      ? '<span class="badge ok">READY</span>'
      : `<span class="badge danger">BLOCKED (${r.errors.length})</span>`;
    const c = r.compliance.computed;
    const nrrInfo = c.nrrCalc ? `Comp ${c.nrrCalc.computedNrr} / Label ${c.labeledNrr} dB` : 'Invalid';
    const detail = r.ready
      ? `${nrrInfo} · ${c.widthMm.toFixed(1)}x${c.heightMm.toFixed(1)} mm (${r.state.formatMode})`
      : escapeHtml(r.errors.map((e) => `[${e.code}] ${e.msg}`).join(' | '));
    return `
      <tr>
        <td>${r.rowIndex}</td>
        <td><span class="inline-code">${escapeHtml(r.skuId)}</span></td>
        <td>${escapeHtml(r.state.modelId || '(blank)')}</td>
        <td>${escapeHtml(nrrInfo)}</td>
        <td>${statusBadge}</td>
        <td>${detail}</td>
        <td><button type="button" class="btn btn-sm" data-row-inspect="${idx}">Inspect</button></td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('button[data-row-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedIdx = Number(btn.dataset.rowInspect);
      renderSelectedPreview();
    });
  });

  document.getElementById('btn-batch-pdf').disabled = readyRows.length === 0;
  const statusEl = document.getElementById('batch-status');
  const hasFatal = Boolean(statusEl && !statusEl.classList.contains('hidden') && statusEl.classList.contains('danger-banner'));
  if (readyRows.length === 0 && !preserveFatal && !hasFatal) setBatchStatus('');
  renderSelectedPreview();
}

function runParse() {
  const csvText = document.getElementById('csv-input').value;
  const res = parseBatchCsv(csvText, readSharedHeader(), NRR_RULES);
  if (!res.ok) {
    batchRows = [];
    setBatchStatus(res.fatalError, true);
    renderBatchTableAndPreview({ preserveFatal: true });
    return;
  }
  batchRows = res.rows;
  selectedIdx = 0;
  setBatchStatus(batchRows.some((r) => r.ready) ? `Parsed ${batchRows.length} SKU row(s) locally offline.` : '');
  renderBatchTableAndPreview();
}

function runHotReeval() {
  if (batchRows.length === 0) return;
  batchRows = reevaluateBatchRows(batchRows, readSharedHeader(), NRR_RULES);
  setBatchStatus('');
  renderBatchTableAndPreview();
}

function init() {
  document.getElementById('csv-input').value = CSV_SAMPLES.sampleCsv;
  document.getElementById('btn-parse-csv').addEventListener('click', runParse);
  document.getElementById('btn-sample-csv').addEventListener('click', () => {
    document.getElementById('csv-input').value = CSV_SAMPLES.sampleCsv;
    runParse();
  });
  document.getElementById('btn-download-sample').addEventListener('click', () => {
    try {
      downloadCsvText(CSV_SAMPLES.sampleCsv + '\n', 'nrrlabel-sample-6skus.csv');
      setBatchStatus('Downloaded 6-SKU mixed 40 CFR Part 211 sample CSV locally.');
    } catch (err) { setBatchStatus(`Sample CSV download failed: ${err.message}`, true); }
  });
  document.getElementById('input-csv-file').addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      document.getElementById('csv-input').value = await file.text();
      runParse();
    } catch (err) { setBatchStatus(`CSV read error: ${err.message}`, true); }
    finally { ev.target.value = ''; }
  });

  ['b-mfr-name', 'b-mfr-city', 'b-prod-date', 'b-override-mfr', 'b-override-prod'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', runHotReeval);
  });

  document.querySelectorAll('[data-batch-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      previewMode = btn.dataset.batchTab;
      document.querySelectorAll('[data-batch-tab]').forEach((b) => b.classList.toggle('active', b.dataset.batchTab === previewMode));
      renderSelectedPreview();
    });
  });

  document.getElementById('btn-batch-pdf').addEventListener('click', () => {
    const ready = batchRows.filter((r) => r.ready);
    if (ready.length === 0) return;
    try {
      const bytes = generateBatchProofPdf(ready);
      downloadPdfBytes(bytes, `nrrlabel-batch-${ready.length}skus-letter-cmyk.pdf`);
      setStatusOrBatch(`Exported Native DeviceCMYK Batch Proof PDF (${ready.length} ready SKU(s) · ${bytes.length} bytes).`);
    } catch (err) { setBatchStatus(`Batch PDF export failed: ${err.message}`, true); }
  });

  function setStatusOrBatch(m) { setBatchStatus(m, false); }

  document.getElementById('btn-row-pdf')?.addEventListener('click', () => {
    const row = batchRows[selectedIdx] || batchRows[0];
    if (!row || !row.ready) return;
    try {
      const bytes = generatePrimaryLabelPdf(row.compliance, { includeBleed: true });
      downloadPdfBytes(bytes, `${sanitizeFilename(row.skuId)}-primary-cmyk.pdf`);
      setBatchStatus(`Exported 1:1 Primary Label CMYK PDF for ${row.skuId} (${bytes.length} bytes).`);
    } catch (err) { setBatchStatus(`Row PDF export failed: ${err.message}`, true); }
  });

  document.getElementById('btn-row-svg')?.addEventListener('click', () => {
    const row = batchRows[selectedIdx] || batchRows[0];
    if (!row || !row.ready) return;
    try {
      const svg = renderPrimarySvg(row.compliance, { showGuides: false });
      downloadSvgFile(svg, `${sanitizeFilename(row.skuId)}-primary-nrr.svg`);
      setBatchStatus(`Exported Primary Label Vector SVG for ${row.skuId} (${svg.length} bytes).`);
    } catch (err) { setBatchStatus(`Row SVG export failed: ${err.message}`, true); }
  });

  runParse();
}

init();
