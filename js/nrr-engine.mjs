// 40 CFR Part 211 Subpart A & B Compliance Evaluation Engine for NRRLabel Local v1.0.1
// STRICT: Zero silent defaults, continuous boundary checks, passive+active anti-endorsement, WinAnsi gate
import { FREQ9, computeNrr211207, cmykContrastRatio, cmykPctToRgb, rgbToHex, cmykPctToPdfOpTuple } from './nrr-math.mjs';
import { findNonWinAnsiChars } from './winansi.mjs';
import { buildPrimaryLabelLayout } from './nrr-geometry.mjs';
import { buildSecondaryCardLayout } from './secondary-geometry.mjs';

export const VALID_DEVICE_TYPES = ['ear_insert', 'ear_muff', 'ear_cap', 'custom_molded'];
export const VALID_TEST_STANDARDS = ['ANSI_S3_19_1974', 'ANSI_Z24_22_1957'];
export const VALID_FORMAT_MODES = ['package_panel', 'tag', 'dispenser'];
export const VALID_SIZE_PRESETS = ['50x38', '60x45.6', '76.2x57.9', '100x76', 'custom'];
export const VALID_COLOR_PALETTES = ['classic_bw', 'safety_yellow', 'high_vis_orange', 'custom_cmyk'];

export function createBlankState() {
  return {
    skuId: '', deviceType: 'ear_insert',
    manufacturerName: '', manufacturerCityState: '', modelId: '', productionDateCode: '',
    testStandard: 'ANSI_S3_19_1974',
    att125: '', att250: '', att500: '', att1000: '', att2000: '', att3150: '', att4000: '', att6300: '', att8000: '',
    sd125: '', sd250: '', sd500: '', sd1000: '', sd2000: '', sd3150: '', sd4000: '', sd6300: '', sd8000: '',
    labeledNrrOverride: '',
    isMultiPosition: false, worstPositionName: '',
    altPos1Name: '', altPos1Nrr: '', altPos2Name: '', altPos2Nrr: '',
    formatMode: 'package_panel', panelWidthMm: '85', panelHeightMm: '65',
    sizePreset: '50x38', widthMm: '50.0', heightMm: '38.0', includeTagHole: false,
    colorPalette: 'classic_bw',
    fgC: '0', fgM: '0', fgY: '0', fgK: '100',
    bgC: '0', bgM: '0', bgY: '0', bgK: '0',
    insertionInstructions: ''
  };
}

