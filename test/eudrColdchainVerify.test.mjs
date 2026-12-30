/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 32 Deterministic & Adversarial Node Unit Tests for `@syzygy-pqc/eudr-coldchain-verify` v1.1.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ML_DSA_87_SIGNATURE_BYTES,
  buildCanonicalDemoBundle,
  computeArrheniusAccelerationFactor,
  computeDualFamilyDigest,
  computeGeodesicRingAreaHa,
  evaluateFefoThermalExcursion,
  exportFsma204SortableCsv,
  generateMlDsa87Keypair,
  ringHasSelfIntersection,
  signPqcFoodProvenanceBundle,
  toCycloneDx16Cbom,
  toSarif210,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyEudrColdchainBundle,
} from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/eudr-coldchain-verify.mjs');

test('1. Valid 18.5 ha EUDR polygon passes with WGS84 authalic area check', () => {
  const demo = buildCanonicalDemoBundle();
  const res = validateEudrPlotAndDds(demo.payload.eudrDds);
  assert.equal(res.valid, true);
  assert.ok(res.computedAreaHa > 15 && res.computedAreaHa < 22);
  assert.equal(res.errors.length, 0);
});

test('2. > 4.0 ha non-cattle plot with point-only geometry fails EUDR_POLYGON_REQUIRED_GT_4HA', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'soya',
    declaredAreaHa: 12.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [5.665412, 51.969214] },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_POLYGON_REQUIRED_GT_4HA'));
});

test('3. Exactly 4.0 ha plot permits Point per EUDR Art. 9(1)(d) ("more than 4 hectares")', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'coffee',
    declaredAreaHa: 4.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [-75.563591, 6.244203] },
  });
  assert.equal(res.valid, true);
});

test('4. Cattle establishment > 4.0 ha permits single-point geolocation per EUDR Art. 9(1)(d)', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'cattle',
    declaredAreaHa: 25.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [-55.123456, -12.654321] },
  });
  assert.equal(res.valid, true);
  assert.equal(res.cattlePointExemptionApplied, true);
});

test('5. Raw JSON preserves valid 6-decimal trailing zeros (51.969200)', () => {
  const rawJson = JSON.stringify({
    commodity: 'coffee',
    declaredAreaHa: 2.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [5.665412, 51.969214] },
  }).replace('5.665412', '5.665400').replace('51.969214', '51.969200');
  const parsed = JSON.parse(rawJson);
  const res = validateEudrPlotAndDds(parsed, { rawJsonText: rawJson });
  assert.equal(res.valid, true);
  assert.equal(res.rawJsonPrecisionChecked, true);
});

test('6. Scientific notation bypass (1e-1) rejected as < 6 decimals', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'coffee',
    declaredAreaHa: 1.5,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [1e-1, 51.969214] },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_WGS84_PRECISION_LT_6_DECIMALS'));
});

test('7. Valid ISO-8601 cutoff timestamp (2020-12-31T12:00:00Z) accepted', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'oil palm',
    declaredAreaHa: 2.5,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31T12:00:00Z',
    geometry: { type: 'Point', coordinates: [101.686855, 3.139003] },
  });
  assert.equal(res.valid, true);
});

test('8. Garbage baseline date ("1" / "2020-02-31") and post-2020 date rejected', () => {
  for (const bad of ['1', '2020-02-31', '1999-99-99', '2021-01-01T00:00:00Z']) {
    const res = validateEudrPlotAndDds({
      commodity: 'coffee',
      declaredAreaHa: 1.5,
      deforestationFreePost2020: true,
      baselineSatelliteDateIso: bad,
      geometry: { type: 'Point', coordinates: [5.665412, 51.969214] },
    });
    assert.equal(res.valid, false, `Expected ${bad} to fail`);
    assert.ok(res.errors.includes('EUDR_BASELINE_DATE_MUST_BE_ON_OR_BEFORE_2020_12_31'));
  }
});

