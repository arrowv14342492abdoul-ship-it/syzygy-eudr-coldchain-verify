#!/usr/bin/env node
/* SYZYGY_W87_LICENSE_PLG_HOOK */
import {
  resolveSyzygyLicense as __syzResolveLic,
  verifySyzygyLicenseOffline as __syzVerifyLic,
  formatCiAttestationBadge as __syzFmtBadge,
  emitProUpgradeCta as __syzEmitCta,
} from './_syzygyLicenseClient.mjs';
try {
  const __syzArgv = process.argv.slice(2);
  const __syzJson = __syzArgv.includes('--json') || __syzArgv.includes('--sarif') || __syzArgv.includes('--cbom') || __syzArgv.some((a) => a.startsWith('--format=json') || a.startsWith('--format=sarif') || a.startsWith('--format=cbom'));
  const __syzQuiet = __syzArgv.includes('--quiet') || process.env.SYZYGY_QUIET === '1';
  const __syzLic = __syzResolveLic(__syzArgv, process.env);
  if (__syzLic.present && __syzLic.certificate) {
    const __syzV = __syzVerifyLic(__syzLic.certificate, { crlObj: __syzLic.crl, env: process.env });
    const __syzBadge = __syzFmtBadge(__syzV);
    if (__syzBadge && !__syzJson && !__syzQuiet) process.stderr.write(`${__syzBadge}\n`);
  }
  process.on('exit', (code) => {
    try {
      __syzEmitCta({ pkgSlug: 'eudr-coldchain-verify', starterSkuId: 'syz-cbam-sme-starter-mo', cliffSlug: 'eudr-dec30', quiet: __syzQuiet, jsonMode: __syzJson, exitCode: typeof code === 'number' ? code : 0 });
    } catch {}
  });
} catch {}
/* END_SYZYGY_W87_LICENSE_PLG_HOOK */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * `@syzygy-pqc/eudr-coldchain-verify` v1.1.0 CLI — Offline EUDR, FSMA 204, Arrhenius/MKT & ML-DSA-87 Verifier
 */

import fs from 'node:fs';
import process from 'node:process';
import {
  PACKAGE_VERSION,
  buildCanonicalDemoBundle,
  evaluateFefoThermalExcursion,
  exportFsma204SortableCsv,
  toCycloneDx16Cbom,
  toSarif210,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyEudrColdchainBundle,
} from '../src/index.mjs';

const VALUE_FLAGS = new Set(['--license', '--crl', '--trusted-pubkey', '--format']);
const BOOL_FLAGS = new Set([
  '--help',
  '-h',
  '--version',
  '-v',
  '--json',
  '--sarif',
  '--cbom',
  '--csv',
  '--quiet',
  '--strict-kdes',
  '--require-trusted-key',
]);

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--') && token.includes('=')) {
      const eq = token.indexOf('=');
      flags[token.slice(0, eq)] = token.slice(eq + 1);
      continue;
    }
    if (VALUE_FLAGS.has(token)) {
      flags[token] = argv[i + 1] ?? '';
      i += 1;
      continue;
    }
    if (BOOL_FLAGS.has(token)) {
      flags[token] = true;
      continue;
    }
    positionals.push(token);
  }
  return { positionals, flags };
}

