# Security Policy — `@syzygy-pqc/eudr-coldchain-verify`

## Supported Versions

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `1.1.x` | Yes | Real `@noble/post-quantum` FIPS 204 `ML-DSA-87` verification, `--trusted-pubkey` pinning, EUDR `Reg (EU) 2025/2650` Art. 9(1)(d) validation, Arrhenius/MKT FEFO, SARIF 2.1.0 & CycloneDX 1.6 CBOM |
| `< 1.1.0` | No | Upgrade to `1.1.0` (fixes v1.0.0 structural-only signature check and quarantine exit-code gap) |

## Supply-Chain & Cryptographic Posture
- **Minimal Audited Dependency Footprint (`1` runtime dependency):** Uses strictly Node.js (`>= 20.0.0`) built-ins (`node:crypto`, `node:fs`) plus **`@noble/post-quantum` (`^0.8.0`)** for real offline FIPS 204 `ML-DSA-87` (`2,592 B` SPKI public key, `4,627 B` signature) verification.
- **100% Offline & Zero Telemetry:** Performs zero outbound network calls during verification.
- **Issuer Trust Pinning:** Always pass `--trusted-pubkey <issuer.pub.pem>` and `--require-trusted-key` in customs or regulatory CI pipelines so self-signed bundles are rejected.
- **Timing-Safe Comparisons:** All digest and SPKI header checks use `crypto.timingSafeEqual`.

## Responsible Disclosure
Report security vulnerabilities or cryptographic verification edge cases privately via GitHub Security Advisories (`https://github.com/arrowv14342492abdoul-ship-it/syzygy-eudr-coldchain-verify/security/advisories/new`) or email `security@syzygy-pqc.eu` (**Syzygy Holdings B.V.**, Netherlands · Standalone EU Entity). Verified reports are acknowledged within 24 hours in alignment with EU CRA Art. 14 reporting timelines.
