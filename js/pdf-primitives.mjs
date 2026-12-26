// Zero-dependency ISO 32000-1 Native DeviceCMYK Vector PDF 1.4 Primitives for NRRLabel Local v1.0.1
// STRICT: Emits ONLY DeviceCMYK operators (k/K) — ZERO DeviceRGB (rg/RG); explicit 100 Tz in EVERY BT...ET
import { measureTextPt } from './text-metrics.mjs';
import { encodePdfWinAnsi } from './winansi.mjs';

export function f(n) { return Number(n).toFixed(2); }
export function fSize(n) {
  const s = Number(n).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return s.includes('.') ? s : `${s}.00`;
}

export const CMYK_MAP = {
  black: '0 0 0 1',
  white: '0 0 0 0',
  yellow: '0 0.08 1 0',
  amber: '0 0.28 1 0',
  navy: '1 0.72 0.20 0.55',
  gray: '0 0 0 0.45',
  lightGray: '0 0 0 0.12',
  softBg: '0 0 0 0.04',
  red: '0 0.92 0.85 0.15'
};

export function cmykTuple(tokenOrRaw) {
  if (!tokenOrRaw) return CMYK_MAP.black;
  if (CMYK_MAP[tokenOrRaw]) return CMYK_MAP[tokenOrRaw];
  if (/^\d/.test(String(tokenOrRaw))) return String(tokenOrRaw);
  return CMYK_MAP.black;
}

export function drawTextCmyk(ops, x, topY, text, fs, style, colorToken, pageH, align = 'left', scaleX = 1.0) {
  const display = String(text ?? '');
  if (!display) return;
  const encoded = encodePdfWinAnsi(display);
  const bold = style === true || style === 'bold';
  const italic = style === 'italic';
  const fontKey = bold ? 'F2' : italic ? 'F3' : 'F1';
  let tx = x;
  if (align === 'center') tx = x - measureTextPt(display, fs, bold, scaleX) / 2;
  else if (align === 'right') tx = x - measureTextPt(display, fs, bold, scaleX);
  const tzPct = Math.round(scaleX * 100);
  ops.push(`BT /${fontKey} ${fSize(fs)} Tf ${tzPct} Tz ${cmykTuple(colorToken)} k ${f(tx)} ${f(pageH - topY)} Td (${encoded}) Tj ET`);
}

export function drawLineCmyk(ops, x1, topY1, x2, topY2, width, colorToken, pageH, dash = '') {
  const dashOp = dash ? `[${dash}] 0 d ` : '';
  ops.push(`q ${cmykTuple(colorToken)} K ${f(width)} w ${dashOp}${f(x1)} ${f(pageH - topY1)} m ${f(x2)} ${f(pageH - topY2)} l S Q`);
}

export function drawRectCmyk(ops, x, topY, w, h, { fill = '', stroke = '', strokeWidth = 0.8, dash = '' } = {}, pageH) {
  const py = pageH - topY - h;
  ops.push('q');
  if (fill) ops.push(`${cmykTuple(fill)} k`);
  if (stroke) ops.push(`${cmykTuple(stroke)} K ${f(strokeWidth)} w`);
  if (dash) ops.push(`[${dash}] 0 d`);
  const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
  ops.push(`${f(x)} ${f(py)} ${f(w)} ${f(h)} re ${op}`);
  ops.push('Q');
}

function buildRoundedRectPath(x, topY, w, h, r, pageH) {
  const k = 0.55228475 * r;
  const y0 = pageH - topY;
  const y1 = pageH - topY - h;
  return [
    `${f(x + r)} ${f(y0)} m`,
    `${f(x + w - r)} ${f(y0)} l`,
    `${f(x + w - r + k)} ${f(y0)} ${f(x + w)} ${f(y0 - r + k)} ${f(x + w)} ${f(y0 - r)} c`,
    `${f(x + w)} ${f(y1 + r)} l`,
    `${f(x + w)} ${f(y1 + r - k)} ${f(x + w - r + k)} ${f(y1)} ${f(x + w - r)} ${f(y1)} c`,
    `${f(x + r)} ${f(y1)} l`,
    `${f(x + r - k)} ${f(y1)} ${f(x)} ${f(y1 + r - k)} ${f(x)} ${f(y1 + r)} c`,
    `${f(x)} ${f(y0 - r)} l`,
    `${f(x)} ${f(y0 - r + k)} ${f(x + r - k)} ${f(y0)} ${f(x + r)} ${f(y0)} c`
  ].join(' ');
}

export function pushRoundedRectClip(ops, x, topY, w, h, r, pageH) {
  ops.push('q');
  ops.push(`${buildRoundedRectPath(x, topY, w, h, r, pageH)} h W n`);
}

export function popGraphicsState(ops) { ops.push('Q'); }

export function drawRoundedRectCmyk(ops, x, topY, w, h, r, { fill = '', stroke = '', strokeWidth = 1.2 } = {}, pageH) {
  ops.push('q');
  if (fill) ops.push(`${cmykTuple(fill)} k`);
  if (stroke) ops.push(`${cmykTuple(stroke)} K ${f(strokeWidth)} w`);
  const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
  ops.push(`${buildRoundedRectPath(x, topY, w, h, r, pageH)} h ${op}`);
  ops.push('Q');
}

export function drawPolygonCmyk(ops, pts, fillToken, pageH) {
  if (!pts || pts.length < 3) return;
  ops.push('q');
  ops.push(`${cmykTuple(fillToken)} k`);
  const cmds = pts.map(([px, py], i) => `${f(px)} ${f(pageH - py)} ${i === 0 ? 'm' : 'l'}`).join(' ');
  ops.push(`${cmds} h f`);
  ops.push('Q');
}

export function drawCircleCmyk(ops, cx, topCy, r, { fill = '', stroke = '', strokeWidth = 0.8 } = {}, pageH) {
  const cy = pageH - topCy;
  const k = 0.55228475 * r;
  ops.push('q');
  if (fill) ops.push(`${cmykTuple(fill)} k`);
  if (stroke) ops.push(`${cmykTuple(stroke)} K ${f(strokeWidth)} w`);
  const segs = [
    `${f(cx + r)} ${f(cy)} m`,
    `${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c`,
    `${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c`,
    `${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c`,
    `${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c`
  ];
  const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
  ops.push(`${segs.join(' ')} h ${op}`);
  ops.push('Q');
}

export function assemblePdfDocument(pages) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const pg of pages) {
    const stream = pg.ops.join('\n') + '\n';
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(pg.w)} ${f(pg.h)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pid);
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(byteLen);
    const block = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(block);
    byteLen += block.length;
  }
  const xrefPos = byteLen;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const text = chunks.join('');
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}