function parseStrictNumber(raw) {
  const s = String(raw ?? '').trim();
  if (!s || !/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseStrictInt(raw) {
  const s = String(raw ?? '').trim();
  if (!s || !/^-?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

function resolvePalette(st, rules, errors) {
  const preset = rules.colorPalettes.find((p) => p.id === st.colorPalette);
  if (!preset) {
    errors.push({ code: 'INVALID_ENUM', field: 'colorPalette', msg: `Invalid colorPalette "${st.colorPalette}".` });
    return { fgCmyk: [0, 0, 0, 100], bgCmyk: [0, 0, 0, 0], contrast: 21, fgHex: '#000000', bgHex: '#FFFFFF', fgOp: '0 0 0 1', bgOp: '0 0 0 0' };
  }
  let fg = preset.fgCmyk;
  let bg = preset.bgCmyk;
  if (st.colorPalette === 'custom_cmyk') {
    const vals = [st.fgC, st.fgM, st.fgY, st.fgK, st.bgC, st.bgM, st.bgY, st.bgK].map(parseStrictNumber);
    if (vals.some((v) => v === null || v < 0 || v > 100)) {
      errors.push({ code: 'LOW_CONTRAST_PALETTE', field: 'colorPalette', msg: 'Custom CMYK channels must be finite numbers in [0, 100].' });
    } else {
      fg = vals.slice(0, 4);
      bg = vals.slice(4, 8);
    }
  }
  const contrast = cmykContrastRatio(fg, bg);
  if (contrast < rules.minContrastRatio) {
    errors.push({
      code: 'LOW_CONTRAST_PALETTE',
      field: 'colorPalette',
      msg: `Color contrast ${contrast.toFixed(2)}:1 is below § 211.106(a) readability gate (min ${rules.minContrastRatio}:1).`
    });
  }
  return {
    fgCmyk: fg, bgCmyk: bg, contrast: Math.round(contrast * 100) / 100,
    fgHex: rgbToHex(cmykPctToRgb(...fg)), bgHex: rgbToHex(cmykPctToRgb(...bg)),
    fgOp: cmykPctToPdfOpTuple(...fg), bgOp: cmykPctToPdfOpTuple(...bg)
  };
}

export function evaluateCompliance(rawState, rules) {
  const st = { ...createBlankState(), ...(rawState || {}) };
  const errors = [];
  const warnings = [];
  const limits = rules.fieldLimits;

  // 1. Enum checks
  if (!VALID_DEVICE_TYPES.includes(st.deviceType)) errors.push({ code: 'INVALID_ENUM', field: 'deviceType', msg: `Invalid deviceType "${st.deviceType}".` });
  if (!VALID_TEST_STANDARDS.includes(st.testStandard)) errors.push({ code: 'INVALID_ENUM', field: 'testStandard', msg: `Invalid testStandard "${st.testStandard}".` });
  if (!VALID_FORMAT_MODES.includes(st.formatMode)) errors.push({ code: 'INVALID_ENUM', field: 'formatMode', msg: `Invalid formatMode "${st.formatMode}".` });
  if (!VALID_SIZE_PRESETS.includes(st.sizePreset)) errors.push({ code: 'INVALID_ENUM', field: 'sizePreset', msg: `Invalid sizePreset "${st.sizePreset}".` });

  // 2. Required text fields (ZERO silent fallback)
  const reqText = [
    ['manufacturerName', 'Manufacturer Name (§ 211.104(d)(1))'],
    ['manufacturerCityState', 'Manufacturer City, State (§ 211.104(d)(2))'],
    ['modelId', 'Model No. / Type ID (§ 211.104(e))'],
    ['productionDateCode', 'Production Month/Year or Lot Code (§ 211.204-4(c))'],
    ['insertionInstructions', 'Proper Insertion / Placement Instructions (§ 211.204-4(e))']
  ];
  for (const [k, label] of reqText) {
    if (!String(st[k] ?? '').trim()) {
      errors.push({ code: 'MISSING_REQUIRED_FIELD', field: k, msg: `${label} is required and cannot be blank.` });
    }
  }

  // 3. Field limits, WinAnsi strict check, and anti-endorsement (active + passive + separators)
  const textKeys = [
    'skuId', 'manufacturerName', 'manufacturerCityState', 'modelId', 'productionDateCode',
    'worstPositionName', 'altPos1Name', 'altPos2Name', 'insertionInstructions'
  ];
  const endorsementRegexes = (rules.misleadingApprovalPatterns || []).map((p) => new RegExp(p, 'i'));
  for (const k of textKeys) {
    const val = String(st[k] ?? '').trim();
    if (!val) continue;
    const limKey = k.startsWith('altPos') ? 'altPositionName' : k;
    if (limits[limKey] && val.length > limits[limKey]) {
      errors.push({ code: 'FIELD_LIMIT', field: k, msg: `Field "${k}" exceeds ${limits[limKey]}-character limit (${val.length} chars).` });
    }
    const badChars = findNonWinAnsiChars(val);
    if (badChars.length > 0) {
      const codes = badChars.map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(', ');
      errors.push({ code: 'NON_WINANSI_CHAR', field: k, msg: `Field "${k}" contains unsupported non-WinAnsi character(s): ${codes}.` });
    }
    if (endorsementRegexes.some((rx) => rx.test(val))) {
      errors.push({ code: 'MISLEADING_AGENCY_APPROVAL', field: k, msg: `Field "${k}" implies U.S. EPA/OSHA/ANSI/government approval or endorsement, prohibited on independent prepress labels.` });
    }
  }

  // 4. 9-Frequency Attenuation & SD Validation + § 211.207 Calculation
  const att9 = [];
  const sd9 = [];
  let freqOk = true;
  for (const hz of FREQ9) {
    const a = parseStrictNumber(st[`att${hz}`]);
    const s = parseStrictNumber(st[`sd${hz}`]);
    if (a === null || a < 0 || a > 65) {
      freqOk = false;
      errors.push({ code: 'INVALID_ATTENUATION_OR_SD', field: `att${hz}`, msg: `${hz} Hz Mean Attenuation must be a finite number in [0, 65] dB.` });
    }
    if (s === null || s < 0 || s > 25) {
      freqOk = false;
      errors.push({ code: 'INVALID_ATTENUATION_OR_SD', field: `sd${hz}`, msg: `${hz} Hz Standard Deviation must be a finite number in [0, 25] dB.` });
    }
    att9.push(a ?? 0);
    sd9.push(s ?? 0);
  }

  let nrrCalc = null;
  let labeledNrr = null;
  if (freqOk) {
    nrrCalc = computeNrr211207(att9, sd9);
    if (nrrCalc.computedNrr < 0 || nrrCalc.unroundedTenths < 0) {
      errors.push({
        code: 'INVALID_ATTENUATION_OR_SD',
        field: 'att125',
        msg: `Computed § 211.207 NRR is negative (${nrrCalc.unroundedNrr.toFixed(1)} dB); verify ANSI S3.19-1974 attenuation and SD values.`
      });
    } else {
      const ovRaw = String(st.labeledNrrOverride ?? '').trim();
      if (ovRaw === '') {
        labeledNrr = nrrCalc.computedNrr;
      } else {
        const ov = parseStrictInt(ovRaw);
        if (ov === null || ov < 0 || ov > nrrCalc.computedNrr) {
          errors.push({
            code: 'NRR_EXCEEDS_COMPUTED',
            field: 'labeledNrrOverride',
            msg: `Labeled NRR ("${ovRaw}") must be a non-negative integer <= computed NRR (${nrrCalc.computedNrr} dB) per § 211.204-1(b)(1).`
          });
        } else {
          labeledNrr = ov;
          if (ov < nrrCalc.computedNrr) {
            warnings.push(`Voluntary lower NRR stated (${ov} dB vs. computed ${nrrCalc.computedNrr} dB) permitted under § 211.204-1(b)(1) & § 211.211(b).`);
          }
        }
      }
    }
  }

  // 5. Multi-Position Headband Worst-Case Gate (§ 211.204-1(b)(2) & § 211.204-4(a))
  const altPositions = [];
  if (st.isMultiPosition) {
    const worstName = String(st.worstPositionName ?? '').trim();
    if (!worstName) {
      errors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'worstPositionName', msg: 'Worst-case headband position label is required at top of Area B when multi-position mode is enabled (§ 211.204-1(b)(2)).' });
    }
    const rawAlts = [
      { idx: 1, name: String(st.altPos1Name ?? '').trim(), nrrRaw: String(st.altPos1Nrr ?? '').trim() },
      { idx: 2, name: String(st.altPos2Name ?? '').trim(), nrrRaw: String(st.altPos2Nrr ?? '').trim() }
    ];
    for (const a of rawAlts) {
      if (!a.name && !a.nrrRaw) continue;
      if (!a.name || !a.nrrRaw) {
        errors.push({ code: 'MISSING_REQUIRED_FIELD', field: `altPos${a.idx}Name`, msg: `Alternate position #${a.idx} requires both a position name and integer NRR.` });
        continue;
      }
      const nVal = parseStrictInt(a.nrrRaw);
      if (nVal === null || nVal < 0 || nVal > 45) {
        errors.push({ code: 'INVALID_ATTENUATION_OR_SD', field: `altPos${a.idx}Nrr`, msg: `Alternate position "${a.name}" NRR must be an integer in [0, 45].` });
        continue;
      }
      altPositions.push({ name: a.name, nrr: nVal });
      if (labeledNrr !== null && nVal < labeledNrr) {
        errors.push({
          code: 'MULTIPOS_NOT_WORST_CASE',
          field: `altPos${a.idx}Nrr`,
          msg: `Alternate position "${a.name}" (NRR ${nVal}) is lower than primary label NRR (${labeledNrr}). Primary label MUST show the worst-case (lowest) NRR per § 211.204-1(b)(2).`
        });
      }
    }
    if (altPositions.length === 0) {
      errors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'altPos1Name', msg: 'Multi-position headband mode requires at least one alternate wearing position with NRR for § 211.204-4(a).' });
    }
  }

  // 6. Dimensions, Continuous Min-Size Gate & Small-Panel Tag Mode (§ 211.204-2(a) & § 211.204-3(b))
  let widthMm = parseStrictNumber(st.widthMm);
  let heightMm = parseStrictNumber(st.heightMm);
  if (st.sizePreset !== 'custom') {
    const sp = rules.sizePresets.find((p) => p.id === st.sizePreset);
    if (sp) { widthMm = sp.widthMm; heightMm = sp.heightMm; }
  }
  if (widthMm === null || heightMm === null || widthMm < 50 - 1e-9 || heightMm < 38 - 1e-9 || widthMm > 200 + 1e-9 || heightMm > 152 + 1e-9) {
    errors.push({
      code: 'LABEL_BELOW_MIN_SIZE',
      field: 'widthMm',
      msg: `Primary label dimensions (${st.widthMm} x ${st.heightMm} mm) violate § 211.204-2(a) minimum 50.0 x 38.0 mm (max 200 x 152 mm).`
    });
  }
  const panelW = parseStrictNumber(st.panelWidthMm);
  const panelH = parseStrictNumber(st.panelHeightMm);
  if (panelW === null || panelH === null || panelW <= 0 || panelH <= 0) {
    errors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'panelWidthMm', msg: 'Retail package primary panel width & height (mm) must be positive numbers.' });
  } else if ((panelW <= 50.0 + 1e-9 || panelH <= 38.0 + 1e-9) && st.formatMode !== 'tag') {
    errors.push({
      code: 'SMALL_PANEL_REQUIRES_TAG',
      field: 'formatMode',
      msg: `Retail primary panel (${panelW} x ${panelH} mm) is <= 50.0 x 38.0 mm. Per § 211.204-3(b)(1)(ii), do NOT shrink label — switch Format Mode to "Tag".`
    });
  }

  if (st.formatMode === 'dispenser') {
    warnings.push('Bulk dispenser (§ 211.204-3(b)(2) & § 211.204-4): BOTH Primary Label and Supporting Information must be affixed visibly on the dispenser.');
  }
  if (st.testStandard === 'ANSI_Z24_22_1957') {
    warnings.push('ANSI Z24.22-1957 disclosure appended per § 211.206-2(a); § 211.206-2(d) requires ANSI S3.19-1974 when both datasets exist.');
  }

  // 7. CMYK Contrast Gate
  const palette = resolvePalette(st, rules, errors);

  // 8. Single-source geometry layout & TEXT_OVERFLOW checks
  const safeW = widthMm && widthMm >= 50 ? widthMm : 50;
  const safeH = heightMm && heightMm >= 38 ? heightMm : 38;
  const computed = {
    att9, sd9, nrrCalc,
    labeledNrr: labeledNrr ?? (nrrCalc ? Math.max(0, nrrCalc.computedNrr) : 0),
    exampleAt92Dba: 92 - (labeledNrr ?? (nrrCalc ? Math.max(0, nrrCalc.computedNrr) : 0)),
    altPositions,
    widthMm: safeW, heightMm: safeH,
    panelW, panelH,
    palette
  };

  let primaryLayout = null;
  let secondaryLayout = null;
  if (errors.every((e) => e.code !== 'NON_WINANSI_CHAR')) {
    primaryLayout = buildPrimaryLabelLayout(st, computed, rules);
    for (const ov of primaryLayout.overflows) errors.push(ov);
    secondaryLayout = buildSecondaryCardLayout(st, computed, rules);
    for (const ov of secondaryLayout.overflows) errors.push(ov);
  }

  return {
    state: st,
    computed,
    primaryLayout,
    secondaryLayout,
    errors,
    warnings,
    ready: errors.length === 0
  };
}
