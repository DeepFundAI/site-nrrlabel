// Interactive Reference Guide Controller for NRRLabel Local v1.0.1 (/cfr-211-guide/)
import { BANDS7, computeNrr211207 } from './nrr-math.mjs';

function initGuide() {
  const tbody = document.getElementById('guide-fig2-tbody');
  if (!tbody) return;
  // Exact 40 CFR § 211.207 Figure 2 Official Sample Data
  const fig2Att = [21, 22, 23, 29, 41, 43, 47, 41, 36];
  const fig2Sd = [3.7, 3.3, 3.8, 4.7, 3.3, 3.3, 3.4, 6.1, 6.5];
  const res = computeNrr211207(fig2Att, fig2Sd);
  tbody.innerHTML = res.bands.map((b, i) => `
    <tr>
      <td><strong>${b.label} Hz</strong></td>
      <td>${BANDS7[i].cWeight.toFixed(1)}</td>
      <td>${BANDS7[i].step3.toFixed(1)}</td>
      <td>${BANDS7[i].aWeight.toFixed(1)}</td>
      <td>${b.step5.toFixed(1)}</td>
      <td>${b.mean7.toFixed(1)}</td>
      <td>${b.twoSd7.toFixed(1)}</td>
      <td><strong>${b.protectedLevel1Dec.toFixed(1)}</strong></td>
    </tr>
  `).join('');

  const sumEl = document.getElementById('guide-fig2-summary');
  if (sumEl) {
    sumEl.textContent = `Official Figure 2 Verification: Step 3 = ${res.step3ConstantDb.toFixed(1)} dB · Step 8 Log-Sum = ${res.step8Rounded.toFixed(1)} dB · Step 9 Unrounded = 107.9 - 85.1 - 3.0 = ${res.unroundedNrr.toFixed(1)} dB -> Statutory Half-Down NRR = ${res.computedNrr} dB.`;
  }
}

initGuide();
