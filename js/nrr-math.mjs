// Exact 40 CFR § 211.207 Figure 2 NRR Calculation Engine + § 211.106(a) CMYK Contrast Math
// STRICT: Exact scaled-tenths integer math for Step 9 + Half-Down (.5 -> lower integer) per § 211.207

export const FREQ9 = [125, 250, 500, 1000, 2000, 3150, 4000, 6300, 8000];
export const BANDS7 = [
  { hz: 125, label: '125', cWeight: -0.2, step3: 99.8, aWeight: -16.1, step5: 83.9 },
  { hz: 250, label: '250', cWeight: 0.0, step3: 100.0, aWeight: -8.6, step5: 91.4 },
  { hz: 500, label: '500', cWeight: 0.0, step3: 100.0, aWeight: -3.2, step5: 96.8 },
  { hz: 1000, label: '1000', cWeight: 0.0, step3: 100.0, aWeight: 0.0, step5: 100.0 },
  { hz: 2000, label: '2000', cWeight: -0.2, step3: 99.8, aWeight: 1.2, step5: 101.2 },
  { hz: 4000, label: '3150/4000', cWeight: -0.8, step3: 99.2, aWeight: 1.0, step5: 101.0 },
  { hz: 8000, label: '6300/8000', cWeight: -3.0, step3: 97.0, aWeight: -1.1, step5: 98.9 }
];

export const STEP3_CONSTANT_DB = 107.9;
export const STEP3_CONSTANT_TENTHS = 1079;
export const SPECTRAL_UNCERTAINTY_DB = 3.0;
export const SPECTRAL_UNCERTAINTY_TENTHS = 30;

export function roundHalfUp1Dec(val) {
  return Math.floor(val * 10 + 0.5 + 1e-9) / 10;
}

export function roundHalfUp1DecTenths(val) {
  return Math.floor(val * 10 + 0.5 + 1e-9);
}

// Per 40 CFR § 211.207 Figure 2: "Round values ending in .5 to next lower whole number"
// Example: 19.5 -> 19, 19.6 -> 20, 19.4 -> 19, 20.5 -> 20, 19.8 -> 20
export function roundHalfDownFromTenths(tenthsInt) {
  if (tenthsInt < 0) {
    const abs = Math.abs(tenthsInt);
    const whole = Math.floor(abs / 10);
    const frac = abs % 10;
    return frac >= 5 ? -(whole + 1) : -whole;
  }
  const whole = Math.floor(tenthsInt / 10);
  const frac = tenthsInt % 10;
  return frac > 5 ? whole + 1 : whole;
}

export function computeNrr211207(att9, sd9) {
  if (!Array.isArray(att9) || !Array.isArray(sd9) || att9.length !== 9 || sd9.length !== 9) {
    throw new Error('computeNrr211207 requires 9 attenuation and 9 SD values.');
  }
  // Collapse 9 1/3-octave frequencies into 7 octave bands per § 211.207 Steps 6 & 7
  const collapsed = [
    { mean: att9[0], twoSd: 2 * sd9[0] },
    { mean: att9[1], twoSd: 2 * sd9[1] },
    { mean: att9[2], twoSd: 2 * sd9[2] },
    { mean: att9[3], twoSd: 2 * sd9[3] },
    { mean: att9[4], twoSd: 2 * sd9[4] },
    { mean: (att9[5] + att9[6]) / 2, twoSd: sd9[5] + sd9[6] },
    { mean: (att9[7] + att9[8]) / 2, twoSd: sd9[7] + sd9[8] }
  ];

  let energySum = 0;
  const bands = BANDS7.map((b, idx) => {
    const { mean, twoSd } = collapsed[idx];
    const netProtection = mean - twoSd;
    const protectedLevel = b.step5 - netProtection;
    energySum += Math.pow(10, protectedLevel / 10);
    return {
      ...b,
      mean7: Math.round(mean * 100) / 100,
      twoSd7: Math.round(twoSd * 100) / 100,
      netProtection: Math.round(netProtection * 100) / 100,
      protectedLevelExact: protectedLevel,
      protectedLevel1Dec: Math.round(protectedLevel * 10) / 10
    };
  });

  const step8Exact = 10 * Math.log10(energySum);
  const step8Tenths = roundHalfUp1DecTenths(step8Exact);
  const step8Rounded = step8Tenths / 10;
  const unroundedTenths = STEP3_CONSTANT_TENTHS - step8Tenths - SPECTRAL_UNCERTAINTY_TENTHS;
  const unroundedNrr = unroundedTenths / 10;
  const computedNrr = roundHalfDownFromTenths(unroundedTenths);

  return {
    bands,
    step3ConstantDb: STEP3_CONSTANT_DB,
    spectralUncertaintyDb: SPECTRAL_UNCERTAINTY_DB,
    step8Exact,
    step8Rounded,
    step8Tenths,
    unroundedTenths,
    unroundedNrr,
    computedNrr
  };
}

export function cmykPctToRgb(cPct, mPct, yPct, kPct) {
  const c = Math.max(0, Math.min(100, Number(cPct) || 0)) / 100;
  const m = Math.max(0, Math.min(100, Number(mPct) || 0)) / 100;
  const y = Math.max(0, Math.min(100, Number(yPct) || 0)) / 100;
  const k = Math.max(0, Math.min(100, Number(kPct) || 0)) / 100;
  const r = Math.round(255 * (1 - c) * (1 - k));
  const g = Math.round(255 * (1 - m) * (1 - k));
  const b = Math.round(255 * (1 - y) * (1 - k));
  return { r, g, b };
}

export function rgbToHex({ r, g, b }) {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function cmykPctToPdfOpTuple(cPct, mPct, yPct, kPct) {
  const norm = (v) => (Math.max(0, Math.min(100, Number(v) || 0)) / 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || '0';
  return `${norm(cPct)} ${norm(mPct)} ${norm(yPct)} ${norm(kPct)}`;
}

function relativeLuminance({ r, g, b }) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function cmykContrastRatio(fgCmyk, bgCmyk) {
  const l1 = relativeLuminance(cmykPctToRgb(...fgCmyk));
  const l2 = relativeLuminance(cmykPctToRgb(...bgCmyk));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