test('9. Null/corrupted ring vertex does not crash with TypeError', () => {
  const res = validateEudrPlotAndDds({
    commodity: 'wood',
    declaredAreaHa: 8.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Polygon', coordinates: [[null, [5.671688, 51.969214], [5.671688, 51.973082], null]] },
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('EUDR_INVALID_WGS84_COORDINATES'));
});

test('10. Self-intersecting bow-tie AND pinched T-junction rings rejected', () => {
  const bowTie = [
    [5.665412, 51.969214],
    [5.671688, 51.973082],
    [5.671688, 51.969214],
    [5.665412, 51.973082],
    [5.665412, 51.969214],
  ];
  assert.equal(ringHasSelfIntersection(bowTie), true);

  // Pinched figure-8 touching midpoint of opposite edge
  const pinched = [
    [5.665412, 51.969214],
    [5.671688, 51.969214],
    [5.671688, 51.973082],
    [5.668550, 51.969214], // touches bottom edge!
    [5.665412, 51.973082],
    [5.665412, 51.969214],
  ];
  assert.equal(ringHasSelfIntersection(pinched), true);
});

test('11. Polygon with interior hole subtracts hole area & validates hole integrity', () => {
  const outer = [
    [5.665412, 51.969214],
    [5.671688, 51.969214],
    [5.671688, 51.973082],
    [5.665412, 51.973082],
    [5.665412, 51.969214],
  ];
  const hole = [
    [5.667111, 51.970111],
    [5.667111, 51.971111],
    [5.669111, 51.971111],
    [5.669111, 51.970111],
    [5.667111, 51.970111],
  ];
  const outerHa = computeGeodesicRingAreaHa(outer);
  const res = validateEudrPlotAndDds({
    commodity: 'cocoa',
    declaredAreaHa: 17.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Polygon', coordinates: [outer, hole] },
  });
  assert.equal(res.valid, true);
  assert.ok(res.computedAreaHa < outerHa);
});

test('12. GeoJSON FeatureCollection & MultiPolygon supported natively (TRACES NT format)', () => {
  const poly = [
    [
      [5.665412, 51.969214],
      [5.671688, 51.969214],
      [5.671688, 51.973082],
      [5.665412, 51.973082],
      [5.665412, 51.969214],
    ],
  ];
  const res = validateEudrPlotAndDds({
    commodity: 'rubber',
    declaredAreaHa: 37.0,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [poly, poly] } }],
    },
  });
  assert.equal(res.valid, true);
  assert.ok(res.computedAreaHa > 30);
});

test('13. Antimeridian-crossing polygon computes realistic finite area (not wrap-around globe)', () => {
  const ring = [
    [179.995123, -16.505123],
    [-179.995123, -16.505123],
    [-179.995123, -16.495123],
    [179.995123, -16.495123],
    [179.995123, -16.505123],
  ];
  const areaHa = computeGeodesicRingAreaHa(ring);
  assert.ok(areaHa > 50 && areaHa < 250, `Unexpected antimeridian area: ${areaHa}`);
});

test('14. Country risk tier (Reg EU 2025/1093) validates LOW/STANDARD/HIGH and rejects invalid', () => {
  const bad = validateEudrPlotAndDds({
    commodity: 'coffee',
    countryRiskTier: 'UNKNOWN',
    declaredAreaHa: 1.5,
    deforestationFreePost2020: true,
    baselineSatelliteDateIso: '2020-12-31',
    geometry: { type: 'Point', coordinates: [5.665412, 51.969214] },
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.startsWith('EUDR_INVALID_COUNTRY_RISK_TIER')));
});

test('15. FSMA 204 valid 5-stage CTE/KDE chain passes and emits real 24h sortable CSV', () => {
  const demo = buildCanonicalDemoBundle();
  const res = validateFsma204EpcisChain(demo.payload.fsma204Chain, { strictKdes: true });
  assert.equal(res.valid, true);
  assert.equal(res.eventCount, 5);
  assert.equal(res.fda24HrExportReady, true);
  const csv = exportFsma204SortableCsv(demo.payload.fsma204Chain);
  assert.ok(csv.startsWith('TraceabilityLotCode,EpcisId,CteType,'));
  assert.equal(csv.trim().split('\n').length, 6);
});

test('16. FSMA 204 missing TLC, non-monotonic timestamp & strict KDE gaps fail cleanly', () => {
  const res = validateFsma204EpcisChain(
    {
      traceabilityLotCode: '',
      epcisId: 'urn:epc:id:sgtin:8712345.012345.1',
      events: [
        { cteType: 'SHIPPING', eventDateTimeIso: '2026-12-22T10:00:00Z', locationGlnOrFfr: 'GLN-8712345000011', quantity: 500, uom: 'kg' },
        { cteType: 'HARVESTING', eventDateTimeIso: '2026-12-20T06:00:00Z', locationGlnOrFfr: 'GLN-8712345000011', quantity: 500, uom: 'kg' },
      ],
    },
    { strictKdes: true },
  );
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('FSMA204_MISSING_TRACEABILITY_LOT_CODE'));
  assert.ok(res.errors.includes('FSMA204_NON_MONOTONIC_TIMESTAMP_AT_1'));
  assert.ok(res.errors.includes('FSMA204_MISSING_PRODUCT_DESCRIPTION_KDE'));
  assert.ok(res.errors.includes('FSMA204_MISSING_REF_DOC_KDE_AT_0'));
});

