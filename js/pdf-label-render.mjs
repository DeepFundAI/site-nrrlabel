// Shared DeviceCMYK PDF Drawing Subroutines for Primary Label (Fig 1) & Secondary Card (§ 211.204-4)
import { measureTextPt } from './text-metrics.mjs';
import {
  drawTextCmyk, drawLineCmyk, drawRectCmyk, drawRoundedRectCmyk,
  drawPolygonCmyk, drawCircleCmyk, pushRoundedRectClip, popGraphicsState
} from './pdf-primitives.mjs';

export function renderPrimaryLabelOps(ops, compliance, ox, oy, pageH, { includeBleed = false, scale = 1.0 } = {}) {
  const L = compliance.primaryLayout;
  const pal = compliance.computed.palette;
  const fg = pal.fgOp;
  const bg = pal.bgOp;
  const sc = (v) => v * scale;
  const bleed = includeBleed ? 9.0 * scale : 0; // 0.125 in bleed when enabled

  // Background fill (bleed box if bleed enabled, else clipped to rounded label boundary with W n)
  if (includeBleed) {
    drawRectCmyk(ops, ox - bleed, oy - bleed, sc(L.wPt) + bleed * 2, sc(L.totalH) + bleed * 2, { fill: bg }, pageH);
  } else {
    if (L.hasTagTab) {
      drawRoundedRectCmyk(ops, ox, oy, sc(L.wPt), sc(L.totalH), sc(L.cornerR), { fill: bg }, pageH);
    } else {
      pushRoundedRectClip(ops, ox, oy + sc(L.yOff), sc(L.wPt), sc(L.hPt), sc(L.cornerR), pageH);
      drawRectCmyk(ops, ox, oy + sc(L.yOff), sc(L.wPt), sc(L.hPt), { fill: bg }, pageH);
      popGraphicsState(ops);
    }
  }

  // Optional Tag Hang Tab & Hole (§ 211.204-3(b)(1)(ii))
  if (L.hasTagTab && L.tagHole) {
    drawRoundedRectCmyk(ops, ox, oy, sc(L.wPt), sc(L.totalH), sc(L.cornerR), { stroke: fg, strokeWidth: sc(L.borderW * 0.85) }, pageH);
    drawCircleCmyk(ops, ox + sc(L.tagHole.cx), oy + sc(L.tagHole.cy), sc(L.tagHole.r), { fill: 'white', stroke: fg, strokeWidth: sc(0.75 * L.s) }, pageH);
  }

  // Clipped interior of Primary Label rounded rectangle (strict W n clip prevents divider bleed past rounded corners)
  pushRoundedRectClip(ops, ox, oy + sc(L.yOff), sc(L.wPt), sc(L.hPt), sc(L.cornerR), pageH);
  for (const dy of L.dividers) {
    drawLineCmyk(ops, ox, oy + sc(dy), ox + sc(L.wPt), oy + sc(dy), sc(L.dividerW), fg, pageH);
  }
  popGraphicsState(ops);

  // Outer statutory rounded border
  drawRoundedRectCmyk(ops, ox, oy + sc(L.yOff), sc(L.wPt), sc(L.hPt), sc(L.cornerR), { stroke: fg, strokeWidth: sc(L.borderW) }, pageH);

  // Area A
  for (const t of L.areaALines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'left');
  }
  // Area B (optional multi-pos header, NRR numeral, DECIBELS, A-B footer)
  if (L.posHeader) {
    drawTextCmyk(ops, ox + sc(L.posHeader.x), oy + sc(L.posHeader.y), L.posHeader.text, sc(L.posHeader.fs), 'bold', fg, pageH, 'center');
  }
  drawTextCmyk(ops, ox + sc(L.ratingNum.x), oy + sc(L.ratingNum.y), L.ratingNum.text, sc(L.ratingNum.fs), 'bold', fg, pageH, 'left');
  drawTextCmyk(ops, ox + sc(L.decibels.x), oy + sc(L.decibels.y), L.decibels.text, sc(L.decibels.fs), 'bold', fg, pageH, 'left');
  drawTextCmyk(ops, ox + sc(L.abFooter.x), oy + sc(L.abFooter.y), L.abFooter.text, sc(L.abFooter.fs), 'bold', fg, pageH, 'center');

  // Area C
  for (const t of L.areaCLines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'center');
  }
  // Area D & Area E
  for (const t of L.areaDLines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'left');
  }
  for (const t of L.areaELines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'right');
  }
  // Area F
  for (const t of L.areaFLines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'left');
  }
  // Area G: True Vector U.S. EPA Flower Emblem + EPA Wordmark
  for (const poly of L.epaFlower.fills) {
    drawPolygonCmyk(ops, poly.map(([px, py]) => [ox + sc(px), oy + sc(py)]), fg, pageH);
  }
  for (const ko of L.epaFlower.knockouts) {
    drawPolygonCmyk(ops, ko.map(([px, py]) => [ox + sc(px), oy + sc(py)]), bg, pageH);
  }
  drawTextCmyk(ops, ox + sc(L.epaWordmark.x), oy + sc(L.epaWordmark.y), L.epaWordmark.text, sc(L.epaWordmark.fs), 'bold', fg, pageH, 'left');

  // Area H
  for (const t of L.areaHLines) {
    drawTextCmyk(ops, ox + sc(t.x), oy + sc(t.y), t.text, sc(t.fs), 'bold', fg, pageH, 'left');
  }

  // Safe external crop marks (gap 2 pt, len 7 pt — strictly outside trim, zero intrusion)
  if (includeBleed) {
    const g = 2.0;
    const len = 7.0;
    const rx = ox + sc(L.wPt);
    const by = oy + sc(L.totalH);
    drawLineCmyk(ops, ox, oy - g - len, ox, oy - g, 0.4, 'black', pageH);
    drawLineCmyk(ops, ox - g - len, oy, ox - g, oy, 0.4, 'black', pageH);
    drawLineCmyk(ops, rx, oy - g - len, rx, oy - g, 0.4, 'black', pageH);
    drawLineCmyk(ops, rx + g, oy, rx + g + len, oy, 0.4, 'black', pageH);
    drawLineCmyk(ops, ox, by + g, ox, by + g + len, 0.4, 'black', pageH);
    drawLineCmyk(ops, ox - g - len, by, ox - g, by, 0.4, 'black', pageH);
    drawLineCmyk(ops, rx, by + g, rx, by + g + len, 0.4, 'black', pageH);
    drawLineCmyk(ops, rx + g, by, rx + g + len, by, 0.4, 'black', pageH);
  }
}

