// Batch CSV Parser & Anti-Washout Shared-Header Re-evaluator for NRRLabel Local v1.0.1 (Max 100 SKUs)
// STRICT: Blank mandatory cells emit MISSING_REQUIRED_FIELD (zero silent default); preserves csvRowErrors & per-row overrides
import { FREQ9 } from './nrr-math.mjs';
import { createBlankState, evaluateCompliance } from './nrr-engine.mjs';

export const MAX_BATCH_ROWS = 100;

function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

function parseStrictBool(raw, fieldName, rowErrors, defaultVal = false) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return defaultVal;
  if (s === 'true' || s === '1' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'no') return false;
  rowErrors.push({ code: 'INVALID_BOOL', field: fieldName, msg: `Column "${fieldName}" has invalid boolean "${raw}" (use true/false).` });
  return defaultVal;
}

function requireCell(rawObj, colName, fieldKey, parseErrors) {
  const val = String(rawObj[colName] ?? '').trim();
  if (!val) {
    parseErrors.push({
      code: 'MISSING_REQUIRED_FIELD',
      field: fieldKey,
      msg: `Column "${colName}" is required and cannot be blank.`
    });
  }
  return val;
}

function buildRowState(rawObj, headerSet, shared, parseErrors) {
  const st = createBlankState();
  st.skuId = requireCell(rawObj, 'sku_id', 'skuId', parseErrors);
  st.deviceType = headerSet.has('device_type')
    ? requireCell(rawObj, 'device_type', 'deviceType', parseErrors).toLowerCase()
    : 'ear_insert';

  // Shared-header override only when checkbox enabled AND non-blank; otherwise strictly require per-row cell (zero silent fallback)
  const rawMfr = String(rawObj.manufacturer_name ?? '').trim();
  st.manufacturerName = shared.overrideManufacturer && shared.manufacturerName ? shared.manufacturerName : rawMfr;
  if (!st.manufacturerName) {
    parseErrors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'manufacturerName', msg: 'Column "manufacturer_name" is required and cannot be blank.' });
  }

  const rawCity = String(rawObj.manufacturer_city_state ?? '').trim();
  st.manufacturerCityState = shared.overrideManufacturer && shared.manufacturerCityState ? shared.manufacturerCityState : rawCity;
  if (!st.manufacturerCityState) {
    parseErrors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'manufacturerCityState', msg: 'Column "manufacturer_city_state" is required and cannot be blank.' });
  }

  st.modelId = requireCell(rawObj, 'model_id', 'modelId', parseErrors);

  const rawProd = String(rawObj.production_date_code ?? '').trim();
  st.productionDateCode = shared.overrideProdDate && shared.productionDateCode ? shared.productionDateCode : rawProd;
  if (!st.productionDateCode) {
    parseErrors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'productionDateCode', msg: 'Column "production_date_code" is required and cannot be blank.' });
  }

  st.testStandard = headerSet.has('test_standard')
    ? requireCell(rawObj, 'test_standard', 'testStandard', parseErrors)
    : 'ANSI_S3_19_1974';

  for (const hz of FREQ9) {
    st[`att${hz}`] = requireCell(rawObj, `att_${hz}`, `att${hz}`, parseErrors);
    st[`sd${hz}`] = requireCell(rawObj, `sd_${hz}`, `sd${hz}`, parseErrors);
  }

  st.labeledNrrOverride = String(rawObj.labeled_nrr ?? '').trim();
  st.isMultiPosition = parseStrictBool(rawObj.is_multi_position, 'is_multi_position', parseErrors, false);
  st.worstPositionName = String(rawObj.worst_position_name ?? '').trim();
  st.altPos1Name = String(rawObj.alt_pos1_name ?? '').trim();
  st.altPos1Nrr = String(rawObj.alt_pos1_nrr ?? '').trim();
  st.altPos2Name = String(rawObj.alt_pos2_name ?? '').trim();
  st.altPos2Nrr = String(rawObj.alt_pos2_nrr ?? '').trim();

  // Per-row packaging, dimensions, and palette are NEVER washed out by shared header edits
  st.formatMode = headerSet.has('format_mode')
    ? requireCell(rawObj, 'format_mode', 'formatMode', parseErrors).toLowerCase()
    : 'package_panel';
  st.panelWidthMm = headerSet.has('panel_width_mm')
    ? requireCell(rawObj, 'panel_width_mm', 'panelWidthMm', parseErrors)
    : '85';
  st.panelHeightMm = headerSet.has('panel_height_mm')
    ? requireCell(rawObj, 'panel_height_mm', 'panelHeightMm', parseErrors)
    : '65';

  st.sizePreset = 'custom';
  st.widthMm = headerSet.has('width_mm')
    ? requireCell(rawObj, 'width_mm', 'widthMm', parseErrors)
    : '50.0';
  st.heightMm = headerSet.has('height_mm')
    ? requireCell(rawObj, 'height_mm', 'heightMm', parseErrors)
    : '38.0';
  st.includeTagHole = parseStrictBool(rawObj.include_tag_hole, 'include_tag_hole', parseErrors, st.formatMode === 'tag');
  st.colorPalette = headerSet.has('color_palette')
    ? requireCell(rawObj, 'color_palette', 'colorPalette', parseErrors).toLowerCase()
    : 'classic_bw';

  st.insertionInstructions = requireCell(rawObj, 'insertion_instructions', 'insertionInstructions', parseErrors);
  return st;
}

