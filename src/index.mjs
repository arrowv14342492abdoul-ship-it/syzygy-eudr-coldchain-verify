/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * `@syzygy-pqc/eudr-coldchain-verify` v1.1.0 — Free Apache-2.0 (€0 Forever) Offline Verifier
 * Uses `@noble/post-quantum` (`deps=1`) for real FIPS 204 ML-DSA-87 signature verification.
 */

import {
  computeGeodesicRingAreaHa,
  computeSignedGeodesicRingAreaM2,
  countDecimalPlaces,
  inspectRawGeoJsonCoordinatePrecision,
  parseStrictIsoDate,
  ringHasSelfIntersection,
  validateEudrPlotAndDds,
} from './eudrGeoJson.mjs';
import { exportFsma204SortableCsv, validateFsma204EpcisChain } from './fsma204Epcis.mjs';
import {
  computeArrheniusAccelerationFactor,
  evaluateFefoThermalExcursion,
} from './fefoArrhenius.mjs';
import {
  ML_DSA_87_PUBLIC_KEY_BYTES,
  ML_DSA_87_SIGNATURE_BYTES,
  ML_DSA_87_SIGNATURE_HEX_LEN,
  ML_DSA_87_SPKI_HEADER_HEX,
  canonicalStringify,
  computeDualFamilyDigest,
  extractMlDsa87RawPublicKeyFromSpkiPem,
  generateMlDsa87Keypair,
  signPqcFoodProvenanceBundle,
  verifyPqcFoodProvenanceEnvelope,
  wrapMlDsa87PublicKeyToSpkiPem,
} from './pqcEnvelope.mjs';
import { toCycloneDx16Cbom, toSarif210 } from './exporters.mjs';

export const PACKAGE_VERSION = '1.1.0';

export {
  ML_DSA_87_PUBLIC_KEY_BYTES,
  ML_DSA_87_SIGNATURE_BYTES,
  ML_DSA_87_SIGNATURE_HEX_LEN,
  ML_DSA_87_SPKI_HEADER_HEX,
  canonicalStringify,
  computeArrheniusAccelerationFactor,
  computeDualFamilyDigest,
  computeGeodesicRingAreaHa,
  computeSignedGeodesicRingAreaM2,
  countDecimalPlaces,
  evaluateFefoThermalExcursion,
  exportFsma204SortableCsv,
  extractMlDsa87RawPublicKeyFromSpkiPem,
  generateMlDsa87Keypair,
  inspectRawGeoJsonCoordinatePrecision,
  parseStrictIsoDate,
  ringHasSelfIntersection,
  signPqcFoodProvenanceBundle,
  toCycloneDx16Cbom,
  toSarif210,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyPqcFoodProvenanceEnvelope,
  wrapMlDsa87PublicKeyToSpkiPem,
};

/**
 * Runs complete offline verification across EUDR GeoJSON/DDS, FDA FSMA 204 / EPCIS 2.0,
 * Arrhenius/MKT/Q10 FEFO cold-chain telemetry, and real FIPS 204 ML-DSA-87 attestation.
 * Spoiled / `QUARANTINE_INSPECT` lots fail `valid: false` cleanly!
 */
export function verifyEudrColdchainBundle(bundle, options = {}) {
  const pqc = verifyPqcFoodProvenanceEnvelope(bundle, options);
  const eudr = validateEudrPlotAndDds(bundle?.payload?.eudrDds, options);
  const fsma204 = validateFsma204EpcisChain(bundle?.payload?.fsma204Chain, options);

  let fefo;
  try {
    fefo = evaluateFefoThermalExcursion(bundle?.payload?.coldChainTrace);
  } catch (err) {
    fefo = {
      valid: false,
      fefoRoutingAction: 'QUARANTINE_INSPECT',
      errors: [err instanceof Error ? err.message : 'INVALID_FEFO_KINETIC_PARAMETERS'],
    };
  }

  const errors = [...pqc.errors, ...eudr.errors, ...fsma204.errors, ...(fefo.errors || [])];
  return {
    valid: errors.length === 0,
    packageName: '@syzygy-pqc/eudr-coldchain-verify',
    version: PACKAGE_VERSION,
    license: 'Apache-2.0',
    pqc,
    eudr,
    fsma204,
    fefo,
    errors,
  };
}

/**
 * Generates a real cryptographically signed FIPS 204 ML-DSA-87 reference bundle for offline `selftest`.
 */
export function buildCanonicalDemoBundle() {
  const payload = {
    lotId: 'SYZ-NL-WAGENINGEN-2026-001',
    producerEntity: 'Syzygy Holdings B.V. · Wageningen Demo Co-op',
    eudrDds: {
      commodity: 'cocoa',
      countryRiskTier: 'STANDARD',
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
      productDescription: 'Fermented Raw Cocoa Beans (Grade A)',
      tlcSource: 'GLN-8712345000028',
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
          referenceDocType: 'BOL',
          referenceDocNumber: 'BOL-RTM-2026-8841',
        },
        {
          cteType: 'RECEIVING',
          eventDateTimeIso: '2026-12-22T10:00:00Z',
          locationGlnOrFfr: 'GLN-8712345000097',
          quantity: 12000,
          uom: 'kg',
          referenceDocType: 'PO',
          referenceDocNumber: 'PO-NL-2026-0091',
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

  // Real FIPS 204 ML-DSA-87 keypair + real lattice signature via @noble/post-quantum
  const deterministicSeed = new Uint8Array(32).fill(0x5a);
  const keypair = generateMlDsa87Keypair(deterministicSeed);
  return signPqcFoodProvenanceBundle(payload, keypair, {
    domain: 'SYZYGY-TERRA-EUDR-V1',
    c2paManifestId: 'urn:c2pa:syzygy:terra:20261230:001',
  });
}
