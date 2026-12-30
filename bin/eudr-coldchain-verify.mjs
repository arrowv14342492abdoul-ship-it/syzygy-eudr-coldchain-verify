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
  const __syzJson = __syzArgv.includes('--json') || __syzArgv.includes('--sarif') || __syzArgv.some((a) => a.startsWith('--format=json') || a.startsWith('--format=sarif'));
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
 * `@syzygy-pqc/eudr-coldchain-verify` CLI — Free Apache-2.0 (€0 Forever) Offline Verifier
 * Usage:
 *   eudr-coldchain-verify selftest
 *   eudr-coldchain-verify verify-bundle <bundle.json>
 *   eudr-coldchain-verify verify-eudr <dds.json>
 *   eudr-coldchain-verify verify-fsma204 <epcis.json>
 *   eudr-coldchain-verify calc-fefo <trace.json>
 */

import fs from 'node:fs';
import process from 'node:process';
import {
  buildCanonicalDemoBundle,
  evaluateFefoThermalExcursion,
  validateEudrPlotAndDds,
  validateFsma204EpcisChain,
  verifyEudrColdchainBundle,
} from '../src/index.mjs';

function readJsonFile(filePath) {
  if (!filePath) {
    throw new Error('Missing JSON input file path.');
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function main() {
  const [cmd = 'selftest', arg1] = process.argv.slice(2);

  if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(
      [
        '@syzygy-pqc/eudr-coldchain-verify v1.0.0 (Apache-2.0 · €0 Forever)',
        'Commands:',
        '  selftest                    Run deterministic offline EUDR + FSMA 204 + FEFO + Dual-PQC self-test',
        '  verify-bundle <file.json>   Verify complete signed food provenance bundle offline',
        '  verify-eudr <file.json>     Validate EU EUDR GeoJSON polygon & TRACES DDS payload',
        '  verify-fsma204 <file.json>  Validate US FDA FSMA 204 CTE/KDE & GS1 EPCIS 2.0 chain',
        '  calc-fefo <file.json>       Compute Arrhenius Q10 cold-chain spoilage & FEFO routing',
      ].join('\n'),
    );
    process.exit(0);
  }

  let result;
  if (cmd === 'selftest') {
    const demo = buildCanonicalDemoBundle();
    result = verifyEudrColdchainBundle(demo);
  } else if (cmd === 'verify-bundle') {
    result = verifyEudrColdchainBundle(readJsonFile(arg1));
  } else if (cmd === 'verify-eudr') {
    result = validateEudrPlotAndDds(readJsonFile(arg1));
  } else if (cmd === 'verify-fsma204') {
    result = validateFsma204EpcisChain(readJsonFile(arg1));
  } else if (cmd === 'calc-fefo') {
    result = evaluateFefoThermalExcursion(readJsonFile(arg1));
  } else {
    console.error(`Unknown command: ${cmd}`);
    process.exit(2);
  }

  console.log(JSON.stringify(result, null, 2));
  if (typeof result?.valid === 'boolean' && !result.valid) {
    process.exit(1);
  }
}

main();
