/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real Cryptographic Dual-Family SHA-512 || SHA3-512 Digest + FIPS 204 ML-DSA-87 Verifier.
 * Uses `@noble/post-quantum` (`ml_dsa87.verify` / `ml_dsa87.sign` / `ml_dsa87.keygen`, `deps=1`)
 * and Node built-in `node:crypto` for timing-safe 1024-bit digest verification.
 *
 * Security Invariants:
 *   - Enforces exact FIPS 204 ML-DSA-87 sizes: public key = 2,592 B, signature = 4,627 B.
 *   - Validates RFC 9881 SPKI ASN.1 DER header & OID `2.16.840.1.101.3.4.3.19` (`id-ml-dsa-87`).
 *   - Cryptographically verifies ML-DSA-87 signatures (rejects `"00".repeat(4627)` & 1-bit flips!).
 *   - Supports `--trusted-pubkey` / `options.trustedPublicKeyPem` issuer key-pinning.
 */

import crypto from 'node:crypto';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';

export const ML_DSA_87_PUBLIC_KEY_BYTES = 2592;
export const ML_DSA_87_SIGNATURE_BYTES = 4627;
export const ML_DSA_87_SIGNATURE_HEX_LEN = ML_DSA_87_SIGNATURE_BYTES * 2;
/** RFC 9881 ASN.1 DER SubjectPublicKeyInfo prefix for id-ml-dsa-87 (OID 2.16.840.1.101.3.4.3.19). */
export const ML_DSA_87_SPKI_HEADER_HEX = '30820a32300b060960864801650304031303820a2100';
const ML_DSA_87_SPKI_HEADER = Buffer.from(ML_DSA_87_SPKI_HEADER_HEX, 'hex');

function timingSafeHexEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a.toLowerCase(), 'utf8'), Buffer.from(b.toLowerCase(), 'utf8'));
  } catch {
    return false;
  }
}

/**
 * Deterministic deep-key-sorted canonical JSON serialization (RFC 8785 JCS compatible for JSON data).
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
    canonical,
    sha512Hex,
    sha3_512Hex,
    combinedHex: `${sha512Hex}${sha3_512Hex}`,
  };
}

export function wrapMlDsa87PublicKeyToSpkiPem(rawPubKey) {
  if (!(rawPubKey instanceof Uint8Array) || rawPubKey.length !== ML_DSA_87_PUBLIC_KEY_BYTES) {
    throw new Error(`ML-DSA-87 raw public key must be exactly ${ML_DSA_87_PUBLIC_KEY_BYTES} bytes.`);
  }
  const der = Buffer.concat([ML_DSA_87_SPKI_HEADER, Buffer.from(rawPubKey)]);
  const b64 = der.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN PUBLIC KEY-----\n${b64}\n-----END PUBLIC KEY-----\n`;
}

export function extractMlDsa87RawPublicKeyFromSpkiPem(pem) {
  const clean = String(pem || '')
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!clean) throw new Error('EMPTY_SPKI_PEM');
  const der = Buffer.from(clean, 'base64');
  const expectedDerLen = ML_DSA_87_SPKI_HEADER.length + ML_DSA_87_PUBLIC_KEY_BYTES;
  if (der.length !== expectedDerLen) {
    throw new Error(`INVALID_ML_DSA_87_SPKI_LENGTH:${der.length}!=${expectedDerLen}`);
  }
  if (!crypto.timingSafeEqual(der.subarray(0, ML_DSA_87_SPKI_HEADER.length), ML_DSA_87_SPKI_HEADER)) {
    throw new Error('INVALID_ML_DSA_87_SPKI_OID_OR_HEADER');
  }
  return new Uint8Array(der.subarray(ML_DSA_87_SPKI_HEADER.length));
}

export function generateMlDsa87Keypair(seed32 = crypto.randomBytes(32)) {
  const keys = ml_dsa87.keygen(new Uint8Array(seed32));
  const publicKeyPem = wrapMlDsa87PublicKeyToSpkiPem(keys.publicKey);
  const keyFingerprintSha512 = crypto.createHash('sha512').update(publicKeyPem.trim(), 'utf8').digest('hex');
  return {
    publicKey: keys.publicKey,
    secretKey: keys.secretKey,
    publicKeyPem,
    keyFingerprintSha512,
  };
}

export function buildSigningTranscript(digest, c2paManifestId) {
  return new Uint8Array(
    Buffer.from(`SYZYGY-EUDR-MLDSA87-V1|${digest.domain}|${digest.combinedHex}|${String(c2paManifestId || '')}`, 'utf8'),
  );
}

export function signPqcFoodProvenanceBundle(payload, keypair, opts = {}) {
  const domain = String(opts.domain || 'SYZYGY-TERRA-EUDR-V1');
  const c2paManifestId = String(opts.c2paManifestId || 'urn:c2pa:syzygy:terra:20261230:001');
  const digest = computeDualFamilyDigest(payload, domain);
  const transcript = buildSigningTranscript(digest, c2paManifestId);
  const sigBytes = ml_dsa87.sign(transcript, keypair.secretKey);
  return {
    payload,
    attestation: {
      domain: digest.domain,
      digestAlgorithm: digest.algorithm,
      sha512Hex: digest.sha512Hex,
      sha3_512Hex: digest.sha3_512Hex,
      signatureAlgorithm: 'FIPS-204-ML-DSA-87',
      signatureBytes: sigBytes.length,
      mlDsa87SignatureHex: Buffer.from(sigBytes).toString('hex'),
      publicKeyPem: keypair.publicKeyPem,
      keyFingerprintSha512: keypair.keyFingerprintSha512,
      c2paManifestId,
      c2paVerificationScope: 'MANIFEST_ID_BOUND_IN_SIGNED_TRANSCRIPT_NO_JUMBF_CONTAINER',
    },
  };
}

/**
 * Cryptographically verifies Dual-Family SHA-512||SHA3-512 digest + real FIPS 204 ML-DSA-87 signature.
 * Pass `options.trustedPublicKeyPem` (and optionally `options.requireTrustedKey = true`) to pin issuer trust!
 */
