/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * OASIS SARIF 2.1.0 & OWASP CycloneDX 1.6 CBOM Exporters for `@syzygy-pqc/eudr-coldchain-verify`.
 */

export function toSarif210(report, targetUri = 'eudr-coldchain-bundle.json') {
  const errors = Array.isArray(report?.errors) ? report.errors : [];
  const warnings = [
    ...(Array.isArray(report?.pqc?.warnings) ? report.pqc.warnings : []),
    ...(Array.isArray(report?.eudr?.warnings) ? report.eudr.warnings : []),
    ...(Array.isArray(report?.fsma204?.warnings) ? report.fsma204.warnings : []),
  ];

  const results = [
    ...errors.map((code) => ({
      ruleId: String(code).split(':')[0],
      level: 'error',
      message: { text: `EUDR/Cold-Chain compliance check failed: ${code}` },
      locations: [{ physicalLocation: { artifactLocation: { uri: targetUri } } }],
    })),
    ...warnings.map((code) => ({
      ruleId: String(code).split(':')[0],
      level: 'warning',
      message: { text: `Advisory notice: ${code}` },
      locations: [{ physicalLocation: { artifactLocation: { uri: targetUri } } }],
    })),
  ];

  const ruleIds = Array.from(new Set(results.map((r) => r.ruleId)));

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: '@syzygy-pqc/eudr-coldchain-verify',
            version: report?.version || '1.1.0',
            informationUri: 'https://syzygy-pqc.eu/?dealroom=commercial&pkg=eudr-coldchain-verify',
            rules: ruleIds.map((id) => ({
              id,
              shortDescription: { text: id },
            })),
          },
        },
        results,
      },
    ],
  };
}

export function toCycloneDx16Cbom(report) {
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: {
        components: [
          {
            type: 'application',
            name: '@syzygy-pqc/eudr-coldchain-verify',
            version: report?.version || '1.1.0',
            licenses: [{ license: { id: 'Apache-2.0' } }],
          },
        ],
      },
      properties: [
        { name: 'syzygy:verificationValid', value: String(Boolean(report?.valid)) },
        { name: 'syzygy:eudrCommodity', value: String(report?.eudr?.commodity || 'unknown') },
        { name: 'syzygy:pqcTrustStatus', value: String(report?.pqc?.trustStatus || 'UNVERIFIED') },
        { name: 'syzygy:fefoRoutingAction', value: String(report?.fefo?.fefoRoutingAction || 'UNKNOWN') },
      ],
    },
    components: [
      {
        type: 'cryptographic-asset',
        name: 'FIPS-204-ML-DSA-87',
        cryptoProperties: {
          assetType: 'algorithm',
          oid: '2.16.840.1.101.3.4.3.19',
          algorithmProperties: {
            primitive: 'signature',
            parameterSetIdentifier: '87',
            nistQuantumSecurityLevel: 5,
          },
        },
      },
      {
        type: 'cryptographic-asset',
        name: 'SHA-512',
        cryptoProperties: {
          assetType: 'algorithm',
          oid: '2.16.840.1.101.3.4.2.3',
          algorithmProperties: { primitive: 'hash', nistQuantumSecurityLevel: 5 },
        },
      },
      {
        type: 'cryptographic-asset',
        name: 'SHA3-512',
        cryptoProperties: {
          assetType: 'algorithm',
          oid: '2.16.840.1.101.3.4.2.10',
          algorithmProperties: { primitive: 'hash', nistQuantumSecurityLevel: 5 },
        },
      },
    ],
  };
}