export function renderSecondaryCardOps(ops, compliance, ox, oy, pageH, scale = 1.0) {
  const S = compliance.secondaryLayout;
  const sc = (v) => v * scale;
  drawRectCmyk(ops, ox, oy, sc(S.widthPt), sc(S.heightPt), { fill: 'white', stroke: 'black', strokeWidth: 0.9 * scale }, pageH);

  for (const sec of S.sections) {
    if (sec.type === 'header') {
      sec.lines.forEach((ln, i) => {
        drawTextCmyk(ops, ox + sc(sec.x), oy + sc(sec.y + sec.fs + i * sec.lineH), ln, sc(sec.fs), 'bold', 'black', pageH);
      });
      const ruleY = sec.y + sec.lines.length * sec.lineH + 1.5;
      drawLineCmyk(ops, ox + sc(S.padX), oy + sc(ruleY), ox + sc(S.widthPt - S.padX), oy + sc(ruleY), 0.7 * scale, 'black', pageH);
    } else if (sec.type === 'sub') {
      sec.lines.forEach((ln, i) => {
        drawTextCmyk(ops, ox + sc(sec.x), oy + sc(sec.y + sec.fs + i * sec.lineH), ln, sc(sec.fs), false, 'gray', pageH);
      });
    } else if (sec.type === 'sectionTitle') {
      drawTextCmyk(ops, ox + sc(sec.x), oy + sc(sec.y + sec.fs), sec.text, sc(sec.fs), 'bold', 'black', pageH);
    } else if (sec.type === 'attTable') {
      const rows = [
        ['Freq. (Hz)', ...sec.freqs.map(String)],
        ['Mean (dB)', ...sec.att9.map((v) => Number(v).toFixed(1))],
        ['Std. Dev.', ...sec.sd9.map((v) => Number(v).toFixed(1))]
      ];
      rows.forEach((r, ri) => {
        const ry = oy + sc(sec.y + ri * sec.rowH);
        if (ri === 0) drawRectCmyk(ops, ox + sc(sec.x), ry, sc(sec.w), sc(sec.rowH), { fill: 'lightGray' }, pageH);
        drawRectCmyk(ops, ox + sc(sec.x), ry, sc(sec.w), sc(sec.rowH), { stroke: 'black', strokeWidth: 0.45 * scale }, pageH);
        r.forEach((cell, ci) => {
          const cx = ox + sc(sec.x + (ci === 0 ? 0 : sec.col0W + (ci - 1) * sec.freqColW));
          const cw = sc(ci === 0 ? sec.col0W : sec.freqColW);
          if (ci > 0) drawLineCmyk(ops, cx, ry, cx, ry + sc(sec.rowH), 0.45 * scale, 'black', pageH);
          const tx = ci === 0 ? cx + sc(3) : cx + cw / 2;
          drawTextCmyk(ops, tx, ry + sc(sec.rowH * 0.73), cell, sc(5.5), ri === 0 || ci === 0 ? 'bold' : false, 'black', pageH, ci === 0 ? 'left' : 'center');
        });
      });
    } else if (sec.type === 'multiPosBold') {
      const boxH = sec.lines.length * sec.lineH + 4;
      drawRectCmyk(ops, ox + sc(sec.x - 2), oy + sc(sec.y - 1), sc(S.innerW + 4), sc(boxH), { fill: 'softBg', stroke: 'black', strokeWidth: 0.5 * scale }, pageH);
      sec.lines.forEach((ln, i) => {
        drawTextCmyk(ops, ox + sc(sec.x + 1), oy + sc(sec.y + sec.fs + 1 + i * sec.lineH), ln, sc(sec.fs), 'bold', 'black', pageH);
      });
    } else if (sec.type === 'para') {
      sec.lines.forEach((ln, i) => {
        drawTextCmyk(ops, ox + sc(sec.x), oy + sc(sec.y + sec.fs + i * sec.lineH), ln, sc(sec.fs), sec.bold ? 'bold' : false, 'black', pageH);
      });
    } else if (sec.type === 'styledPara') {
      sec.styledLines.forEach((tokens, li) => {
        let curX = ox + sc(sec.x);
        const ty = oy + sc(sec.y + sec.fs + li * sec.lineH);
        for (const tok of tokens) {
          const style = tok.bold ? 'bold' : tok.italic ? 'italic' : false;
          drawTextCmyk(ops, curX, ty, tok.text, sc(sec.fs), style, 'black', pageH, 'left');
          curX += measureTextPt(tok.text, sc(sec.fs), tok.bold, 1.0);
        }
      });
    }
  }
}
