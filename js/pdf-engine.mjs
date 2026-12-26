// Native DeviceCMYK Vector PDF 1.4 Export Engine for NRRLabel Local v1.0.1
// Exports: (1) 1:1 Primary NRR Label PDF, (2) Secondary Supporting Card PDF, (3) US Letter Proof PDF, (4) Batch Multi-Page PDF
import { PT_PER_MM, wrapText } from './text-metrics.mjs';
import {
  assemblePdfDocument, drawTextCmyk, drawLineCmyk, drawRectCmyk
} from './pdf-primitives.mjs';
import { renderPrimaryLabelOps, renderSecondaryCardOps } from './pdf-label-render.mjs';

const LETTER_W = 612; // 8.5"
const LETTER_H = 792; // 11.0"

function drawRulerH(ops, x, y, mm, label, pageH) {
  const lenPt = mm * PT_PER_MM;
  drawLineCmyk(ops, x, y, x + lenPt, y, 0.7, 'black', pageH);
  drawLineCmyk(ops, x, y - 3.5, x, y + 3.5, 0.7, 'black', pageH);
  drawLineCmyk(ops, x + lenPt, y - 3.5, x + lenPt, y + 3.5, 0.7, 'black', pageH);
  for (let m = 10; m < mm; m += 10) {
    const tx = x + m * PT_PER_MM;
    drawLineCmyk(ops, tx, y - 2, tx, y + 2, 0.45, 'gray', pageH);
  }
  drawTextCmyk(ops, x + lenPt / 2, y + 10.5, label, 6.5, 'bold', 'black', pageH, 'center');
}

function drawRulerV(ops, x, y, mm, label, pageH) {
  const lenPt = mm * PT_PER_MM;
  drawLineCmyk(ops, x, y, x, y + lenPt, 0.7, 'black', pageH);
  drawLineCmyk(ops, x - 3.5, y, x + 3.5, y, 0.7, 'black', pageH);
  drawLineCmyk(ops, x - 3.5, y + lenPt, x + 3.5, y + lenPt, 0.7, 'black', pageH);
  drawTextCmyk(ops, x - 5, y + lenPt / 2 + 2.5, label, 6.2, 'bold', 'black', pageH, 'right');
}

function drawNrrScale0To30(ops, x, y, w, labeledNrr, pageH) {
  drawTextCmyk(ops, x, y, '0-30 NRR Scale (§ 211.204-1(c))', 6.4, 'bold', 'black', pageH);
  const barY = y + 6;
  drawRectCmyk(ops, x, barY, w, 7, { fill: 'softBg', stroke: 'black', strokeWidth: 0.5 }, pageH);
  const clamped = Math.max(0, Math.min(35, labeledNrr));
  const fillW = Math.min(w, (clamped / 30) * w);
  drawRectCmyk(ops, x, barY, fillW, 7, { fill: 'black' }, pageH);
  [0, 10, 20, 30].forEach((tick) => {
    const tx = x + (tick / 30) * w;
    drawLineCmyk(ops, tx, barY + 7, tx, barY + 10.5, 0.5, 'black', pageH);
    drawTextCmyk(ops, tx, barY + 17.5, String(tick), 6.0, false, 'gray', pageH, tick === 0 ? 'left' : tick === 30 ? 'right' : 'center');
  });
  drawTextCmyk(ops, x + w, y, `Labeled: ${labeledNrr} dB`, 6.4, 'bold', 'black', pageH, 'right');
}

