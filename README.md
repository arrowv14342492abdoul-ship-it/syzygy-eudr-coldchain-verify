# `@syzygy-pqc/eudr-coldchain-verify` (Apache-2.0 · `€0 Forever`)

<!-- SYZYGY_W87_BADGES_START -->
[![npm version](https://img.shields.io/npm/v/%40syzygy-pqc%2Feudr-coldchain-verify?color=06b6d4&label=npm)](https://www.npmjs.com/package/@syzygy-pqc/eudr-coldchain-verify)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-10b981.svg)](./LICENSE)
[![Node.js >=22](https://img.shields.io/badge/node-%3E%3D22-3b82f6.svg)](https://nodejs.org)
[![Commercial Pro & x402](https://img.shields.io/badge/SYZYGY%20Pro%20%26%20x402-syzygy--pqc.eu-8b5cf6.svg)](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo)
<!-- SYZYGY_W87_BADGES_END -->

Zero-dependency Node.js (`>=20.0.0`) CLI & ESM library by **`Syzygy Holdings B.V.` (Wageningen / Foodvalley, Netherlands · Division #17 `SYZ-TERRA-OS`)** for deterministic offline verification of safe, zero-toxic farm-to-fork food provenance bundles:

- **EU EUDR (Regulation (EU) 2023/1115 · applies Dec 30, 2026):** RFC 7946 GeoJSON WGS84 `>=6`-decimal coordinate validation, spherical-excess geodesic area calculation, self-intersection detection, mandatory Polygon enforcement for plots `>=4.0 ha` (centroids permitted `<4.0 ha`), `2020-12-31` deforestation cutoff validation, and 7-commodity TRACES NT DDS schema verification.
- **US FDA `FSMA 204` (Jul 20, 2028) & GS1 EPCIS 2.0:** Food Traceability List Critical Tracking Events (`HARVESTING`, `COOLING`, `INITIAL_PACKING`, `SHIPPING`, `RECEIVING`, `TRANSFORMATION`), Key Data Elements, chronological monotonicity, and GS1 identifier checks.
- **Arrhenius / $Q_{10}$ Cold-Chain FEFO Spoilage Telemetry:** Calculates kinetic equivalent thermal aging, extra spoilage hours lost, remaining shelf life, and dynamic `STANDARD_DC` / `PRIORITY_NEAREST_DC` / `QUARANTINE_INSPECT` FEFO routing aligned with EU `FOODGUARD`.
- **Dual-Family `SHA-512 || SHA3-512` & FIPS 204 `ML-DSA-87` / C2PA 2.1 Envelope Verification:** Tamper-evident offline verification using Node built-in `node:crypto` (`0` third-party dependencies).

## Quickstart

```bash
yarn add @syzygy-pqc/eudr-coldchain-verify
node bin/eudr-coldchain-verify.mjs selftest
node --test test/eudrColdchainVerify.test.mjs
```

## License & `€0 Forever` Open-Core Guarantee

Licensed under **Apache License 2.0**. Permanently `€0 Forever` under SYZYGY's `CANONICAL_FREE_FOREVER_LOCK` so EU importers, cooperatives, and food retailers face zero vendor lock-in.

<!-- SYZYGY_W87_PLG_START -->
---

## Commercial Pro, Enterprise Fleet & Autonomous `x402` API

This CLI is **€0 Forever (Apache-2.0)** for local and CI/CD verification. Need continuous multi-cluster automation, offline FIPS 204 ML-DSA-87 compliance certificates (`.syzygy-lic.json`), or pay-per-call AI agent verification?

| Tier | Deployment & Capabilities | Pricing | Action |
| :--- | :--- | :--- | :--- |
| **Apache-2.0 Open-Core** | Local CLI, GitHub Actions, SARIF / CycloneDX CBOM | **€0 Forever** | `yarn add @syzygy-pqc/eudr-coldchain-verify` |
| **Pro Starter (Self-Serve Card / SEPA)** | 14-day business-email trial or instant `.syzygy-lic.json` ML-DSA-87 license (`--license`) | **From €249/mo** | [Start Pro / 14d Trial](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo) |
| **Enterprise Suite (`SYZ-AQUA-COLDCHAIN EUDR`)** | Multi-cluster SLA, DORA Art. 28 exit escrow, PEPPOL BIS 3.0 PO / SEPA Instant (-1% rebate) | **Fixed-Firm Commercial** | [Commercial Deal-Room](https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify&cliff=eudr-dec30&sku=syz-cbam-sme-starter-mo) |
| **Autonomous `x402` v2 API** | Pay-per-call Base Mainnet EURC/USDC or prepaid credits (`POST /api/x402/invoke/eudr-dds-verify`) | **Micro-metered** | [`eudr-dds-verify`](https://syzygy-pqc.eu/api/x402/invoke/eudr-dds-verify) |

- **Offline License Verification:** Pass `--license ./org.syzygy-lic.json` (or `SYZYGY_LICENSE`) for offline FIPS 204 ML-DSA-87 attestation badges in CI logs.
- **Sovereign Portal & Security Contact:** [https://syzygy-pqc.eu](https://syzygy-pqc.eu/?dealroom=commercial) · `security@syzygy-pqc.eu` · Maintained by **Syzygy Holdings B.V.** (Netherlands · Standalone EU Entity).
<!-- SYZYGY_W87_PLG_END -->
