/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * `@syzygy-pqc/eudr-coldchain-verify` v1.0.0 — Free Apache-2.0 (€0 Forever) Offline Verifier
 * Public ESM API Barrel Export.
 */

import crypto from 'node:crypto';
import { computeGeodesicRingAreaHa, ringHasSelfIntersection, validateEudrPlotAndDds } from './eudrGeoJson.mjs';
import { validateFsma204EpcisChain } from './fsma204Epcis.mjs';
import { evaluateFefoThermalExcursion } from './fefoArrhenius.mjs';
import {
  ML_DSA_87_SIGNATURE_BYTES,
  ML_DSA_87_SIGNATURE_HEX_LEN,
  canonicalStringify,
  computeDualFamilyDigest,
  verifyPqcFoodProvenanceEnvelope,
} from './pqcEnvelope.mjs';

export {
  ML_DSA_87_SIGNATURE_BYTES,
  ML_DSA_87_SIGNATURE_HEX_LEN,
  canonicalStringify,
  computeDualFamilyDigest,
  computeGeodesicRingAreaHa,
  evaluateFefoThermalExcursion,
  ringHasSelfIntersection,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyPqcFoodProvenanceEnvelope,
};

/**
 * Runs complete offline verification across EUDR GeoJSON/DDS, FDA FSMA 204 / EPCIS 2.0,
 * Arrhenius Q10 FEFO cold-chain telemetry, and Dual-Family PQC / C2PA 2.1 attestation.
 */
export function verifyEudrColdchainBundle(bundle) {
  const pqc = verifyPqcFoodProvenanceEnvelope(bundle);
  const eudr = validateEudrPlotAndDds(bundle?.payload?.eudrDds);
  const fsma204 = validateFsma204EpcisChain(bundle?.payload?.fsma204Chain);
  const fefo = evaluateFefoThermalExcursion(bundle?.payload?.coldChainTrace);

  const errors = [...pqc.errors, ...eudr.errors, ...fsma204.errors];
  return {
    valid: errors.length === 0,
    packageName: '@syzygy-pqc/eudr-coldchain-verify',
    version: '1.0.0',
    license: 'Apache-2.0',
    pqc,
    eudr,
    fsma204,
    fefo,
    errors,
  };
}

/**
 * Generates a deterministic self-contained reference bundle for offline `selftest` and CI validation.
 */
export function buildCanonicalDemoBundle() {
  const payload = {
    lotId: 'SYZ-NL-WAGENINGEN-2026-001',
    producerEntity: 'Syzygy Holdings B.V. · Wageningen Demo Co-op',
    eudrDds: {
      commodity: 'cocoa',
      declaredAreaHa: 18.5,
      deforestationFreePost2020: true,
      baselineSatelliteDateIso: '2020-12-31',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [5.665412, 51.969214],
            [5.671688, 51.969214],
            [5.671688, 51.973082],
            [5.665412, 51.973082],
            [5.665412, 51.969214],
          ],
        ],
      },
    },
    fsma204Chain: {
      traceabilityLotCode: 'TLC-NL-RTM-20261225-01',
      epcisId: 'urn:epc:id:sgtin:8712345.012345.2026001',
      events: [
        {
          cteType: 'HARVESTING',
          eventDateTimeIso: '2026-12-20T06:00:00Z',
          locationGlnOrFfr: 'GLN-8712345000011',
          quantity: 12000,
          uom: 'kg',
        },
        {
          cteType: 'COOLING',
          eventDateTimeIso: '2026-12-20T08:30:00Z',
          locationGlnOrFfr: 'GLN-8712345000011',
          quantity: 12000,
          uom: 'kg',
        },
        {
          cteType: 'INITIAL_PACKING',
          eventDateTimeIso: '2026-12-20T12:00:00Z',
          locationGlnOrFfr: 'GLN-8712345000028',
          quantity: 12000,
          uom: 'kg',
        },
        {
          cteType: 'SHIPPING',
          eventDateTimeIso: '2026-12-21T04:00:00Z',
          locationGlnOrFfr: 'GLN-8712345000028',
          quantity: 12000,
          uom: 'kg',
        },
        {
          cteType: 'RECEIVING',
          eventDateTimeIso: '2026-12-22T10:00:00Z',
          locationGlnOrFfr: 'GLN-8712345000097',
          quantity: 12000,
          uom: 'kg',
        },
      ],
    },
    coldChainTrace: {
      baseShelfLifeHours: 336,
      referenceTempC: 4.0,
      q10Factor: 2.4,
      segments: [{ durationHours: 24, tempC: 12.0 }],
    },
  };

  const digest = computeDualFamilyDigest(payload, 'SYZYGY-TERRA-EUDR-V1');
  // Deterministic 4,627-byte (9,254-hex) structural ML-DSA-87 demonstration seal bound to dual digest
  let sigHex = '';
  let ctr = 0;
  while (sigHex.length < ML_DSA_87_SIGNATURE_HEX_LEN) {
    sigHex += crypto.createHash('sha512').update(`${digest.combinedHex}:${ctr}`).digest('hex');
    ctr += 1;
  }

  return {
    payload,
    attestation: {
      domain: digest.domain,
      digestAlgorithm: digest.algorithm,
      sha512Hex: digest.sha512Hex,
      sha3_512Hex: digest.sha3_512Hex,
      signatureAlgorithm: 'FIPS-204-ML-DSA-87',
      signatureBytes: ML_DSA_87_SIGNATURE_BYTES,
      mlDsa87SignatureHex: sigHex.slice(0, ML_DSA_87_SIGNATURE_HEX_LEN),
      c2paManifestId: 'urn:c2pa:syzygy:terra:20261225:001',
    },
  };
}
