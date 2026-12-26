// Offline Download Helpers & Strict Whitelist JSON Importer for NRRLabel Local v1.0.1
import { FREQ9 } from './nrr-math.mjs';
import {
  createBlankState, VALID_DEVICE_TYPES, VALID_TEST_STANDARDS,
  VALID_FORMAT_MODES, VALID_SIZE_PRESETS, VALID_COLOR_PALETTES
} from './nrr-engine.mjs';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function sanitizeFilename(name) {
  const clean = String(name || 'nrrlabel').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return (clean || 'nrrlabel').slice(0, 48);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadPdfBytes(bytes, filename) {
  triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), filename);
}
export function downloadSvgFile(svgText, filename) {
  triggerBlobDownload(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), filename);
}
export function downloadJsonFile(obj, filename) {
  triggerBlobDownload(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' }), filename);
}
export function downloadCsvText(csvText, filename) {
  triggerBlobDownload(new Blob([csvText], { type: 'text/csv;charset=utf-8' }), filename);
}

export function downloadPng300Dpi(svgText, widthPt, heightPt, filename) {
  const scale = 300 / 72;
  const pxW = Math.round(widthPt * scale);
  const pxH = Math.round(heightPt * scale);
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = pxW;
        canvas.height = pxH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pxW, pxH);
        ctx.drawImage(img, 0, 0, pxW, pxH);
        URL.revokeObjectURL(url);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return reject(new Error('Canvas PNG encoding failed.'));
          triggerBlobDownload(pngBlob, filename);
          resolve({ width: pxW, height: pxH });
        }, 'image/png');
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG rasterization failed.'));
    };
    img.src = url;
  });
}

const STRING_KEYS = [
  'skuId', 'deviceType', 'manufacturerName', 'manufacturerCityState', 'modelId', 'productionDateCode',
  'testStandard', ...FREQ9.map((h) => `att${h}`), ...FREQ9.map((h) => `sd${h}`),
  'labeledNrrOverride', 'worstPositionName', 'altPos1Name', 'altPos1Nrr', 'altPos2Name', 'altPos2Nrr',
  'formatMode', 'panelWidthMm', 'panelHeightMm', 'sizePreset', 'widthMm', 'heightMm',
  'colorPalette', 'fgC', 'fgM', 'fgY', 'fgK', 'bgC', 'bgM', 'bgY', 'bgK', 'insertionInstructions'
];
const BOOL_KEYS = ['isMultiPosition', 'includeTagHole'];

export function parseImportedNrrJson(rawText) {
  let doc;
  try { doc = JSON.parse(rawText); } catch { throw new Error('Invalid JSON syntax.'); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('Root JSON must be a non-empty object.');
  if (Object.keys(doc).length === 0) throw new Error('Empty JSON object {} rejected. Prior workbench state preserved.');
  if (doc.format !== 'nrrlabel-local-v1') throw new Error('Unsupported JSON format (expected "nrrlabel-local-v1").');
  if (!doc.state || typeof doc.state !== 'object' || Array.isArray(doc.state) || Object.keys(doc.state).length === 0) {
    throw new Error('Missing or empty "state" object.');
  }

  const src = doc.state;
  const allowed = new Set([...STRING_KEYS, ...BOOL_KEYS]);
  for (const k of Object.keys(src)) {
    if (!allowed.has(k)) throw new Error(`Unknown state property "${k}".`);
  }
  if (!src.manufacturerName && !src.modelId && !src.skuId) {
    throw new Error('State must include at least one identifier ("manufacturerName", "modelId", or "skuId").');
  }

  const out = createBlankState();
  for (const k of STRING_KEYS) {
    if (src[k] !== undefined) {
      if (typeof src[k] !== 'string' && typeof src[k] !== 'number') {
        throw new Error(`Field "${k}" must be a scalar string or number.`);
      }
      out[k] = String(src[k]);
    }
  }
  for (const k of BOOL_KEYS) {
    if (src[k] !== undefined) {
      if (typeof src[k] !== 'boolean') throw new Error(`Field "${k}" must be a strict boolean.`);
      out[k] = src[k];
    }
  }

  if (!VALID_DEVICE_TYPES.includes(out.deviceType)) throw new Error(`Invalid deviceType "${out.deviceType}".`);
  if (!VALID_TEST_STANDARDS.includes(out.testStandard)) throw new Error(`Invalid testStandard "${out.testStandard}".`);
  if (!VALID_FORMAT_MODES.includes(out.formatMode)) throw new Error(`Invalid formatMode "${out.formatMode}".`);
  if (!VALID_SIZE_PRESETS.includes(out.sizePreset)) throw new Error(`Invalid sizePreset "${out.sizePreset}".`);
  if (!VALID_COLOR_PALETTES.includes(out.colorPalette)) throw new Error(`Invalid colorPalette "${out.colorPalette}".`);
  return { state: out };
}
