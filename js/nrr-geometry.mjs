// Single-Source Primary Label Geometry (40 CFR §§ 211.104-106, 211.204-1, 211.204-2 Figure 1)
// Shared by Native DeviceCMYK PDF, Vector SVG, and 300 DPI PNG — zero coordinate drift
import { PT_PER_MM, measureTextPt, wrapText } from './text-metrics.mjs';

// True vector U.S. EPA Flower Emblem polygon loops (normalized to [0..1] x [0..1] box)
// Faithful to 40 CFR § 211.104(g) / Figure 1 two-petal top blossom + center circle + twin calyx leaves
export function buildEpaFlowerPolygons(x, y, w, h) {
  const mapPts = (pts) => pts.map(([u, v]) => [x + u * w, y + v * h]);
  // Top left-to-right arched blossom crown with central notch
  const crown = mapPts([
    [0.50, 0.34], [0.43, 0.16], [0.33, 0.06], [0.22, 0.06], [0.14, 0.14], [0.13, 0.27],
    [0.20, 0.39], [0.34, 0.45], [0.50, 0.45], [0.66, 0.45], [0.80, 0.39], [0.87, 0.27],
    [0.86, 0.14], [0.78, 0.06], [0.67, 0.06], [0.57, 0.16]
  ]);
  // Center blossom dot (white knockout inside crown)
  const dot = [];
  const cx = x + 0.50 * w;
  const cy = y + 0.31 * h;
  const rx = 0.095 * w;
  const ry = 0.095 * h;
  for (let i = 0; i < 16; i += 1) {
    const a = (Math.PI * 2 * i) / 16;
    dot.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  // Left lower cupping leaf
  const leftLeaf = mapPts([
    [0.03, 0.50], [0.18, 0.49], [0.34, 0.57], [0.44, 0.72], [0.47, 0.92],
    [0.32, 0.90], [0.18, 0.81], [0.08, 0.68]
  ]);
  // Right lower cupping leaf
  const rightLeaf = mapPts([
    [0.97, 0.50], [0.82, 0.49], [0.66, 0.57], [0.56, 0.72], [0.53, 0.92],
    [0.68, 0.90], [0.82, 0.81], [0.92, 0.68]
  ]);
  // Center vertical stem wedge between leaves
  const stem = mapPts([
    [0.47, 0.52], [0.53, 0.52], [0.52, 0.95], [0.48, 0.95]
  ]);
  return { fills: [crown, leftLeaf, rightLeaf, stem], knockouts: [dot] };
}

function fitParagraphsBlock(paragraphs, maxW, maxH, startFs, minFs, bold) {
  const parts = paragraphs.map((p) => String(p || '').trim()).filter(Boolean);
  const candidates = [];
  for (let fs = startFs; fs >= minFs - 1e-6; fs -= 0.25) candidates.push(Math.max(minFs, Number(fs.toFixed(2))));
  if (candidates[candidates.length - 1] !== minFs) candidates.push(minFs);
  for (const fs of candidates) {
    const lines = parts.flatMap((p) => wrapText(p, maxW, fs, bold, 1.0));
    const lineH = fs * 1.18;
    const totalH = lines.length > 0 ? (lines.length - 1) * lineH + fs : 0;
    if (totalH <= maxH + 0.05) {
      return { ok: true, fs, lineH, lines, totalH };
    }
  }
  const lines = parts.flatMap((p) => wrapText(p, maxW, minFs, bold, 1.0));
  return { ok: false, fs: minFs, lineH: minFs * 1.18, lines, totalH: lines.length * minFs * 1.18 };
}

function fitWrappedBlock(text, maxW, maxH, startFs, minFs, bold) {
  return fitParagraphsBlock([text], maxW, maxH, startFs, minFs, bold);
}

export function buildPrimaryLabelLayout(st, computed, rules) {
  const widthMm = computed.widthMm;
  const heightMm = computed.heightMm;
  const wPt = widthMm * PT_PER_MM;
  const hPt = heightMm * PT_PER_MM;
  const sx = widthMm / 50.0;
  const sy = heightMm / 38.0;
  const s = Math.min(sx, sy);

  const hasTagTab = st.formatMode === 'tag' && Boolean(st.includeTagHole);
  const tagTabH = hasTagTab ? 9.5 * PT_PER_MM * s : 0;
  const totalH = hPt + tagTabH;
  const yOff = tagTabH;

  const cornerR = 10.2 * s;
  const borderW = 1.25 * s;
  const dividerW = 0.85 * s;

  const yDiv1 = yOff + hPt * 0.445;
  const yDiv2 = yOff + hPt * 0.675;
  const yDiv3 = yOff + hPt * 0.820;
  const overflows = [];

  // Area A (left top): Noise / Reduction / Rating (>= 8pt * s), compactly grouped by 10.6 * s & centered in Band 1
  const band1H = yDiv1 - yOff;
  const coreBand1H = 38.0 * PT_PER_MM * 0.445 * s;
  const band1OriginY = yOff + (band1H - coreBand1H) / 2;
  const fsA = Number((8.5 * s).toFixed(2));
  const aStep = 10.6 * s;
  const areaAX = 7.4 * sx;
  const aTopY = band1OriginY + 13.8 * s;
  const areaALines = [
    { text: 'Noise', x: areaAX, y: aTopY, fs: fsA, bold: true },
    { text: 'Reduction', x: areaAX, y: aTopY + aStep, fs: fsA, bold: true },
    { text: 'Rating', x: areaAX, y: aTopY + 2 * aStep, fs: fsA, bold: true }
  ];

  // Area B (right top): optional worst-case position + NRR numeral (>= 22pt * s) + DECIBELS (>= 5pt * s)
  const nrrStr = String(computed.labeledNrr);
  const hasPosHeader = Boolean(st.isMultiPosition && String(st.worstPositionName || '').trim());
  const fsRating = Number(((hasPosHeader ? 22.8 : 25.2) * s).toFixed(2));
  const fsDecibels = Number((5.3 * s).toFixed(2));
  const areaBLeft = areaAX + measureTextPt('Reduction', fsA, true, 1.0) + 4.5 * s;
  const areaBRight = wPt - 6.8 * sx;
  const areaBW = areaBRight - areaBLeft;
  const areaBCenter = areaBLeft + areaBW / 2;

  const numW = measureTextPt(nrrStr, fsRating, true, 1.0);
  const decW = measureTextPt('DECIBELS', fsDecibels, true, 1.0);
  const gapNumDec = 3.6 * s;
  const pairStart = areaBCenter - (numW + gapNumDec + decW) / 2;
  const ratingY = band1OriginY + (hasPosHeader ? 32.8 : 31.4) * s;

  let posHeader = null;
  if (hasPosHeader) {
    const posText = `${String(st.worstPositionName).trim().toUpperCase()} POSITION`;
    const maxPosW = areaBW - 2 * s;
    const startPosFs = 3.8 * s;
    const minPosFs = 2.2 * s;
    const stepPos = Math.max(0.1, 0.1 * s);
    let chosenFs = null;
    for (let fs = startPosFs; fs >= minPosFs - 1e-6; fs -= stepPos) {
      const cand = Math.max(minPosFs, Number(fs.toFixed(2)));
      if (measureTextPt(posText, cand, true, 1.0) <= maxPosW) {
        chosenFs = cand;
        break;
      }
    }
    const minPosFixed = Number(minPosFs.toFixed(2));
    if (chosenFs === null && measureTextPt(posText, minPosFixed, true, 1.0) <= maxPosW) {
      chosenFs = minPosFixed;
    }
    if (chosenFs === null) {
      overflows.push({
        code: 'TEXT_OVERFLOW',
        field: 'worstPositionName',
        msg: `Worst-case position "${st.worstPositionName}" overflows top of Area B at minimum ${minPosFixed.toFixed(1)} pt (${(areaBW / PT_PER_MM).toFixed(1)} mm available). Shorten text or enlarge label.`
      });
      chosenFs = minPosFixed;
    }
    posHeader = { text: posText, x: areaBCenter, y: band1OriginY + 8.0 * s, fs: chosenFs, bold: true, align: 'center' };
  }

  const fsABFooter = Number((4.2 * s).toFixed(2));
  const abFooter = {
    text: rules.statutoryVerbatim.areaABFooter,
    x: areaBCenter,
    y: band1OriginY + 43.2 * s,
    fs: fsABFooter,
    bold: true,
    align: 'center'
  };

  // Area C (4 verbatim lines centered, >= 4pt * s), compactly grouped by 5.3 * s & centered in Band 2
  const band2H = yDiv2 - yDiv1;
  const fsC = Number((4.15 * s).toFixed(2));
  const cStep = 5.3 * s;
  const cBlockH = 3 * cStep + fsC;
  const cTopBase = yDiv1 + (band2H - cBlockH) / 2 + fsC * 0.85;
  const areaCLines = rules.statutoryVerbatim.areaC.map((line, i) => ({
    text: line, x: wPt / 2, y: cTopBase + i * cStep, fs: fsC, bold: true, align: 'center'
  }));

  // Area D (left: Manufacturer Name + City, State) & Area E (right: Model No.) — >= 2pt * s
  const band3H = yDiv3 - yDiv2;
  const band3PadY = 1.6 * s;
  const minDE = Number((2.1 * s).toFixed(2));
  const startDE = Number((4.0 * s).toFixed(2));
  const areaDX = 6.4 * sx;
  const areaDW = wPt * 0.51;
  const areaEX = wPt - 6.4 * sx;
  const areaEW = wPt * 0.36;

  const fitD = fitParagraphsBlock(
    [st.manufacturerName, st.manufacturerCityState],
    areaDW, band3H - 2 * band3PadY, startDE, minDE, true
  );
  if (!fitD.ok) {
    overflows.push({
      code: 'TEXT_OVERFLOW',
      field: 'manufacturerName',
      msg: `Area D manufacturer name + city/state overflows band height at minimum ${minDE.toFixed(1)} pt. Shorten text or enlarge label.`
    });
  }
  const dStartY = yDiv2 + (band3H - fitD.totalH) / 2 + fitD.fs * 0.85;
  const areaDLines = fitD.lines.map((t, i) => ({
    text: t, x: areaDX, y: dStartY + i * fitD.lineH, fs: fitD.fs, bold: true, align: 'left'
  }));

  const modelText = String(st.modelId || '').trim();
  const fitE = fitWrappedBlock(modelText, areaEW, band3H - 2 * band3PadY, startDE, minDE, true);
  if (!fitE.ok) {
    overflows.push({
      code: 'TEXT_OVERFLOW',
      field: 'modelId',
      msg: `Area E model/type ID overflows band height at minimum ${minDE.toFixed(1)} pt. Shorten text or enlarge label.`
    });
  }
  const eStartY = yDiv2 + (band3H - fitE.totalH) / 2 + fitE.fs * 0.85;
  const areaELines = fitE.lines.map((t, i) => ({
    text: t, x: areaEX, y: eStartY + i * fitE.lineH, fs: fitE.fs, bold: true, align: 'right'
  }));

  // Band 4: Area F (left), Area G (vector EPA flower + EPA wordmark), Area H (right)
  const band4H = yOff + hPt - yDiv3;
  const fsF = Number((2.95 * s).toFixed(2));
  const fsH = Number((2.85 * s).toFixed(2));
  const fStep = 3.7 * s;
  const fBlockH = 2 * fStep + fsF;
  const fStartY = yDiv3 + (band4H - fBlockH) / 2 + fsF * 0.85;
  const areaFLines = rules.statutoryVerbatim.areaF.map((t, i) => ({
    text: t, x: 7.8 * sx, y: fStartY + i * fStep, fs: fsF, bold: true, align: 'left'
  }));

  const flowerSize = 11.4 * s;
  const flowerX = 43.2 * sx;
  const flowerY = yDiv3 + (band4H - flowerSize) / 2;
  const epaFlower = buildEpaFlowerPolygons(flowerX, flowerY, flowerSize * 1.08, flowerSize);
  const epaWordmark = {
    text: 'EPA',
    x: flowerX + flowerSize * 1.15,
    y: flowerY + flowerSize * 0.895,
    fs: Number((10.4 * s).toFixed(2)),
    bold: true,
    align: 'left'
  };

  const areaHLines = rules.statutoryVerbatim.areaH.map((t, i) => ({
    text: t, x: 81.2 * sx, y: fStartY + i * fStep, fs: fsH, bold: true, align: 'left'
  }));

  const tagHole = hasTagTab
    ? { cx: wPt / 2, cy: tagTabH * 0.46, r: 2.3 * PT_PER_MM * s, tabW: wPt, tabH: tagTabH }
    : null;

  return {
    widthMm, heightMm, wPt, hPt, totalH, yOff, s, sx, sy,
    cornerR, borderW, dividerW,
    dividers: [yDiv1, yDiv2, yDiv3],
    hasTagTab, tagHole,
    areaALines, posHeader,
    ratingNum: { text: nrrStr, x: pairStart, y: ratingY, fs: fsRating, bold: true, align: 'left' },
    decibels: { text: 'DECIBELS', x: pairStart + numW + gapNumDec, y: ratingY - fsRating * 0.36, fs: fsDecibels, bold: true, align: 'left' },
    abFooter, areaCLines, areaDLines, areaELines,
    areaFLines, epaFlower, epaFlowerBox: { x: flowerX, y: flowerY, w: flowerSize * 1.08, h: flowerSize }, epaWordmark, areaHLines,
    minFontsApplied: {
      areaA: fsA, areaBRating: fsRating, areaBDecibels: fsDecibels,
      areaABFooter: fsABFooter, areaC: fsC, areaD: fitD.fs, areaE: fitE.fs, areaF: fsF, areaH: fsH
    },
    overflows
  };
}