function readJsonFileWithRaw(filePath) {
  if (!filePath) {
    throw new Error('MISSING_JSON_INPUT_PATH');
  }
  const rawJsonText = fs.readFileSync(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch (err) {
    throw new Error(`MALFORMED_JSON:${err instanceof Error ? err.message : String(err)}`);
  }
  return { parsed, rawJsonText };
}

function resolveOutputFormat(flags) {
  if (flags['--sarif']) return 'sarif';
  if (flags['--cbom']) return 'cbom';
  if (flags['--csv']) return 'csv';
  const fmt = String(flags['--format'] || 'json').trim().toLowerCase();
  return ['json', 'sarif', 'cbom', 'csv'].includes(fmt) ? fmt : 'json';
}

function printHelp() {
  console.log(
    [
      `@syzygy-pqc/eudr-coldchain-verify v${PACKAGE_VERSION} (Apache-2.0 · €0 Forever · 1 runtime dep: @noble/post-quantum)`,
      'Commands:',
      '  selftest                    Run deterministic offline EUDR + FSMA 204 + Arrhenius/MKT + real ML-DSA-87 self-test',
      '  verify-bundle <file.json>   Verify complete signed food provenance bundle offline',
      '  verify-eudr <file.json>     Validate EU EUDR Reg (EU) 2023/1115 & 2025/2650 GeoJSON/DDS payload',
      '  verify-fsma204 <file.json>  Validate US FDA FSMA 204 CTE/KDE & GS1 EPCIS 2.0 chain (+ --csv 24h export)',
      '  calc-fefo <file.json>       Compute Arrhenius / Q10 / MKT cold-chain spoilage & FEFO routing',
      '',
      'Options (accepted before or after subcommand):',
      '  --trusted-pubkey <pub.pem>  Pin expected FIPS 204 ML-DSA-87 issuer public key SPKI PEM',
      '  --require-trusted-key       Fail closed if --trusted-pubkey is not supplied',
      '  --strict-kdes               Fail on missing recommended FSMA 204 KDEs (productDescription, tlcSource, refDoc)',
      '  --format <json|sarif|cbom|csv>  Output format (aliases: --json, --sarif, --cbom, --csv)',
      '  --license <path|b64>        Optional offline .syzygy-lic.json license file',
      '  --crl <path>                Optional offline signed revocation list',
      '  --quiet                     Suppress non-essential stderr output',
      '  --version, -v               Print package version',
    ].join('\n'),
  );
}

function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  if (flags['--version'] || flags['-v']) {
    console.log(PACKAGE_VERSION);
    process.exit(0);
  }
  const cmd = positionals[0] || 'selftest';
  const arg1 = positionals[1];

  if (flags['--help'] || flags['-h'] || cmd === 'help') {
    printHelp();
    process.exit(0);
  }

  try {
    const format = resolveOutputFormat(flags);
    let trustedPublicKeyPem = '';
    if (flags['--trusted-pubkey']) {
      trustedPublicKeyPem = fs.readFileSync(String(flags['--trusted-pubkey']), 'utf8');
    }
    const verifyOpts = {
      ...(trustedPublicKeyPem ? { trustedPublicKeyPem } : {}),
      requireTrustedKey: Boolean(flags['--require-trusted-key']),
      strictKdes: Boolean(flags['--strict-kdes']),
    };

    let result;
    let csvSourceDoc = null;
    if (cmd === 'selftest') {
      const demo = buildCanonicalDemoBundle();
      csvSourceDoc = demo.payload.fsma204Chain;
      result = verifyEudrColdchainBundle(demo, {
        ...verifyOpts,
        trustedPublicKeyPem: trustedPublicKeyPem || demo.attestation.publicKeyPem,
      });
    } else if (cmd === 'verify-bundle') {
      const { parsed, rawJsonText } = readJsonFileWithRaw(arg1);
      csvSourceDoc = parsed?.payload?.fsma204Chain ?? null;
      result = verifyEudrColdchainBundle(parsed, { ...verifyOpts, rawJsonText });
    } else if (cmd === 'verify-eudr') {
      const { parsed, rawJsonText } = readJsonFileWithRaw(arg1);
      result = validateEudrPlotAndDds(parsed, { rawJsonText });
    } else if (cmd === 'verify-fsma204') {
      const { parsed } = readJsonFileWithRaw(arg1);
      csvSourceDoc = parsed;
      result = validateFsma204EpcisChain(parsed, verifyOpts);
    } else if (cmd === 'calc-fefo') {
      const { parsed } = readJsonFileWithRaw(arg1);
      result = evaluateFefoThermalExcursion(parsed);
    } else {
      console.error(JSON.stringify({ ok: false, error: `UNKNOWN_COMMAND:${cmd}` }));
      process.exit(2);
    }

    if (format === 'sarif') {
      console.log(JSON.stringify(toSarif210(result, arg1 || 'selftest-bundle.json'), null, 2));
    } else if (format === 'cbom') {
      console.log(JSON.stringify(toCycloneDx16Cbom(result), null, 2));
    } else if (format === 'csv') {
      process.stdout.write(exportFsma204SortableCsv(csvSourceDoc || {}));
    } else {
      console.log(JSON.stringify(result, null, 2));
    }

    if (typeof result?.valid === 'boolean' && !result.valid) {
      process.exit(2);
    }
    process.exit(0);
  } catch (err) {
    console.error(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    process.exit(2);
  }
}

main();