export function verifyPqcFoodProvenanceEnvelope(bundle, options = {}) {
  const errors = [];
  const warnings = [];
  if (!bundle || typeof bundle !== 'object' || !bundle.payload || !bundle.attestation) {
    return {
      valid: false,
      dualHashValid: false,
      mlDsa87SignatureValid: false,
      mlDsa87EnvelopeValid: false,
      trustStatus: 'UNVERIFIED',
      errors: ['PQC_ENVELOPE_MISSING_PAYLOAD_OR_ATTESTATION'],
      warnings,
    };
  }

  const att = bundle.attestation;
  const domain = String(att.domain || 'SYZYGY-TERRA-EUDR-V1');
  const recomputed = computeDualFamilyDigest(bundle.payload, domain);

  const dualHashValid =
    timingSafeHexEq(att.sha512Hex, recomputed.sha512Hex) &&
    timingSafeHexEq(att.sha3_512Hex, recomputed.sha3_512Hex);
  if (!dualHashValid) {
    errors.push('DUAL_HASH_MISMATCH');
  }

  if (att.signatureAlgorithm !== 'FIPS-204-ML-DSA-87') {
    errors.push('UNSUPPORTED_PQC_SIGNATURE_ALGORITHM');
  }

  if (!att.c2paManifestId || typeof att.c2paManifestId !== 'string' || att.c2paManifestId.trim().length < 6) {
    errors.push('MISSING_C2PA_MANIFEST_ID');
  }

  const sigHex = String(att.mlDsa87SignatureHex || '').trim();
  const sigFormatOk = /^[0-9a-f]+$/i.test(sigHex) && sigHex.length === ML_DSA_87_SIGNATURE_HEX_LEN;
  if (!sigFormatOk) {
    errors.push('INVALID_ML_DSA_87_SIGNATURE_LENGTH');
  }

  const pinnedPem = typeof options.trustedPublicKeyPem === 'string' ? options.trustedPublicKeyPem.trim() : '';
  const embeddedPem = typeof att.publicKeyPem === 'string' ? att.publicKeyPem.trim() : '';
  const effectivePem = pinnedPem || embeddedPem;

  let trustStatus = 'UNVERIFIED';
  if (pinnedPem) {
    if (embeddedPem && !timingSafeHexEq(
      crypto.createHash('sha512').update(embeddedPem, 'utf8').digest('hex'),
      crypto.createHash('sha512').update(pinnedPem, 'utf8').digest('hex'),
    )) {
      errors.push('UNTRUSTED_SIGNER_PUBLIC_KEY_MISMATCH');
    } else {
      trustStatus = 'PINNED_TRUSTED_ISSUER';
    }
  } else if (options.requireTrustedKey) {
    errors.push('TRUSTED_PUBLIC_KEY_REQUIRED');
  } else if (embeddedPem) {
    trustStatus = 'SELF_SIGNED_UNPINNED';
    warnings.push('SELF_SIGNED_UNPINNED_KEY: supply --trusted-pubkey <pem> for court/customs issuer authentication');
  } else {
    errors.push('MISSING_ML_DSA_87_PUBLIC_KEY');
  }

  if (embeddedPem && att.keyFingerprintSha512) {
    const computedFp = crypto.createHash('sha512').update(embeddedPem, 'utf8').digest('hex');
    if (!timingSafeHexEq(computedFp, att.keyFingerprintSha512)) {
      errors.push('PUBLIC_KEY_FINGERPRINT_MISMATCH');
    }
  }

  let mlDsa87SignatureValid = false;
  if (sigFormatOk && effectivePem && !errors.includes('UNTRUSTED_SIGNER_PUBLIC_KEY_MISMATCH')) {
    try {
      const rawPub = extractMlDsa87RawPublicKeyFromSpkiPem(effectivePem);
      const sigBytes = new Uint8Array(Buffer.from(sigHex, 'hex'));
      const transcript = buildSigningTranscript(recomputed, att.c2paManifestId);
      mlDsa87SignatureValid = ml_dsa87.verify(sigBytes, transcript, rawPub);
      if (!mlDsa87SignatureValid) {
        errors.push('ML_DSA_87_SIGNATURE_INVALID');
      }
    } catch (err) {
      errors.push(`ML_DSA_87_VERIFY_ERROR:${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return {
    valid: errors.length === 0,
    dualHashValid,
    mlDsa87SignatureValid,
    mlDsa87EnvelopeValid: mlDsa87SignatureValid,
    trustStatus,
    recomputedSha512Hex: recomputed.sha512Hex,
    recomputedSha3_512Hex: recomputed.sha3_512Hex,
    errors,
    warnings,
  };
}
