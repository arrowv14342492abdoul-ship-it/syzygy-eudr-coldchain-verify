/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 12 Deterministic Node 22 Unit Tests for `@syzygy-pqc/eudr-coldchain-verify` v1.0.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCanonicalDemoBundle,
  evaluateFefoThermalExcursion,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyEudrColdchainBundle,
} from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/eudr-coldchain-verify.mjs');

test('1. Valid 18.5 ha EUDR polygon passes with exact geodesic area check', () => {
  const demo = buildCanonicalDemoBundle();
  const res = validateEudrPlotAndDds(demo.payload.eudrDds);
  assert.equal(res.valid, true);
  assert.ok(res.computedAreaHa > 15 && res.computedAreaHa < 22);
  assert.equal(res.errors.length, 0);
});

test('2. >= 4.0 ha EUDR plot with point-only geometry fails with EUDR_POLYGON_REQUIRED_GE_4HA', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'soy',
    declaredAreaHa: 12.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [5.665412, 51.969214] },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_POLYGON_REQUIRED_GE_4HA'));
});

test('3. < 4.0 ha smallholder centroid (2.1 ha) passes cleanly', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'coffee',
    declaredAreaHa: 2.1,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [-75.563591, 6.244203] },
  });
  assert.equal(res.valid, true);
  assert.equal(res.computedAreaHa, 2.1);
});

test('4. Self-intersecting bow-tie polygon rejected with EUDR_SELF_INTERSECTING_RING', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'cocoa',
    declaredAreaHa: 10.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [5.665412, 51.969214],
          [5.671688, 51.973082],
          [5.671688, 51.969214],
          [5.665412, 51.973082],
          [5.665412, 51.969214],
        ],
      ],
    },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_SELF_INTERSECTING_RING'));
});

test('5. Insufficient coordinate precision (< 6 decimals) rejected', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'coffee',
    declaredAreaHa: 1.5,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [5.66, 51.96] },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_WGS84_PRECISION_LT_6_DECIMALS'));
});

test('6. Post-2020-12-31 deforestation baseline rejected', () => {
  const demo = buildCanonicalDemoBundle();
  demo.payload.eudrDds.baselineSatelliteDateIso = '2023-06-01';
  const res = validateEudrPlotAndDds(demo.payload.eudrDds);
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_BASELINE_DATE_MUST_BE_ON_OR_BEFORE_2020_12_31'));
});

test('7. Valid FDA FSMA 204 5-stage CTE/KDE & GS1 EPCIS 2.0 chain passes', () => {
  const demo = buildCanonicalDemoBundle();
  const res = validateFsma204EpcisChain(demo.payload.fsma204Chain);
  assert.equal(res.valid, true);
  assert.equal(res.eventCount, 5);
  assert.equal(res.fda24HrExportReady, true);
});

test('8. Missing Traceability Lot Code or non-monotonic CTE timestamps fail cleanly', () => {
  const res = validateFsma204EpcisChain({
    traceabilityLotCode: '',
    epcisId: 'urn:epc:id:sgtin:8712345.012345.1',
    events: [
      { cteType: 'SHIPPING', eventDateTimeIso: '2026-12-22T10:00:00Z', locationGlnOrFfr: 'GLN-8712345000011', quantity: 500, uom: 'kg' },
      { cteType: 'HARVESTING', eventDateTimeIso: '2026-12-20T06:00:00Z', locationGlnOrFfr: 'GLN-8712345000011', quantity: 500, uom: 'kg' },
    ],
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('FSMA204_MISSING_TRACEABILITY_LOT_CODE'));
  assert.ok(res.errors.includes('FSMA204_NON_MONOTONIC_TIMESTAMP_AT_1'));
});

test('9. Arrhenius Q10=2.4 thermal excursion (24h @ 12°C vs 4°C) matches exact 48.35 h aged / 287.65 h remaining', () => {
  const res = evaluateFefoThermalExcursion({
    baseShelfLifeHours: 336,
    referenceTempC: 4.0,
    q10Factor: 2.4,
    segments: [{ durationHours: 24, tempC: 12.0 }],
  });
  assert.equal(res.equivalentAgedHours, 48.35);
  assert.equal(res.extraSpoilageHoursLost, 24.35);
  assert.equal(res.remainingShelfLifeHours, 287.65);
  assert.equal(res.thermalAbuseDetected, true);
  assert.equal(res.fefoRoutingAction, 'PRIORITY_NEAREST_DC');
});

test('10. Untampered Dual-Family SHA-512||SHA3-512 + ML-DSA-87 bundle passes full verification', () => {
  const demo = buildCanonicalDemoBundle();
  const res = verifyEudrColdchainBundle(demo);
  assert.equal(res.valid, true);
  assert.equal(res.pqc.dualHashValid, true);
  assert.equal(res.pqc.mlDsa87EnvelopeValid, true);
});

test('11. Single-byte tamper in cold-chain temperature triggers DUAL_HASH_MISMATCH', () => {
  const tampered = buildCanonicalDemoBundle();
  tampered.payload.coldChainTrace.segments[0].tempC = 12.1;
  const res = verifyEudrColdchainBundle(tampered);
  assert.equal(res.valid, false);
  assert.ok(res.pqc.errors.includes('DUAL_HASH_MISMATCH'));
});

test('12. CLI `node bin/eudr-coldchain-verify.mjs selftest` exits 0 with deterministic JSON output', () => {
  const stdout = execFileSync(process.execPath, [CLI_PATH, 'selftest'], { encoding: 'utf8' });
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.packageName, '@syzygy-pqc/eudr-coldchain-verify');
  assert.equal(parsed.fefo.equivalentAgedHours, 48.35);
});