function drawStep1To9AuditTable(ops, compliance, x, y, w, pageH) {
  const calc = compliance.computed.nrrCalc;
  drawTextCmyk(ops, x, y, '40 CFR § 211.207 Figure 2 — Exact 7-Band NRR Audit Table (Step 1-9)', 7.4, 'bold', 'black', pageH);
  const ty = y + 6;
  const rh = 12.2;
  const weights = [48, 36, 40, 44, 46, 52];
  const wSum = weights.reduce((a, b) => a + b, 0);
  const cols = weights.map((wt) => (wt / wSum) * w);
  const headers = ['Band (Hz)', 'Step 5 A', 'Step 6 M', 'Step 7 2SD', 'Net (M-2SD)', 'Step 8 L_i'];
  drawRectCmyk(ops, x, ty, w, rh, { fill: 'lightGray', stroke: 'black', strokeWidth: 0.5 }, pageH);
  let cx = x;
  headers.forEach((h, i) => {
    const cw = i === headers.length - 1 ? w - (cx - x) : cols[i];
    if (i > 0) drawLineCmyk(ops, cx, ty, cx, ty + rh, 0.45, 'black', pageH);
    drawTextCmyk(ops, cx + cw / 2, ty + 9.5, h, 5.8, 'bold', 'black', pageH, 'center');
    cx += cw;
  });

  calc.bands.forEach((b, ri) => {
    const ry = ty + (ri + 1) * rh;
    drawRectCmyk(ops, x, ry, w, rh, { stroke: 'black', strokeWidth: 0.45 }, pageH);
    const vals = [b.label, b.step5.toFixed(1), b.mean7.toFixed(1), b.twoSd7.toFixed(1), b.netProtection.toFixed(1), b.protectedLevel1Dec.toFixed(1)];
    cx = x;
    vals.forEach((v, i) => {
      const cw = i === vals.length - 1 ? w - (cx - x) : cols[i];
      if (i > 0) drawLineCmyk(ops, cx, ry, cx, ry + rh, 0.45, 'black', pageH);
      drawTextCmyk(ops, cx + cw / 2, ry + 9.5, v, 6.0, i === 0 ? 'bold' : false, 'black', pageH, 'center');
      cx += cw;
    });
  });

  let sumY = ty + 8 * rh + 10;
  const summarySpecs = [
    { text: `Step 3 C-Weighted Constant: ${calc.step3ConstantDb.toFixed(1)} dB  |  Step 8 Log-Sum (1 dec): ${calc.step8Rounded.toFixed(1)} dB`, bold: false },
    { text: `Step 9 Unrounded = 107.9 - ${calc.step8Rounded.toFixed(1)} - 3.0 = ${calc.unroundedNrr.toFixed(1)} dB -> Half-Down NRR: ${calc.computedNrr} dB`, bold: true },
    { text: `Labeled NRR: ${compliance.computed.labeledNrr} dB  |  92 dBA Example Output: ${compliance.computed.exampleAt92Dba} dB(A)`, bold: false }
  ];
  for (const sp of summarySpecs) {
    const wrapped = wrapText(sp.text, w, 6.2, sp.bold);
    for (const ln of wrapped) {
      drawTextCmyk(ops, x, sumY, ln, 6.2, sp.bold ? 'bold' : false, 'black', pageH);
      sumY += 9.4;
    }
  }
  return sumY;
}

function drawProofHeader(ops, compliance, padX, usableW, pageTag = '') {
  const st = compliance.state;
  const L = compliance.primaryLayout;
  const suffix = pageTag ? `  |  ${pageTag}` : '';
  const titleText = `NRRLabel Local v1.0.1 — US EPA 40 CFR Part 211 Prepress Proof${suffix}  |  SKU: ${st.skuId || st.modelId || 'N/A'}`;
  const subText = `${st.manufacturerName} (${st.manufacturerCityState}) · Model: ${st.modelId} · Primary: ${L.widthMm.toFixed(1)}x${L.heightMm.toFixed(1)} mm (${st.formatMode}) · Palette Contrast: ${compliance.computed.palette.contrast}:1`;
  const titleLines = wrapText(titleText, usableW - 16, 9.2, true);
  const subLines = wrapText(subText, usableW - 16, 6.8, false);
  const barH = 10 + titleLines.length * 11.2 + subLines.length * 8.6 + 6;
  drawRectCmyk(ops, padX, 24, usableW, barH, { fill: 'navy' }, LETTER_H);
  let hy = 24 + 13;
  for (const ln of titleLines) {
    drawTextCmyk(ops, padX + 8, hy, ln, 9.2, 'bold', 'white', LETTER_H);
    hy += 11.2;
  }
  for (const ln of subLines) {
    drawTextCmyk(ops, padX + 8, hy, ln, 6.8, false, 'yellow', LETTER_H);
    hy += 8.6;
  }
  return 24 + barH + 14;
}

function drawProofFooter(ops, padX, usableW, footerTop) {
  drawRectCmyk(ops, padX, footerTop, usableW, 28, { fill: 'softBg', stroke: 'black', strokeWidth: 0.5 }, LETTER_H);
  const discLines = wrapText(
    'DISCLAIMER: Independent 40 CFR Part 211 prepress & NRR calculation aid (Not affiliated with or endorsed by U.S. EPA). Does NOT replace ANSI S3.19-1974 accredited acoustic laboratory testing or §§ 211.210 / 211.212 compliance verification.',
    usableW - 12, 6.2, true
  );
  discLines.forEach((ln, i) => {
    drawTextCmyk(ops, padX + 6, footerTop + 10.5 + i * 8.5, ln, 6.2, 'bold', 'black', LETTER_H);
  });
}

