/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * EU Deforestation Regulation (EUDR, Regulation (EU) 2023/1115 · applies Dec 30, 2026)
 * Deterministic GeoJSON Plot & TRACES NT Due Diligence Statement (DDS) Offline Validator.
 */

const EUDR_COMMODITIES = new Set([
  'soy',
  'cocoa',
  'coffee',
  'palm',
  'rubber',
  'cattle',
  'wood',
]);

const EARTH_RADIUS_M = 6_378_137;
const DEG_TO_RAD = Math.PI / 180;

function countDecimalPlaces(num) {
  if (!Number.isFinite(num)) return 0;
  const s = String(num);
  if (s.includes('e') || s.includes('E')) return 6;
  const parts = s.split('.');
  return parts.length === 2 ? parts[1].length : 0;
}

function orient2d(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsProperlyIntersect(a1, a2, b1, b2) {
  const o1 = orient2d(a1, a2, b1);
  const o2 = orient2d(a1, a2, b2);
  const o3 = orient2d(b1, b2, a1);
  const o4 = orient2d(b1, b2, a2);
  return (o1 > 0 && o2 < 0 || o1 < 0 && o2 > 0) && (o3 > 0 && o4 < 0 || o3 < 0 && o4 > 0);
}

/**
 * Computes spherical-excess geodesic polygon area in hectares for an exterior WGS84 ring.
 */
export function computeGeodesicRingAreaHa(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return 0;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    total +=
      (lon2 - lon1) *
      DEG_TO_RAD *
      (2 + Math.sin(lat1 * DEG_TO_RAD) + Math.sin(lat2 * DEG_TO_RAD));
  }
  const areaM2 = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  return Math.round((areaM2 / 10_000) * 100) / 100;
}

export function ringHasSelfIntersection(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return true;
  const segCount = ring.length - 1;
  for (let i = 0; i < segCount; i += 1) {
    for (let j = i + 2; j < segCount; j += 1) {
      if (i === 0 && j === segCount - 1) continue; // adjacent closing edge
      if (segmentsProperlyIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Validates an EUDR Due Diligence Statement (DDS) & GeoJSON production plot offline.
 */
export function validateEudrPlotAndDds(payload) {
  const errors = [];
  const warnings = [];

  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['EUDR_INVALID_PAYLOAD'], warnings, computedAreaHa: 0 };
  }

  const commodity = String(payload.commodity || '').toLowerCase();
  if (!EUDR_COMMODITIES.has(commodity)) {
    errors.push(`EUDR_UNSUPPORTED_COMMODITY:${commodity || 'missing'}`);
  }

  if (payload.deforestationFreePost2020 !== true) {
    errors.push('EUDR_DEFORESTATION_CUTOFF_2020_12_31_FAILED');
  }

  const cutoffIso = String(payload.baselineSatelliteDateIso || '');
  if (!cutoffIso || cutoffIso > '2020-12-31') {
    errors.push('EUDR_BASELINE_DATE_MUST_BE_ON_OR_BEFORE_2020_12_31');
  }

  const declaredAreaHa = Number(payload.declaredAreaHa ?? 0);
  const geom = payload.geometry;
  let computedAreaHa = declaredAreaHa;

  if (!geom || typeof geom !== 'object') {
    errors.push('EUDR_MISSING_GEOJSON_GEOMETRY');
  } else if (geom.type === 'Point') {
    if (declaredAreaHa >= 4.0) {
      errors.push('EUDR_POLYGON_REQUIRED_GE_4HA');
    }
    const coords = geom.coordinates;
    if (
      !Array.isArray(coords) ||
      coords.length < 2 ||
      coords[0] < -180 ||
      coords[0] > 180 ||
      coords[1] < -90 ||
      coords[1] > 90
    ) {
      errors.push('EUDR_INVALID_WGS84_POINT');
    } else if (countDecimalPlaces(coords[0]) < 6 || countDecimalPlaces(coords[1]) < 6) {
      errors.push('EUDR_WGS84_PRECISION_LT_6_DECIMALS');
    }
  } else if (geom.type === 'Polygon') {
    const ring = Array.isArray(geom.coordinates) ? geom.coordinates[0] : null;
    if (!Array.isArray(ring) || ring.length < 4) {
      errors.push('EUDR_POLYGON_MIN_4_COORDINATES');
    } else {
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        errors.push('EUDR_POLYGON_RING_NOT_CLOSED');
      }
      let precisionOk = true;
      let boundsOk = true;
      for (const pt of ring) {
        if (!Array.isArray(pt) || pt.length < 2 || pt[0] < -180 || pt[0] > 180 || pt[1] < -90 || pt[1] > 90) {
          boundsOk = false;
        } else if (countDecimalPlaces(pt[0]) < 6 || countDecimalPlaces(pt[1]) < 6) {
          precisionOk = false;
        }
      }
      if (!boundsOk) errors.push('EUDR_INVALID_WGS84_COORDINATES');
      if (!precisionOk) errors.push('EUDR_WGS84_PRECISION_LT_6_DECIMALS');
      if (ringHasSelfIntersection(ring)) {
        errors.push('EUDR_SELF_INTERSECTING_RING');
      }
      computedAreaHa = computeGeodesicRingAreaHa(ring);
      if (computedAreaHa <= 0) {
        errors.push('EUDR_DEGENERATE_ZERO_AREA_POLYGON');
      }
    }
  } else {
    errors.push(`EUDR_UNSUPPORTED_GEOMETRY_TYPE:${String(geom.type)}`);
  }

  return {
    valid: errors.length === 0,
    regulation: 'EU EUDR (Regulation (EU) 2023/1115 · Dec 30, 2026)',
    commodity,
    declaredAreaHa,
    computedAreaHa,
    errors,
    warnings,
  };
}
