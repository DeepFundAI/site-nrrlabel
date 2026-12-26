// Single-Source Secondary Supporting Information Card Geometry (40 CFR § 211.204-4(a)-(f))
// Shared by Secondary Card CMYK PDF, US Letter Proof PDF, and Vector SVG
import { FREQ9 } from './nrr-math.mjs';
import { wrapText, wrapStyledRuns } from './text-metrics.mjs';

export const CARD_W = 288; // 4.00" (101.6 mm)
export const CARD_H = 396; // 5.50" (139.7 mm)

export function buildSecondaryCardLayout(st, computed, rules) {
  const padX = 11;
  const innerW = CARD_W - padX * 2;
  const overflows = [];
  const sections = [];
  let y = 12;

  // Header strip
  const headerLines = wrapText(
    `SUPPORTING INFORMATION — 40 CFR § 211.204-4  |  ${st.modelId || ''}`,
    innerW, 7.6, true
  );
  sections.push({ type: 'header', lines: headerLines, x: padX, y, fs: 7.6, lineH: 9.2 });
  y += headerLines.length * 9.2 + 4;

  const subLine = `${st.manufacturerName || ''} (${st.manufacturerCityState || ''})  ·  SKU: ${st.skuId || st.modelId || 'N/A'}`;
  const subWrapped = wrapText(subLine, innerW, 6.2, false);
  sections.push({ type: 'sub', lines: subWrapped, x: padX, y, fs: 6.2, lineH: 7.6 });
  y += subWrapped.length * 7.6 + 5;

  // (a) 9-Frequency Attenuation & SD Table + Calculated/Labeled NRR + Multi-Position Bold Table
  const testStdLabel = st.testStandard === 'ANSI_Z24_22_1957' ? 'ANSI Z24.22-1957' : 'ANSI S3.19-1974';
  const titleALines = wrapText(
    `(a) Attenuation (${testStdLabel}) — Computed NRR: ${computed.nrrCalc ? computed.nrrCalc.computedNrr : '-'} dB | Labeled: ${computed.labeledNrr} dB`,
    innerW, 6.2, true
  );
  sections.push({ type: 'para', lines: titleALines, x: padX, y, fs: 6.2, lineH: 7.5, bold: true });
  y += titleALines.length * 7.5 + 3;

  const tableY = y;
  const tableRowH = 12.2;
  const col0W = 54;
  const freqColW = (innerW - col0W) / 9;
  sections.push({
    type: 'attTable',
    x: padX, y: tableY, w: innerW, rowH: tableRowH, col0W, freqColW,
    freqs: FREQ9,
    att9: computed.att9,
    sd9: computed.sd9
  });
  y = tableY + tableRowH * 3 + 5;

  if (st.testStandard === 'ANSI_Z24_22_1957') {
    const zLines = wrapText(rules.statutoryVerbatim.z2422Disclosure, innerW, 6.0, false);
    sections.push({ type: 'para', lines: zLines, x: padX, y, fs: 6.0, lineH: 7.2, bold: false });
    y += zLines.length * 7.2 + 3.5;
  }

  if (st.isMultiPosition && computed.altPositions.length > 0) {
    const posSummary = `Multi-Position Headband (§ 211.204-4(a)): Primary (Worst-Case) ${st.worstPositionName}: NRR ${computed.labeledNrr} dB  |  Higher Positions: `
      + computed.altPositions.map((p) => `${p.name}: NRR ${p.nrr} dB`).join(' · ');
    const posLines = wrapText(posSummary, innerW, 6.2, true);
    sections.push({ type: 'multiPosBold', lines: posLines, x: padX, y, fs: 6.2, lineH: 7.6 });
    y += posLines.length * 7.6 + 4.5;
  }

  // (b) Verbatim 92 dBA Example + <500 Hz Caution
  sections.push({ type: 'sectionTitle', text: '(b) Noise Level Estimate Example & Caution (§ 211.204-4(b))', x: padX, y, fs: 6.4 });
  y += 8.8;
  const leadLines = wrapText(rules.statutoryVerbatim.sec204_4_b_lead, innerW, 6.0, false);
  sections.push({ type: 'para', lines: leadLines, x: padX, y, fs: 6.0, lineH: 7.2, bold: false });
  y += leadLines.length * 7.2 + 2.5;

  const exLines = [
    'Example: 1. The environmental noise level as measured at the ear is 92 dBA.',
    `2. The NRR is ${computed.labeledNrr} decibels (dB).`,
    `3. The level of noise entering the ear is approximately equal to [92 dB(A) - ${computed.labeledNrr}] = ${computed.exampleAt92Dba} dB(A).`
  ];
  const exWrapped = exLines.flatMap((l) => wrapText(l, innerW - 6, 6.0, false));
  sections.push({ type: 'para', lines: exWrapped, x: padX + 5, y, fs: 6.0, lineH: 7.2, bold: false });
  y += exWrapped.length * 7.2 + 2.5;

  const cautLines = wrapText(`Caution: ${rules.statutoryVerbatim.sec204_4_b_caution}`, innerW, 6.0, true);
  sections.push({ type: 'para', lines: cautLines, x: padX, y, fs: 6.0, lineH: 7.2, bold: true });
  y += cautLines.length * 7.2 + 5;

  // (c) Month and Year of Production / Lot Code
  const prodLines = wrapText(`(c) Production Month & Year / Lot Code: ${st.productionDateCode || ''}`, innerW, 6.2, true);
  sections.push({ type: 'para', lines: prodLines, x: padX, y, fs: 6.2, lineH: 7.5, bold: true });
  y += prodLines.length * 7.5 + 4.5;

  // (d) Verbatim Improper Fit Warning
  const fitWarnLines = wrapText(`(d) ${rules.statutoryVerbatim.sec204_4_d}`, innerW, 6.1, true);
  sections.push({ type: 'para', lines: fitWarnLines, x: padX, y, fs: 6.1, lineH: 7.4, bold: true });
  y += fitWarnLines.length * 7.4 + 4.5;

  // (e) Insertion / Placement Instructions
  sections.push({ type: 'sectionTitle', text: '(e) Proper Insertion / Placement Instructions (§ 211.204-4(e))', x: padX, y, fs: 6.4 });
  y += 8.6;
  const instrLines = wrapText(st.insertionInstructions || '', innerW, 6.0, false);
  sections.push({ type: 'para', lines: instrLines, x: padX, y, fs: 6.0, lineH: 7.2, bold: false });
  y += instrLines.length * 7.2 + 5;

  // (f) Verbatim Impulsive Noise Statement with italicized continuous & impulsive
  const v = rules.statutoryVerbatim;
  const runsF = [
    { text: '(f) ', bold: true, italic: false },
    { text: v.sec204_4_f_before1, bold: false, italic: false },
    { text: v.sec204_4_f_italic1, bold: false, italic: true },
    { text: v.sec204_4_f_mid, bold: false, italic: false },
    { text: v.sec204_4_f_italic2, bold: false, italic: true },
    { text: v.sec204_4_f_after2, bold: false, italic: false }
  ];
  const styledLinesF = wrapStyledRuns(runsF, innerW, 6.0);
  sections.push({ type: 'styledPara', styledLines: styledLinesF, x: padX, y, fs: 6.0, lineH: 7.3 });
  y += styledLinesF.length * 7.3 + 8;

  if (y > CARD_H - 8) {
    overflows.push({
      code: 'TEXT_OVERFLOW',
      field: 'insertionInstructions',
      msg: `Secondary Supporting Card (§ 211.204-4) exceeds 4.0" x 5.5" card height (${y.toFixed(1)} pt > ${CARD_H - 8} pt). Shorten insertion instructions.`
    });
  }

  return { widthPt: CARD_W, heightPt: CARD_H, padX, innerW, contentBottomY: y, sections, overflows };
}
