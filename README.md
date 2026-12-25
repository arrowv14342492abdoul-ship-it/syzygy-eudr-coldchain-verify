# `@syzygy-pqc/eudr-coldchain-verify` (Apache-2.0 · `€0 Forever`)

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
