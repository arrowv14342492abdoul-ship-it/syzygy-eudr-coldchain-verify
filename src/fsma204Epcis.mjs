/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * US FDA FSMA 204 Food Traceability Rule (21 CFR Part 1 Subpart S · compliance Jul 20, 2028)
 * & GS1 EPCIS 2.0 Chain Validator + 24-Hour Electronic Sortable CSV Exporter.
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

function csvEscape(v) {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Generates an FDA 21 CFR § 1.1455(c)(3) 24-hour electronic sortable spreadsheet (RFC 4180 CSV).
 */
export function exportFsma204SortableCsv(doc) {
  const header = [
    'TraceabilityLotCode',
    'EpcisId',
    'CteType',
    'EventDateTimeIso',
    'LocationGlnOrFfr',
    'Quantity',
    'Uom',
    'ProductDescription',
    'TlcSource',
    'ReferenceDocType',
    'ReferenceDocNumber',
  ];
  const rows = [header.join(',')];
  const events = Array.isArray(doc?.events) ? doc.events : [];
  for (const ev of events) {
    rows.push(
      [
        doc?.traceabilityLotCode || '',
        doc?.epcisId || '',
        ev?.cteType || '',
        ev?.eventDateTimeIso || '',
        ev?.locationGlnOrFfr || '',
        ev?.quantity ?? '',
        ev?.uom || '',
        ev?.productDescription || doc?.productDescription || '',
        ev?.tlcSource || doc?.tlcSource || '',
        ev?.referenceDocType || '',
        ev?.referenceDocNumber || '',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return `${rows.join('\n')}\n`;
}

export function validateFsma204EpcisChain(doc, options = {}) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['FSMA204_INVALID_DOCUMENT'], warnings, eventCount: 0, fda24HrExportReady: false };
  }

  if (!doc.traceabilityLotCode || typeof doc.traceabilityLotCode !== 'string' || doc.traceabilityLotCode.trim().length < 4) {
    errors.push('FSMA204_MISSING_TRACEABILITY_LOT_CODE');
  }

  if (!doc.epcisId || !EPC_OR_GS1_PATTERN.test(String(doc.epcisId))) {
    errors.push('GS1_EPCIS2_INVALID_IDENTIFIER');
  }

  if (!doc.productDescription || typeof doc.productDescription !== 'string' || doc.productDescription.trim().length < 3) {
    if (options.strictKdes) errors.push('FSMA204_MISSING_PRODUCT_DESCRIPTION_KDE');
    else warnings.push('FSMA204_RECOMMENDED_PRODUCT_DESCRIPTION_KDE_MISSING');
  }
  if (!doc.tlcSource || typeof doc.tlcSource !== 'string' || doc.tlcSource.trim().length < 4) {
    if (options.strictKdes) errors.push('FSMA204_MISSING_TLC_SOURCE_KDE');
    else warnings.push('FSMA204_RECOMMENDED_TLC_SOURCE_KDE_MISSING');
  }

  const events = Array.isArray(doc.events) ? doc.events : [];
  if (events.length === 0) {
    errors.push('FSMA204_NO_CTE_EVENTS');
  }

  let prevEpochMs = -Infinity;
  const seenCtes = new Set();

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev || typeof ev !== 'object' || !VALID_CTE_TYPES.has(ev.cteType)) {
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
    if ((ev.cteType === 'SHIPPING' || ev.cteType === 'RECEIVING') && (!ev.referenceDocType || !ev.referenceDocNumber)) {
      if (options.strictKdes) errors.push(`FSMA204_MISSING_REF_DOC_KDE_AT_${i}`);
      else warnings.push(`FSMA204_RECOMMENDED_REF_DOC_KDE_AT_${i}`);
    }
  }

  const valid = errors.length === 0;
  return {
    valid,
    standard: 'US FDA FSMA 204 (21 CFR Part 1 Subpart S · Jul 20, 2028) & GS1 EPCIS 2.0',
    traceabilityLotCode: doc.traceabilityLotCode || null,
    eventCount: events.length,
    cteTypesCovered: Array.from(seenCtes),
    fda24HrExportReady: valid,
    sortableCsvPreviewLines: valid ? exportFsma204SortableCsv(doc).trim().split('\n').length : 0,
    errors,
    warnings,
  };
}