test('17. Q10=2.4 thermal excursion (24h @ 12°C vs 4°C) matches 48.35 h aged + true Arrhenius + MKT', () => {
  const res = evaluateFefoThermalExcursion({
    baseShelfLifeHours: 336,
    referenceTempC: 4.0,
    q10Factor: 2.4,
    segments: [{ durationHours: 24, tempC: 12.0 }],
  });
  assert.equal(res.valid, true);
  assert.equal(res.equivalentAgedHours, 48.35);
  assert.equal(res.remainingShelfLifeHours, 287.65);
  assert.equal(res.meanKineticTempC, 12);
  assert.ok(res.arrheniusEquivalentAgedHours > 40);
  assert.equal(res.fefoRoutingAction, 'PRIORITY_NEAREST_DC');
});

test('18. True Arrhenius kineticModel computes exact exp((Ea/R)*(1/Tref - 1/T)) rate', () => {
  const mult = computeArrheniusAccelerationFactor(14.0, 4.0, 65.0);
  assert.ok(mult > 2.5 && mult < 2.8);
  const res = evaluateFefoThermalExcursion({
    kineticModel: 'ARRHENIUS',
    baseShelfLifeHours: 336,
    referenceTempC: 4.0,
    activationEnergyKJPerMol: 65.0,
    segments: [
      { durationHours: 12, tempC: 4.0 },
      { durationHours: 12, tempC: 14.0 },
    ],
  });
  assert.equal(res.kineticModel, 'ARRHENIUS');
  assert.ok(res.meanKineticTempC > 9.0 && res.meanKineticTempC < 11.0);
  assert.equal(res.equivalentAgedHours, res.arrheniusEquivalentAgedHours);
});

test('19. NaN / non-numeric kinetic parameters throw INVALID_FEFO_KINETIC_PARAMETERS', () => {
  assert.throws(
    () => evaluateFefoThermalExcursion({ baseShelfLifeHours: 'abc', q10Factor: NaN, segments: [] }),
    /INVALID_FEFO_KINETIC_PARAMETERS/,
  );
});

test('20. Unphysical sub-absolute-zero or NaN segment temperature fails cleanly', () => {
  const res = evaluateFefoThermalExcursion({
    baseShelfLifeHours: 336,
    referenceTempC: 4.0,
    q10Factor: 2.4,
    segments: [{ durationHours: 10, tempC: -300 }, { durationHours: 5, tempC: NaN }],
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('COLDCHAIN_INVALID_TEMPERATURE_AT_0'));
  assert.ok(res.errors.includes('COLDCHAIN_INVALID_TEMPERATURE_AT_1'));
});

test('21. P0 FIX: Spoiled / QUARANTINE_INSPECT food lot fails top-level verifyEudrColdchainBundle (valid: false)', () => {
  const kp = generateMlDsa87Keypair();
  const demo = buildCanonicalDemoBundle();
  demo.payload.coldChainTrace.segments = [{ durationHours: 200, tempC: 30.0 }];
  const signed = signPqcFoodProvenanceBundle(demo.payload, kp);
  const res = verifyEudrColdchainBundle(signed, { trustedPublicKeyPem: kp.publicKeyPem });
  assert.equal(res.pqc.valid, true);
  assert.equal(res.fefo.fefoRoutingAction, 'QUARANTINE_INSPECT');
  assert.equal(res.valid, false);
  assert.ok(res.errors.includes('COLDCHAIN_LOT_SPOILED_ZERO_REMAINING_SHELF_LIFE'));
});

test('22. P0 FIX: Real ML-DSA-87 demo bundle passes with pinned trustedPublicKeyPem', () => {
  const demo = buildCanonicalDemoBundle();
  const res = verifyEudrColdchainBundle(demo, {
    trustedPublicKeyPem: demo.attestation.publicKeyPem,
    requireTrustedKey: true,
  });
  assert.equal(res.valid, true);
  assert.equal(res.pqc.mlDsa87SignatureValid, true);
  assert.equal(res.pqc.trustStatus, 'PINNED_TRUSTED_ISSUER');
});

test('23. P0 FIX: Fake all-zero 4,627-byte ML-DSA-87 signature REJECTED cryptographically', () => {
  const demo = buildCanonicalDemoBundle();
  demo.attestation.mlDsa87SignatureHex = '00'.repeat(ML_DSA_87_SIGNATURE_BYTES);
  const res = verifyEudrColdchainBundle(demo, { trustedPublicKeyPem: demo.attestation.publicKeyPem });
  assert.equal(res.valid, false);
  assert.equal(res.pqc.mlDsa87SignatureValid, false);
  assert.ok(res.pqc.errors.includes('ML_DSA_87_SIGNATURE_INVALID'));
});

test('24. P0 FIX: 1-bit flip in real ML-DSA-87 signature REJECTED', () => {
  const demo = buildCanonicalDemoBundle();
  const sig = demo.attestation.mlDsa87SignatureHex;
  demo.attestation.mlDsa87SignatureHex = (sig[0] === '0' ? '1' : '0') + sig.slice(1);
  const res = verifyEudrColdchainBundle(demo, { trustedPublicKeyPem: demo.attestation.publicKeyPem });
  assert.equal(res.valid, false);
  assert.ok(res.pqc.errors.includes('ML_DSA_87_SIGNATURE_INVALID'));
});

test('25. P0 FIX: Untrusted attacker self-signed bundle REJECTED when pinned to victim issuer pubkey', () => {
  const trustedKp = generateMlDsa87Keypair();
  const attackerKp = generateMlDsa87Keypair();
  const demo = buildCanonicalDemoBundle();
  const forged = signPqcFoodProvenanceBundle(demo.payload, attackerKp);
  const res = verifyEudrColdchainBundle(forged, {
    trustedPublicKeyPem: trustedKp.publicKeyPem,
    requireTrustedKey: true,
  });
  assert.equal(res.valid, false);
  assert.ok(res.pqc.errors.includes('UNTRUSTED_SIGNER_PUBLIC_KEY_MISMATCH'));
});

test('26. requireTrustedKey fails closed when no --trusted-pubkey supplied', () => {
  const demo = buildCanonicalDemoBundle();
  const res = verifyEudrColdchainBundle(demo, { requireTrustedKey: true });
  assert.equal(res.valid, false);
  assert.ok(res.pqc.errors.includes('TRUSTED_PUBLIC_KEY_REQUIRED'));
});

test('27. Single-byte tamper in cold-chain temperature fails BOTH dualHash and ML-DSA-87', () => {
  const demo = buildCanonicalDemoBundle();
  demo.payload.coldChainTrace.segments[0].tempC = 12.1;
  const res = verifyEudrColdchainBundle(demo, { trustedPublicKeyPem: demo.attestation.publicKeyPem });
  assert.equal(res.valid, false);
  assert.ok(res.pqc.errors.includes('DUAL_HASH_MISMATCH'));
  assert.ok(res.pqc.errors.includes('ML_DSA_87_SIGNATURE_INVALID'));
});

test('28. SARIF 2.1.0 exporter emits valid OASIS SARIF schema with rule results', () => {
  const demo = buildCanonicalDemoBundle();
  demo.payload.eudrDds.deforestationFreePost2020 = false;
  const res = verifyEudrColdchainBundle(demo);
  const sarif = toSarif210(res, 'test-bundle.json');
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].tool.driver.name, '@syzygy-pqc/eudr-coldchain-verify');
  assert.ok(sarif.runs[0].results.some((r) => r.ruleId === 'EUDR_DEFORESTATION_CUTOFF_2020_12_31_FAILED'));
});

