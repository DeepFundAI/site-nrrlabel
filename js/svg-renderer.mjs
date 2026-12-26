// Single-Source Vector SVG Renderer for Primary Label (Fig 1) & Secondary Card (§ 211.204-4)
// Strictly parses with zero DOMParser errors and shares identical coordinates with DeviceCMYK PDF
function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function f(n) { return Number(n).toFixed(2); }

function polyPoints(pts, ox = 0, oy = 0) {
  return pts.map(([x, y]) => `${f(ox + x)},${f(oy + y)}`).join(' ');
}

function svgText(x, y, text, fs, { bold = false, italic = false, fill = '#000000', anchor = 'start' } = {}) {
  const weight = bold ? '700' : '400';
  const style = italic ? ' font-style="italic"' : '';
  return `<text x="${f(x)}" y="${f(y)}" font-family="Helvetica, Arial, sans-serif" font-size="${f(fs)}" font-weight="${weight}"${style} fill="${fill}" text-anchor="${anchor}">${escXml(text)}</text>`;
}

export function renderPrimarySvg(compliance, { showGuides = false } = {}) {
  const L = compliance.primaryLayout;
  const pal = compliance.computed.palette;
  const pad = showGuides ? 18 : 2;
  const vw = L.wPt + pad * 2;
  const vh = L.totalH + pad * 2 + (showGuides ? 14 : 0);
  const ox = pad;
  const oy = pad;
  const clipId = `nrr-clip-${Math.round(L.wPt)}x${Math.round(L.hPt)}`;

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(vw)} ${f(vh)}" width="${f(vw)}" height="${f(vh)}" role="img" aria-label="40 CFR 211.204-2 Noise Reduction Rating Primary Label">`,
    `<defs><clipPath id="${clipId}"><rect x="${f(ox)}" y="${f(oy + L.yOff)}" width="${f(L.wPt)}" height="${f(L.hPt)}" rx="${f(L.cornerR)}" ry="${f(L.cornerR)}"/></clipPath></defs>`
  ];

  if (showGuides) {
    parts.push(`<rect x="0" y="0" width="${f(vw)}" height="${f(vh)}" fill="#F8FAFC"/>`);
  }

  // Optional Tag Hang Tab & Hole
  if (L.hasTagTab && L.tagHole) {
    parts.push(`<rect x="${f(ox)}" y="${f(oy)}" width="${f(L.wPt)}" height="${f(L.totalH)}" rx="${f(L.cornerR)}" ry="${f(L.cornerR)}" fill="${pal.bgHex}" stroke="${pal.fgHex}" stroke-width="${f(L.borderW * 0.85)}"/>`);
    parts.push(`<circle cx="${f(ox + L.tagHole.cx)}" cy="${f(oy + L.tagHole.cy)}" r="${f(L.tagHole.r)}" fill="#FFFFFF" stroke="${pal.fgHex}" stroke-width="${f(0.75 * L.s)}"/>`);
  } else {
    parts.push(`<rect x="${f(ox)}" y="${f(oy + L.yOff)}" width="${f(L.wPt)}" height="${f(L.hPt)}" rx="${f(L.cornerR)}" ry="${f(L.cornerR)}" fill="${pal.bgHex}"/>`);
  }

  // Clipped horizontal dividers
  parts.push(`<g clip-path="url(#${clipId})">`);
  for (const dy of L.dividers) {
    parts.push(`<line x1="${f(ox)}" y1="${f(oy + dy)}" x2="${f(ox + L.wPt)}" y2="${f(oy + dy)}" stroke="${pal.fgHex}" stroke-width="${f(L.dividerW)}"/>`);
  }
  parts.push('</g>');

  // Outer border
  parts.push(`<rect x="${f(ox)}" y="${f(oy + L.yOff)}" width="${f(L.wPt)}" height="${f(L.hPt)}" rx="${f(L.cornerR)}" ry="${f(L.cornerR)}" fill="none" stroke="${pal.fgHex}" stroke-width="${f(L.borderW)}"/>`);

  // Areas A, B, A-B footer
  for (const t of L.areaALines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex }));
  if (L.posHeader) parts.push(svgText(ox + L.posHeader.x, oy + L.posHeader.y, L.posHeader.text, L.posHeader.fs, { bold: true, fill: pal.fgHex, anchor: 'middle' }));
  parts.push(svgText(ox + L.ratingNum.x, oy + L.ratingNum.y, L.ratingNum.text, L.ratingNum.fs, { bold: true, fill: pal.fgHex }));
  parts.push(svgText(ox + L.decibels.x, oy + L.decibels.y, L.decibels.text, L.decibels.fs, { bold: true, fill: pal.fgHex }));
  parts.push(svgText(ox + L.abFooter.x, oy + L.abFooter.y, L.abFooter.text, L.abFooter.fs, { bold: true, fill: pal.fgHex, anchor: 'middle' }));

  // Area C, D, E, F
  for (const t of L.areaCLines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex, anchor: 'middle' }));
  for (const t of L.areaDLines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex, anchor: 'start' }));
  for (const t of L.areaELines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex, anchor: 'end' }));
  for (const t of L.areaFLines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex, anchor: 'start' }));

  // Area G: Vector U.S. EPA Flower Emblem + EPA Wordmark
  for (const poly of L.epaFlower.fills) {
    parts.push(`<polygon points="${polyPoints(poly, ox, oy)}" fill="${pal.fgHex}"/>`);
  }
  for (const ko of L.epaFlower.knockouts) {
    parts.push(`<polygon points="${polyPoints(ko, ox, oy)}" fill="${pal.bgHex}"/>`);
  }
  parts.push(svgText(ox + L.epaWordmark.x, oy + L.epaWordmark.y, L.epaWordmark.text, L.epaWordmark.fs, { bold: true, fill: pal.fgHex }));

  // Area H
  for (const t of L.areaHLines) parts.push(svgText(ox + t.x, oy + t.y, t.text, t.fs, { bold: true, fill: pal.fgHex }));

  if (showGuides) {
    const gy = oy + L.totalH + 11;
    parts.push(`<line x1="${f(ox)}" y1="${f(gy - 3)}" x2="${f(ox + L.wPt)}" y2="${f(gy - 3)}" stroke="#64748B" stroke-width="0.6" stroke-dasharray="2 2"/>`);
    parts.push(svgText(ox + L.wPt / 2, gy + 6, `${L.widthMm.toFixed(1)} mm x ${L.heightMm.toFixed(1)} mm · Scale ${L.s.toFixed(2)}x · Contrast ${pal.contrast}:1`, 5.8, { bold: true, fill: '#334155', anchor: 'middle' }));
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export function renderSecondarySvg(compliance) {
  const S = compliance.secondaryLayout;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(S.widthPt)} ${f(S.heightPt)}" width="${f(S.widthPt)}" height="${f(S.heightPt)}" role="img" aria-label="40 CFR 211.204-4 Supporting Information Card">`,
    `<rect x="0.5" y="0.5" width="${f(S.widthPt - 1)}" height="${f(S.heightPt - 1)}" fill="#FFFFFF" stroke="#000000" stroke-width="1"/>`
  ];

  for (const sec of S.sections) {
    if (sec.type === 'header') {
      sec.lines.forEach((ln, i) => parts.push(svgText(sec.x, sec.y + sec.fs + i * sec.lineH, ln, sec.fs, { bold: true })));
      const ry = sec.y + sec.lines.length * sec.lineH + 1.5;
      parts.push(`<line x1="${f(S.padX)}" y1="${f(ry)}" x2="${f(S.widthPt - S.padX)}" y2="${f(ry)}" stroke="#000000" stroke-width="0.7"/>`);
    } else if (sec.type === 'sub') {
      sec.lines.forEach((ln, i) => parts.push(svgText(sec.x, sec.y + sec.fs + i * sec.lineH, ln, sec.fs, { fill: '#475569' })));
    } else if (sec.type === 'sectionTitle') {
      parts.push(svgText(sec.x, sec.y + sec.fs, sec.text, sec.fs, { bold: true }));
    } else if (sec.type === 'attTable') {
      const rows = [
        ['Freq. (Hz)', ...sec.freqs.map(String)],
        ['Mean (dB)', ...sec.att9.map((v) => Number(v).toFixed(1))],
        ['Std. Dev.', ...sec.sd9.map((v) => Number(v).toFixed(1))]
      ];
      rows.forEach((r, ri) => {
        const ry = sec.y + ri * sec.rowH;
        if (ri === 0) parts.push(`<rect x="${f(sec.x)}" y="${f(ry)}" width="${f(sec.w)}" height="${f(sec.rowH)}" fill="#E2E8F0"/>`);
        parts.push(`<rect x="${f(sec.x)}" y="${f(ry)}" width="${f(sec.w)}" height="${f(sec.rowH)}" fill="none" stroke="#000000" stroke-width="0.5"/>`);
        r.forEach((cell, ci) => {
          const cx = sec.x + (ci === 0 ? 0 : sec.col0W + (ci - 1) * sec.freqColW);
          const cw = ci === 0 ? sec.col0W : sec.freqColW;
          if (ci > 0) parts.push(`<line x1="${f(cx)}" y1="${f(ry)}" x2="${f(cx)}" y2="${f(ry + sec.rowH)}" stroke="#000000" stroke-width="0.5"/>`);
          parts.push(svgText(ci === 0 ? cx + 3 : cx + cw / 2, ry + sec.rowH * 0.73, cell, 5.5, { bold: ri === 0 || ci === 0, anchor: ci === 0 ? 'start' : 'middle' }));
        });
      });
    } else if (sec.type === 'multiPosBold') {
      const bh = sec.lines.length * sec.lineH + 4;
      parts.push(`<rect x="${f(sec.x - 2)}" y="${f(sec.y - 1)}" width="${f(S.innerW + 4)}" height="${f(bh)}" fill="#F1F5F9" stroke="#000000" stroke-width="0.5"/>`);
      sec.lines.forEach((ln, i) => parts.push(svgText(sec.x + 1, sec.y + sec.fs + 1 + i * sec.lineH, ln, sec.fs, { bold: true })));
    } else if (sec.type === 'para') {
      sec.lines.forEach((ln, i) => parts.push(svgText(sec.x, sec.y + sec.fs + i * sec.lineH, ln, sec.fs, { bold: sec.bold })));
    } else if (sec.type === 'styledPara') {
      sec.styledLines.forEach((tokens, li) => {
        const tspans = tokens.map((tok) => {
          const attrs = `${tok.bold ? ' font-weight="700"' : ''}${tok.italic ? ' font-style="italic"' : ''}`;
          return `<tspan${attrs}>${escXml(tok.text)}</tspan>`;
        }).join('');
        parts.push(`<text x="${f(sec.x)}" y="${f(sec.y + sec.fs + li * sec.lineH)}" font-family="Helvetica, Arial, sans-serif" font-size="${f(sec.fs)}" fill="#000000">${tspans}</text>`);
      });
    }
  }
  parts.push('</svg>');
  return parts.join('\n');
}
