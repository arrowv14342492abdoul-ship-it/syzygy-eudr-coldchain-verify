/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * True Arrhenius + Mean Kinetic Temperature (MKT) + Q10 Cold-Chain Spoilage & FEFO Engine.
 * Aligned with EU FOODGUARD, USP <1079> / ICH Q1A MKT, and SYZ-AQUA-COLDCHAIN (#181).
 */

const GAS_CONSTANT_KJ_MOL_K = 8.314462618e-3; // kJ / (mol * K)
const DEFAULT_ACTIVATION_ENERGY_KJ_MOL = 65.0; // Typical chilled food/biologic spoilage Ea (USP MKT ~83.144 kJ/mol for pharma)
const KELVIN_OFFSET = 273.15;

function round2(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Computes true Arrhenius rate multiplier relative to `referenceTempC`:
 *   k(T) / k(T_ref) = exp((Ea / R) * (1 / T_ref_K - 1 / T_K))
 */
export function computeArrheniusAccelerationFactor(tempC, referenceTempC, activationEnergyKJPerMol = DEFAULT_ACTIVATION_ENERGY_KJ_MOL) {
  const tK = tempC + KELVIN_OFFSET;
  const tRefK = referenceTempC + KELVIN_OFFSET;
  if (!Number.isFinite(tK) || !Number.isFinite(tRefK) || tK <= 0 || tRefK <= 0) {
    throw new Error('INVALID_KELVIN_TEMPERATURE');
  }
  return Math.exp((activationEnergyKJPerMol / GAS_CONSTANT_KJ_MOL_K) * (1 / tRefK - 1 / tK));
}

/**
 * Evaluates cold-chain thermal excursion telemetry using BOTH Q10 and true Arrhenius kinetics,
 * computes time-weighted Mean Kinetic Temperature (MKT), and emits hard failure `errors[]`
 * when inputs are invalid/NaN or when the lot reaches `QUARANTINE_INSPECT` / spoiled state.
 */
export function evaluateFefoThermalExcursion(trace) {
  const errors = [];
  if (!trace || typeof trace !== 'object') {
    return {
      valid: false,
      errors: ['COLDCHAIN_INVALID_TRACE_OBJECT'],
      fefoRoutingAction: 'QUARANTINE_INSPECT',
    };
  }

  const baseShelfLifeHours = Number(trace.baseShelfLifeHours ?? 336);
  const referenceTempC = Number(trace.referenceTempC ?? 4.0);
  const q10Factor = Number(trace.q10Factor ?? 2.4);
  const activationEnergyKJPerMol = Number(trace.activationEnergyKJPerMol ?? DEFAULT_ACTIVATION_ENERGY_KJ_MOL);
  const kineticModel = String(trace.kineticModel || 'Q10').toUpperCase() === 'ARRHENIUS' ? 'ARRHENIUS' : 'Q10';
  const segments = Array.isArray(trace.segments) ? trace.segments : null;

  if (
    !Number.isFinite(baseShelfLifeHours) ||
    baseShelfLifeHours <= 0 ||
    !Number.isFinite(referenceTempC) ||
    referenceTempC < -80 ||
    referenceTempC > 100 ||
    !Number.isFinite(q10Factor) ||
    q10Factor <= 1.0 ||
    q10Factor > 10.0 ||
    !Number.isFinite(activationEnergyKJPerMol) ||
    activationEnergyKJPerMol <= 0 ||
    !segments
  ) {
    throw new Error('INVALID_FEFO_KINETIC_PARAMETERS');
  }

  let totalRealHours = 0;
  let totalQ10AgedHours = 0;
  let totalArrheniusAgedHours = 0;
  let mktWeightedSum = 0;
  let peakTempC = -Infinity;
  let minTempC = Infinity;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (!seg || typeof seg !== 'object') {
      errors.push(`COLDCHAIN_INVALID_SEGMENT_AT_${i}`);
      continue;
    }
    const dtHours = Number(seg.durationHours);
    const tempC = Number(seg.tempC);
    if (!Number.isFinite(dtHours) || dtHours < 0) {
      errors.push(`COLDCHAIN_INVALID_DURATION_AT_${i}`);
      continue;
    }
    if (!Number.isFinite(tempC) || tempC < -273.15 || tempC > 150) {
      errors.push(`COLDCHAIN_INVALID_TEMPERATURE_AT_${i}`);
      continue;
    }
    if (tempC > peakTempC) peakTempC = tempC;
    if (tempC < minTempC) minTempC = tempC;
    totalRealHours += dtHours;
    totalQ10AgedHours += dtHours * Math.pow(q10Factor, (tempC - referenceTempC) / 10);
    const arrhMult = computeArrheniusAccelerationFactor(tempC, referenceTempC, activationEnergyKJPerMol);
    totalArrheniusAgedHours += dtHours * arrhMult;
    mktWeightedSum += dtHours * Math.exp(-activationEnergyKJPerMol / (GAS_CONSTANT_KJ_MOL_K * (tempC + KELVIN_OFFSET)));
  }

  const primaryAgedRaw = kineticModel === 'ARRHENIUS' ? totalArrheniusAgedHours : totalQ10AgedHours;
  const eqAged = round2(primaryAgedRaw);
  const arrheniusEqAged = round2(totalArrheniusAgedHours);
  const q10EqAged = round2(totalQ10AgedHours);
  const extraSpoilageHoursLost = round2(Math.max(0, eqAged - totalRealHours));
  const remainingShelfLifeHours = round2(Math.max(0, baseShelfLifeHours - eqAged));
  const thermalAbuseDetected = extraSpoilageHoursLost > 12.0;

  let meanKineticTempC = referenceTempC;
  if (totalRealHours > 0 && mktWeightedSum > 0) {
    const avgExp = mktWeightedSum / totalRealHours;
    meanKineticTempC = round2(-activationEnergyKJPerMol / (GAS_CONSTANT_KJ_MOL_K * Math.log(avgExp)) - KELVIN_OFFSET);
  }

  let fefoRoutingAction = 'STANDARD_DC';
  if (errors.length > 0 || remainingShelfLifeHours < 48 || extraSpoilageHoursLost > 96) {
    fefoRoutingAction = 'QUARANTINE_INSPECT';
  } else if (thermalAbuseDetected) {
    fefoRoutingAction = 'PRIORITY_NEAREST_DC';
  }

  if (fefoRoutingAction === 'QUARANTINE_INSPECT' && errors.length === 0) {
    errors.push(
      remainingShelfLifeHours <= 0
        ? 'COLDCHAIN_LOT_SPOILED_ZERO_REMAINING_SHELF_LIFE'
        : 'COLDCHAIN_QUARANTINE_THERMAL_EXCURSION',
    );
  }

  return {
    valid: errors.length === 0,
    kineticModel,
    baseShelfLifeHours,
    referenceTempC,
    q10Factor,
    activationEnergyKJPerMol,
    totalRealHours: round2(totalRealHours),
    peakTempC: totalRealHours > 0 || Number.isFinite(peakTempC) ? round2(peakTempC) : referenceTempC,
    minTempC: totalRealHours > 0 || Number.isFinite(minTempC) ? round2(minTempC) : referenceTempC,
    meanKineticTempC,
    equivalentAgedHours: eqAged,
    q10EquivalentAgedHours: q10EqAged,
    arrheniusEquivalentAgedHours: arrheniusEqAged,
    extraSpoilageHoursLost,
    remainingShelfLifeHours,
    thermalAbuseDetected,
    fefoRoutingAction,
    errors,
  };
}