function buildLetterProofPages(compliance) {
  const L = compliance.primaryLayout;
  const S = compliance.secondaryLayout;
  const padX = 28;
  const usableW = LETTER_W - padX * 2;
  const footerTop = LETTER_H - 46;

  // Determine whether single-page US Letter holds 1:1 Primary + Audit Table + >= 75% Secondary Card cleanly
  const probeOps = [];
  const probeTopY = drawProofHeader(probeOps, compliance, padX, usableW, '');
  const labelOx1 = padX + 34;
  const labelOy1 = probeTopY + 14;
  const tableX1 = Math.max(labelOx1 + L.wPt + 20, 290);
  const tableW1 = LETTER_W - padX - tableX1;
  const canSideBySide = L.wPt <= 232 && tableW1 >= 268;
  const estTopEnd1 = Math.max(labelOy1 + L.totalH + 72, probeTopY + 158);
  const availCardH1 = footerTop - estTopEnd1 - 16;
  const singlePageScale = Math.min(1.0, availCardH1 / S.heightPt, usableW / S.widthPt);

  if (canSideBySide && singlePageScale >= 0.75) {
    const ops = [];
    const topZoneY = drawProofHeader(ops, compliance, padX, usableW, '');
    const labelOy = topZoneY + 14;
    drawTextCmyk(ops, padX, topZoneY + 4, `1:1 Actual-Size Primary Label (${L.widthMm.toFixed(1)} x ${L.heightMm.toFixed(1)} mm · Print at 100% Scale)`, 7.5, 'bold', 'black', LETTER_H);
    renderPrimaryLabelOps(ops, compliance, labelOx1, labelOy, LETTER_H, { includeBleed: false, scale: 1.0 });
    drawRulerH(ops, labelOx1, labelOy + L.totalH + 12, 50.0, '50.0 mm Statutory Min Width Ruler (1.969")', LETTER_H);
    drawRulerV(ops, labelOx1 - 8, labelOy + L.yOff, 38.0, '38 mm', LETTER_H);

    const tableEndY = drawStep1To9AuditTable(ops, compliance, tableX1, topZoneY + 4, tableW1, LETTER_H);
    drawNrrScale0To30(ops, labelOx1, labelOy + L.totalH + 34, Math.min(220, tableX1 - labelOx1 - 16), compliance.computed.labeledNrr, LETTER_H);
    const afterTopY = Math.max(labelOy + L.totalH + 72, tableEndY + 8);

    const availCardH = Math.max(120, footerTop - afterTopY - 14);
    const cardScale = Math.min(1.0, availCardH / S.heightPt, usableW / S.widthPt);
    const cardX = padX + (usableW - S.widthPt * cardScale) / 2;
    drawTextCmyk(ops, padX, afterTopY + 2, `Secondary Supporting Information Card (40 CFR § 211.204-4(a)-(f) · Scale ${(cardScale * 100).toFixed(0)}%)`, 7.2, 'bold', 'black', LETTER_H);
    renderSecondaryCardOps(ops, compliance, cardX, afterTopY + 8, LETTER_H, cardScale);
    drawProofFooter(ops, padX, usableW, footerTop);
    return [{ w: LETTER_W, h: LETTER_H, ops }];
  }

  // Large or Tall Label: Automatic 2-Page US Letter Proof (Zero bottom collision + 100% crisp Secondary Card)
  const ops1 = [];
  const topY1 = drawProofHeader(ops1, compliance, padX, usableW, 'Page 1 of 2');
  const maxLabelW1To1 = usableW - 36;
  const auditNeedsH = 152;
  const putAuditOnP1 = L.wPt <= maxLabelW1To1 && (topY1 + 14 + L.totalH + 74 + auditNeedsH + 12 <= footerTop);

  if (putAuditOnP1) {
    const labelOy = topY1 + 14;
    drawTextCmyk(ops1, padX, topY1 + 4, `1:1 Actual-Size Primary Label (${L.widthMm.toFixed(1)} x ${L.heightMm.toFixed(1)} mm · Print at 100% Scale)`, 7.5, 'bold', 'black', LETTER_H);
    renderPrimaryLabelOps(ops1, compliance, labelOx1, labelOy, LETTER_H, { includeBleed: false, scale: 1.0 });
    drawRulerH(ops1, labelOx1, labelOy + L.totalH + 12, 50.0, '50.0 mm Statutory Min Width Ruler (1.969")', LETTER_H);
    drawRulerV(ops1, labelOx1 - 8, labelOy + L.yOff, 38.0, '38 mm', LETTER_H);
    const scaleY = labelOy + L.totalH + 34;
    drawNrrScale0To30(ops1, labelOx1, scaleY, 240, compliance.computed.labeledNrr, LETTER_H);
    drawStep1To9AuditTable(ops1, compliance, padX, scaleY + 38, usableW, LETTER_H);
  } else {
    const labelOy = topY1 + 16;
    const maxLabelH = footerTop - labelOy - 74;
    const fits1To1 = L.wPt <= maxLabelW1To1 && L.totalH <= maxLabelH;
    const labelScale = fits1To1 ? 1.0 : Math.min(1.0, (usableW - 12) / L.wPt, maxLabelH / L.totalH);
    const renderedW = L.wPt * labelScale;
    const renderedH = L.totalH * labelScale;
    const drawOx = fits1To1 ? labelOx1 : padX + (usableW - renderedW) / 2;
    const caption = fits1To1
      ? `1:1 Actual-Size Primary Label (${L.widthMm.toFixed(1)} x ${L.heightMm.toFixed(1)} mm · Print at 100% Scale)`
      : `Scaled Preview (${Math.round(labelScale * 100)}%) — ${L.widthMm.toFixed(1)} x ${L.heightMm.toFixed(1)} mm · Use 1:1 Primary Label PDF for Full-Size Press`;
    drawTextCmyk(ops1, padX, topY1 + 4, caption, 7.3, 'bold', 'black', LETTER_H);
    renderPrimaryLabelOps(ops1, compliance, drawOx, labelOy, LETTER_H, { includeBleed: false, scale: labelScale });
    if (fits1To1) {
      drawRulerV(ops1, drawOx - 8, labelOy + L.yOff, 38.0, '38 mm', LETTER_H);
    }
    const barY = labelOy + renderedH + 16;
    drawRulerH(ops1, padX, barY + 6, 50.0, '1:1 Physical 50.0 mm Reference Ruler (1.969")', LETTER_H);
    drawNrrScale0To30(ops1, padX + 230, barY, usableW - 230, compliance.computed.labeledNrr, LETTER_H);
  }
  drawProofFooter(ops1, padX, usableW, footerTop);

  // Page 2: (Optional Step 1-9 Audit Table) + Full 100% Scale Secondary Supporting Information Card
  const ops2 = [];
  const topY2 = drawProofHeader(ops2, compliance, padX, usableW, 'Page 2 of 2');
  let secStartY = topY2 + 4;
  if (!putAuditOnP1) {
    const endAuditY = drawStep1To9AuditTable(ops2, compliance, padX, secStartY, usableW, LETTER_H);
    secStartY = endAuditY + 14;
  }
  const availCardH2 = footerTop - secStartY - 14;
  const cardScale2 = Math.min(1.0, availCardH2 / S.heightPt, usableW / S.widthPt);
  const cardX2 = padX + (usableW - S.widthPt * cardScale2) / 2;
  drawTextCmyk(ops2, padX, secStartY, `Secondary Supporting Information Card (40 CFR § 211.204-4(a)-(f) · Scale ${(cardScale2 * 100).toFixed(0)}%)`, 7.4, 'bold', 'black', LETTER_H);
  renderSecondaryCardOps(ops2, compliance, cardX2, secStartY + 10, LETTER_H, cardScale2);
  drawProofFooter(ops2, padX, usableW, footerTop);

  return [
    { w: LETTER_W, h: LETTER_H, ops: ops1 },
    { w: LETTER_W, h: LETTER_H, ops: ops2 }
  ];
}

export function generatePrimaryLabelPdf(compliance, { includeBleed = true } = {}) {
  const L = compliance.primaryLayout;
  const margin = includeBleed ? 18.0 : 0.0; // 0.125" bleed (9pt) + 9pt crop mark clearance
  const pageW = L.wPt + margin * 2;
  const pageH = L.totalH + margin * 2;
  const ops = [];
  renderPrimaryLabelOps(ops, compliance, margin, margin, pageH, { includeBleed });
  return assemblePdfDocument([{ w: pageW, h: pageH, ops }]);
}

export function generateSecondaryCardPdf(compliance) {
  const S = compliance.secondaryLayout;
  const margin = 18.0;
  const pageW = S.widthPt + margin * 2;
  const pageH = S.heightPt + margin * 2;
  const ops = [];
  renderSecondaryCardOps(ops, compliance, margin, margin, pageH, 1.0);
  return assemblePdfDocument([{ w: pageW, h: pageH, ops }]);
}

export function generateLetterProofPdf(compliance) {
  return assemblePdfDocument(buildLetterProofPages(compliance));
}

export function generateBatchProofPdf(readyRows) {
  const pages = readyRows.flatMap((r) => buildLetterProofPages(r.compliance));
  return assemblePdfDocument(pages);
}