function evalRowRecord(record, shared, rules) {
  const structuralErrors = [...(record.structuralErrors || [])];
  const parseErrors = [];
  const headerSet = new Set(record.headerCols || Object.keys(record.rawObj || {}));
  const state = buildRowState(record.rawObj, headerSet, shared, parseErrors);
  const csvRowErrors = [...structuralErrors, ...parseErrors];
  const compliance = evaluateCompliance(state, rules);
  // Deduplicate identical (code, field) between parseErrors and evaluateCompliance
  const seen = new Set(csvRowErrors.map((e) => `${e.code}:${e.field}`));
  const merged = [...csvRowErrors];
  for (const e of compliance.errors) {
    const key = `${e.code}:${e.field}`;
    if (!seen.has(key)) { seen.add(key); merged.push(e); }
  }
  return {
    ...record,
    structuralErrors,
    csvRowErrors,
    state: compliance.state,
    compliance,
    errors: merged,
    warnings: compliance.warnings,
    ready: merged.length === 0
  };
}

export function parseBatchCsv(csvText, sharedHeader, rules) {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { ok: false, fatalError: 'CSV must include a header row plus at least 1 SKU row (0 data rows found).', rows: [] };
  }
  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const requiredCols = [
    'sku_id', 'manufacturer_name', 'manufacturer_city_state', 'model_id', 'production_date_code',
    ...FREQ9.map((f) => `att_${f}`), ...FREQ9.map((f) => `sd_${f}`), 'insertion_instructions'
  ];
  const missing = requiredCols.filter((c) => !headers.includes(c));
  if (missing.length > 0) {
    return { ok: false, fatalError: `Missing required CSV column(s): ${missing.join(', ')}.`, rows: [] };
  }
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_BATCH_ROWS) {
    return { ok: false, fatalError: `Batch limit is ${MAX_BATCH_ROWS} SKUs (received ${dataRows.length}). Split CSV into <=${MAX_BATCH_ROWS}-row batches.`, rows: [] };
  }
  const rows = dataRows.map((cols, idx) => {
    const structuralErrors = [];
    if (cols.length > headers.length) {
      structuralErrors.push({ code: 'CSV_EXTRA_COLS', field: 'csv', msg: `Row has ${cols.length} columns (expected ${headers.length}).` });
    }
    const rawObj = {};
    headers.forEach((h, i) => { rawObj[h] = cols[i] !== undefined ? cols[i] : ''; });
    const rawSku = String(rawObj.sku_id ?? '').trim();
    return evalRowRecord({
      rowIndex: idx + 1,
      skuId: rawSku || `(blank row ${idx + 1})`,
      headerCols: headers,
      rawObj,
      structuralErrors,
      csvRowErrors: []
    }, sharedHeader || {}, rules);
  });
  return { ok: true, fatalError: '', rows };
}

export function reevaluateBatchRows(existingRows, sharedHeader, rules) {
  return existingRows.map((rec) => evalRowRecord(rec, sharedHeader || {}, rules));
}
