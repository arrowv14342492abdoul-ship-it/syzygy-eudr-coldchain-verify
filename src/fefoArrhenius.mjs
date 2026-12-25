/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Arrhenius / Q10 Kinetic Cold-Chain Spoilage & First-Expired-First-Out (FEFO) Engine.
 * Aligned with EU FOODGUARD and SYZ-AQUA-COLDCHAIN (#181).
 */

function round2(v) {
  return Math.round(v * 100) / 100;
}

export function evaluateFefoThermalExcursion(trace) {
  const baseShelfLifeHours = Number(trace?.baseShelfLifeHours ?? 336);
  const referenceTempC = Number(trace?.referenceTempC ?? 4.0);
  const q10Factor = Number(trace?.q10Factor ?? 2.4);
  const segments = Array.isArray(trace?.segments) ? trace.segments : [];

  if (baseShelfLifeHours <= 0 || q10Factor <= 1.0) {
    throw new Error('INVALID_FEFO_KINETIC_PARAMETERS');
  }

  let totalRealHours = 0;
  let totalEquivalentAgedHours = 0;
  let peakTempC = -Infinity;

  for (const seg of segments) {
    const dtHours = Math.max(0, Number(seg.durationHours ?? 0));
    const tempC = Number(seg.tempC ?? referenceTempC);
    if (tempC > peakTempC) peakTempC = tempC;
    totalRealHours += dtHours;
    totalEquivalentAgedHours += dtHours * Math.pow(q10Factor, (tempC - referenceTempC) / 10);
  }

  const eqAged = round2(totalEquivalentAgedHours);
  const extraSpoilageHoursLost = round2(Math.max(0, eqAged - totalRealHours));
  const remainingShelfLifeHours = round2(Math.max(0, baseShelfLifeHours - eqAged));
  const thermalAbuseDetected = extraSpoilageHoursLost > 12.0;

  let fefoRoutingAction = 'STANDARD_DC';
  if (remainingShelfLifeHours < 48 || extraSpoilageHoursLost > 96) {
    fefoRoutingAction = 'QUARANTINE_INSPECT';
  } else if (thermalAbuseDetected) {
    fefoRoutingAction = 'PRIORITY_NEAREST_DC';
  }

  return {
    baseShelfLifeHours,
    referenceTempC,
    q10Factor,
    totalRealHours: round2(totalRealHours),
    peakTempC: segments.length > 0 ? round2(peakTempC) : referenceTempC,
    equivalentAgedHours: eqAged,
    extraSpoilageHoursLost,
    remainingShelfLifeHours,
    thermalAbuseDetected,
    fefoRoutingAction,
  };
}