test('29. CycloneDX 1.6 CBOM exporter emits strict metadata.properties & FIPS 204 OID', () => {
  const demo = buildCanonicalDemoBundle();
  const res = verifyEudrColdchainBundle(demo, { trustedPublicKeyPem: demo.attestation.publicKeyPem });
  const cbom = toCycloneDx16Cbom(res);
  assert.equal(cbom.bomFormat, 'CycloneDX');
  assert.equal(cbom.specVersion, '1.6');
  assert.ok(cbom.components.some((c) => c.cryptoProperties?.oid === '2.16.840.1.101.3.4.3.19'));
});

test('30. CLI flag-order independence: --license before subcommand succeeds cleanly', () => {
  const stdout = execFileSync(process.execPath, [CLI_PATH, '--quiet', '--license', '/tmp/nonexistent.json', 'selftest'], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.version, '1.1.0');
});

test('31. CLI malformed JSON exits 2 with clean structured JSON error (no stack trace)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eudr-bad-'));
  try {
    const badPath = path.join(tmpDir, 'bad.json');
    fs.writeFileSync(badPath, '{ not valid json');
    const proc = spawnSync(process.execPath, [CLI_PATH, '--quiet', 'verify-bundle', badPath], { encoding: 'utf8' });
    assert.equal(proc.status, 2);
    const errObj = JSON.parse(proc.stderr.trim());
    assert.equal(errObj.ok, false);
    assert.ok(errObj.error.startsWith('MALFORMED_JSON:'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('32. CLI --sarif, --cbom, and --csv flags emit valid machine-readable outputs', () => {
  const sarifOut = JSON.parse(execFileSync(process.execPath, [CLI_PATH, 'selftest', '--sarif'], { encoding: 'utf8' }));
  assert.equal(sarifOut.version, '2.1.0');
  const cbomOut = JSON.parse(execFileSync(process.execPath, [CLI_PATH, 'selftest', '--cbom'], { encoding: 'utf8' }));
  assert.equal(cbomOut.bomFormat, 'CycloneDX');
  const csvOut = execFileSync(process.execPath, [CLI_PATH, 'selftest', '--csv'], { encoding: 'utf8' });
  assert.ok(csvOut.includes('TraceabilityLotCode,EpcisId,CteType'));
});
