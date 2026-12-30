# `@syzygy-pqc/eudr-coldchain-verify` (Apache-2.0 · `€0 Forever`)

<!-- SYZYGY_W87_BADGES_START -->
[![npm version](https://img.shields.io/npm/v/%40syzygy-pqc%2Feudr-coldchain-verify?color=06b6d4&label=npm)](https://www.npmjs.com/package/@syzygy-pqc/eudr-coldchain-verify)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-10b981.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20-3b82f6.svg)](https://nodejs.org)
[![Commercial Pro & x402](https://img.shields.io/badge/SYZYGY%20Pro%20%26%20x402-syzygy--pqc.eu-8b5cf6.svg)](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo)
<!-- SYZYGY_W87_BADGES_END -->

Offline Node.js (`>=20.0.0`) CLI & ESM library (`1` audited runtime cryptographic dependency: `@noble/post-quantum`) by **`Syzygy Holdings B.V.` (Netherlands · Standalone EU Entity · Division #17 `SYZ-TERRA-OS`)** for deterministic verification of farm-to-fork food provenance bundles:

- **EU EUDR — Regulation (EU) 2023/1115 as amended by Reg (EU) 2024/3234 & Reg (EU) 2025/2650:**
  - **Statutory Timelines:** Applies **30 December 2026** for large & medium operators/traders (and micro/small operators already under the EU Timber Regulation), **30 June 2027** for other micro & small operators (established by 31 Dec 2024), and **30 December 2027** for Delegated Reg (EU) 2026/2102 Annex I additions; supports `Reg (EU) 2025/1093` country risk tiers (`LOW` / `STANDARD` / `HIGH`).
  - **Art. 9(1)(d) Geolocation & Geometry:** Supports `Point`, `Polygon` (with interior holes subtracted), `MultiPolygon`, `Feature`, and `FeatureCollection`; enforces Polygon strictly for **`> 4.0 ha`** plots with the statutory **`cattle` single-point exemption**; preserves exact raw-JSON `>= 6`-decimal coordinate precision (including trailing zeros like `51.969200` while rejecting `1e-1` shortcuts); computes WGS84 authalic area (`R = 6,371,007.2 m`) with antimeridian handling, RFC 7946 winding checks, strict ISO-8601 `<= 2020-12-31` cutoff validation, and proper + collinear/T-junction self-intersection detection.
- **US FDA `FSMA 204` (`21 CFR Part 1 Subpart S` · Jul 20, 2028) & GS1 EPCIS 2.0:** Validates CTEs, KDEs (`--strict-kdes`), chronological monotonicity, and exports real **24-hour electronic sortable RFC 4180 CSV (`--csv`)**.
- **True Arrhenius + Mean Kinetic Temperature (MKT) + $Q_{10}$ Cold-Chain FEFO Engine:** Evaluates both $Q_{10}$ and Arrhenius ($k(T)/k(T_{\text{ref}}) = \exp(\frac{E_a}{R}(\frac{1}{T_{\text{ref}}} - \frac{1}{T}))$) kinetics plus time-weighted MKT; spoiled / `QUARANTINE_INSPECT` lots fail bundle verification (`valid: false`, CLI exit `2`).
- **Real FIPS 204 `ML-DSA-87` + Dual-Family `SHA-512 || SHA3-512` Verification:** Cryptographically verifies `4,627 B` `ML-DSA-87` signatures via `@noble/post-quantum` (`2,592 B` RFC 9881 SPKI OID `2.16.840.1.101.3.4.3.19`), supports **`--trusted-pubkey <pub.pem>`** and **`--require-trusted-key`** issuer pinning, and binds `c2paManifestId` inside the signed transcript (note: full JUMBF/COSE container parsing is not performed in this CLI).
- **CI/CD Standards Output:** Emits **OASIS SARIF 2.1.0 (`--sarif`)**, **OWASP CycloneDX 1.6 CBOM (`--cbom`)**, and **FDA FSMA 204 CSV (`--csv`)**.

## Quickstart

```bash
yarn add @syzygy-pqc/eudr-coldchain-verify
yarn eudr-coldchain-verify selftest
yarn eudr-coldchain-verify verify-bundle ./bundle.json --trusted-pubkey ./issuer.pub.pem --sarif
yarn eudr-coldchain-verify verify-fsma204 ./epcis.json --csv
```

## License & `€0 Forever` Open-Core Guarantee

Licensed under **Apache License 2.0** (`1` runtime dependency: `@noble/post-quantum@^0.8.0`). Permanently `€0 Forever` under SYZYGY's `CANONICAL_FREE_FOREVER_LOCK`.

<!-- SYZYGY_W87_PLG_START -->
---

## Commercial Pro, Enterprise Fleet & Autonomous `x402` API

| Tier | Deployment & Capabilities | Pricing | Action |
| :--- | :--- | :--- | :--- |
| **Apache-2.0 Open-Core** | Local CLI, GitHub Actions, SARIF 2.1.0, CycloneDX 1.6 CBOM, FSMA CSV | **€0 Forever** | `yarn add @syzygy-pqc/eudr-coldchain-verify` |
| **Pro Starter (Self-Serve Card / SEPA)** | 14-day business-email trial or instant `.syzygy-lic.json` ML-DSA-87 license (`--license`) | **From €249/mo** | [Start Pro / 14d Trial](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo) |
| **Enterprise Suite (`SYZ-AQUA-COLDCHAIN EUDR`)** | Multi-cluster SLA, DORA Art. 28 exit escrow, PEPPOL BIS 3.0 PO / SEPA Instant (-1% rebate) | **Fixed-Firm Commercial** | [Commercial Deal-Room](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo) |
| **Autonomous `x402` v2 API** | Pay-per-call Base Mainnet EURC/USDC or prepaid credits (`POST /api/x402/invoke/eudr-dds-verify`) | **Micro-metered** | [`eudr-dds-verify`](https://syzygy-pqc.eu/api/x402/invoke/eudr-dds-verify) |

- **Offline License Verification:** Pass `--license ./org.syzygy-lic.json` (or `SYZYGY_LICENSE`) for offline FIPS 204 ML-DSA-87 attestation badges in CI logs.
- **Sovereign Portal & Security Contact:** [https://syzygy-pqc.eu](https://syzygy-pqc.eu/?dealroom=commercial) · `security@syzygy-pqc.eu` · Maintained by **Syzygy Holdings B.V.** (Netherlands · Standalone EU Entity).
<!-- SYZYGY_W87_PLG_END -->
