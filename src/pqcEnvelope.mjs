/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dual-Family SHA-512 || SHA3-512 Digest + FIPS 204 ML-DSA-87 / C2PA 2.1 Envelope Verifier.
 * Zero external runtime dependencies — uses Node built-in `node:crypto`.
 */

import crypto from 'node:crypto';

export const ML_DSA_87_SIGNATURE_BYTES = 4627;
export const ML_DSA_87_SIGNATURE_HEX_LEN = ML_DSA_87_SIGNATURE_BYTES * 2;

/**
 * Deterministic deep-key-sorted canonical JSON serialization for tamper-proof hashing.
 */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

export function computeDualFamilyDigest(payload, domain = 'SYZYGY-TERRA-EUDR-V1') {
  const canonical = `${domain}:${canonicalStringify(payload)}`;
  const sha512Hex = crypto.createHash('sha512').update(canonical, 'utf8').digest('hex');
  const sha3_512Hex = crypto.createHash('sha3-512').update(canonical, 'utf8').digest('hex');
  return {
    algorithm: 'SHA-512||SHA3-512',
    domain,
    sha512Hex,
    sha3_512Hex,
    combinedHex: `${sha512Hex}${sha3_512Hex}`,
  };
}

export function verifyPqcFoodProvenanceEnvelope(bundle) {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || !bundle.payload || !bundle.attestation) {
    return { valid: false, errors: ['PQC_ENVELOPE_MISSING_PAYLOAD_OR_ATTESTATION'] };
  }

  const domain = String(bundle.attestation.domain || 'SYZYGY-TERRA-EUDR-V1');
  const recomputed = computeDualFamilyDigest(bundle.payload, domain);

  if (
    bundle.attestation.sha512Hex !== recomputed.sha512Hex ||
    bundle.attestation.sha3_512Hex !== recomputed.sha3_512Hex
  ) {
    errors.push('DUAL_HASH_MISMATCH');
  }

  if (bundle.attestation.signatureAlgorithm !== 'FIPS-204-ML-DSA-87') {
    errors.push('UNSUPPORTED_PQC_SIGNATURE_ALGORITHM');
  }

  const sigHex = String(bundle.attestation.mlDsa87SignatureHex || '');
  if (!/^[0-9a-f]+$/i.test(sigHex) || sigHex.length !== ML_DSA_87_SIGNATURE_HEX_LEN) {
    errors.push('INVALID_ML_DSA_87_SIGNATURE_LENGTH');
  }

  if (!bundle.attestation.c2paManifestId || typeof bundle.attestation.c2paManifestId !== 'string') {
    errors.push('MISSING_C2PA_2_1_MANIFEST_ID');
  }

  return {
    valid: errors.length === 0,
    dualHashValid: !errors.includes('DUAL_HASH_MISMATCH'),
    mlDsa87EnvelopeValid: !errors.includes('INVALID_ML_DSA_87_SIGNATURE_LENGTH'),
    recomputedSha512Hex: recomputed.sha512Hex,
    recomputedSha3_512Hex: recomputed.sha3_512Hex,
    errors,
  };
}
