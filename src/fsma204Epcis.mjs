/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * US FDA FSMA 204 Food Traceability Rule (Jul 20, 2028) & GS1 EPCIS 2.0 Chain Validator.
 */

const VALID_CTE_TYPES = new Set([
  'HARVESTING',
  'COOLING',
  'INITIAL_PACKING',
  'FIRST_LAND_BASED_RECEIVING',
  'SHIPPING',
  'RECEIVING',
  'TRANSFORMATION',
]);

const EPC_OR_GS1_PATTERN = /^(urn:epc:id:|https:\/\/id\.gs1\.org\/|01\d{14})/;

export function validateFsma204EpcisChain(doc) {
  const errors = [];
  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['FSMA204_INVALID_DOCUMENT'], eventCount: 0 };
  }

  if (!doc.traceabilityLotCode || typeof doc.traceabilityLotCode !== 'string' || doc.traceabilityLotCode.trim().length < 4) {
    errors.push('FSMA204_MISSING_TRACEABILITY_LOT_CODE');
  }

  if (!doc.epcisId || !EPC_OR_GS1_PATTERN.test(String(doc.epcisId))) {
    errors.push('GS1_EPCIS2_INVALID_IDENTIFIER');
  }

  const events = Array.isArray(doc.events) ? doc.events : [];
  if (events.length === 0) {
    errors.push('FSMA204_NO_CTE_EVENTS');
  }

  let prevEpochMs = -Infinity;
  const seenCtes = new Set();

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev || !VALID_CTE_TYPES.has(ev.cteType)) {
      errors.push(`FSMA204_INVALID_CTE_AT_${i}`);
      continue;
    }
    seenCtes.add(ev.cteType);

    const ts = Date.parse(String(ev.eventDateTimeIso || ''));
    if (!Number.isFinite(ts)) {
      errors.push(`FSMA204_INVALID_TIMESTAMP_AT_${i}`);
    } else if (ts < prevEpochMs) {
      errors.push(`FSMA204_NON_MONOTONIC_TIMESTAMP_AT_${i}`);
    } else {
      prevEpochMs = ts;
    }

    if (!ev.locationGlnOrFfr || String(ev.locationGlnOrFfr).trim().length < 6) {
      errors.push(`FSMA204_MISSING_LOCATION_KDE_AT_${i}`);
    }
    if (!Number.isFinite(Number(ev.quantity)) || Number(ev.quantity) <= 0 || !ev.uom) {
      errors.push(`FSMA204_MISSING_QUANTITY_KDE_AT_${i}`);
    }
  }

  return {
    valid: errors.length === 0,
    standard: 'US FDA FSMA 204 (21 CFR Part 1 Subpart S) & GS1 EPCIS 2.0',
    traceabilityLotCode: doc.traceabilityLotCode || null,
    eventCount: events.length,
    cteTypesCovered: Array.from(seenCtes),
    fda24HrExportReady: errors.length === 0,
    errors,
  };
}
