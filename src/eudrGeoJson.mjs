/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * EU Deforestation Regulation — Regulation (EU) 2023/1115 as amended by
 * Regulation (EU) 2024/3234 & Regulation (EU) 2025/2650:
 *   - 30 December 2026: Large & medium operators/traders (+ EUTR timber micro/small)
 *   - 30 June 2027: Other micro & small operators (established by 31 Dec 2024)
 *   - 30 December 2027: Additional Annex I products under Delegated Reg (EU) 2026/2102
 *   - Country risk benchmarking: Commission Implementing Regulation (EU) 2025/1093
 *
 * Deterministic GeoJSON Plot & TRACES NT Due Diligence Statement (DDS) Offline Validator.
 */

const EUDR_COMMODITY_CANONICAL = new Map([
  ['cattle', 'cattle'],
  ['cocoa', 'cocoa'],
  ['coffee', 'coffee'],
  ['oil palm', 'oil palm'],
  ['oil_palm', 'oil palm'],
  ['palm', 'oil palm'],
  ['rubber', 'rubber'],
  ['soya', 'soya'],
  ['soy', 'soya'],
  ['wood', 'wood'],
]);

const VALID_COUNTRY_RISK_TIERS = new Set(['LOW', 'STANDARD', 'HIGH']);

/** WGS84 authalic mean sphere radius in meters (matches exact WGS84 ellipsoid surface area). */
const WGS84_AUTHALIC_RADIUS_M = 6_371_007.2;
const DEG_TO_RAD = Math.PI / 180;
const EUDR_CUTOFF_END_UTC_MS = Date.UTC(2020, 11, 31, 23, 59, 59, 999);

/**
 * Counts decimal places from a coordinate value or numeric token.
 * Rejects scientific notation shortcuts (e.g. `1e-1` has 1 decimal, NOT 6).
 */
export function countDecimalPlaces(val) {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) return 0;
    if (/[eE]/.test(trimmed)) {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return 0;
      const expanded = n.toFixed(12).replace(/0+$/, '');
      const dot = expanded.indexOf('.');
      return dot === -1 ? 0 : expanded.length - dot - 1;
    }
    const dot = trimmed.indexOf('.');
    return dot === -1 ? 0 : trimmed.length - dot - 1;
  }
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  const s = String(val);
  if (/[eE]/.test(s)) {
    const expanded = val.toFixed(12).replace(/0+$/, '');
    const dot = expanded.indexOf('.');
    return dot === -1 ? 0 : expanded.length - dot - 1;
  }
  const parts = s.split('.');
  return parts.length === 2 ? parts[1].length : 0;
}

/**
 * Parses raw JSON text to inspect exact textual coordinate decimal precision inside
 * `"coordinates"` blocks — preserving trailing zeros (e.g. `51.969200` -> 6 decimals)
 * while catching scientific notation (e.g. `1e-1` -> 1 decimal).
 */
export function inspectRawGeoJsonCoordinatePrecision(rawJsonText) {
  if (typeof rawJsonText !== 'string' || !rawJsonText.includes('"coordinates"')) {
    return null;
  }
  const tokens = [];
  const coordKeyRe = /"coordinates"\s*:/g;
  let match;
  while ((match = coordKeyRe.exec(rawJsonText)) !== null) {
    let idx = match.index + match[0].length;
    while (idx < rawJsonText.length && /\s/.test(rawJsonText[idx])) idx += 1;
    if (rawJsonText[idx] !== '[') continue;
    let depth = 0;
    const start = idx;
    for (; idx < rawJsonText.length; idx += 1) {
      const ch = rawJsonText[idx];
      if (ch === '[') depth += 1;
      else if (ch === ']') {
        depth -= 1;
        if (depth === 0) {
          idx += 1;
          break;
        }
      }
    }
    const slice = rawJsonText.slice(start, idx);
    const numMatches = slice.match(/[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) || [];
    for (const tok of numMatches) {
      tokens.push(tok);
    }
  }
  if (tokens.length === 0) return null;
  const minDecimals = Math.min(...tokens.map((t) => countDecimalPlaces(t)));
  return { tokenCount: tokens.length, minDecimals, allAtLeast6: minDecimals >= 6 };
}

/**
 * Strictly validates an ISO-8601 date (`YYYY-MM-DD`) or timestamp (`YYYY-MM-DDTHH:mm:ss(.sss)?(Z|±HH:MM)`),
 * verifying calendar validity (rejects `'1'`, `'2020-02-31'`, `'1999-99-99'`).
 */
export function parseStrictIsoDate(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]);
    const d = Number(dateOnly[3]);
    const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return dt.getTime();
  }
  const fullIso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.exec(s);
  if (!fullIso) return null;
  const y = Number(fullIso[1]);
  const m = Number(fullIso[2]);
  const d = Number(fullIso[3]);
  const calCheck = new Date(Date.UTC(y, m - 1, d));
  if (calCheck.getUTCFullYear() !== y || calCheck.getUTCMonth() !== m - 1 || calCheck.getUTCDate() !== d) {
    return null;
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

function orient2d(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointOnSegment(p, a, b, eps = 1e-12) {
  return (
    Math.abs(orient2d(a, b, p)) <= eps &&
    p[0] >= Math.min(a[0], b[0]) - eps &&
    p[0] <= Math.max(a[0], b[0]) + eps &&
    p[1] >= Math.min(a[1], b[1]) - eps &&
    p[1] <= Math.max(a[1], b[1]) + eps
  );
}

function segmentsIntersectOrTouch(a1, a2, b1, b2) {
  const eps = 1e-12;
  const o1 = orient2d(a1, a2, b1);
  const o2 = orient2d(a1, a2, b2);
  const o3 = orient2d(b1, b2, a1);
  const o4 = orient2d(b1, b2, a2);
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }
  if (pointOnSegment(b1, a1, a2, eps)) return true;
  if (pointOnSegment(b2, a1, a2, eps)) return true;
  if (pointOnSegment(a1, b1, b2, eps)) return true;
  if (pointOnSegment(a2, b1, b2, eps)) return true;
  return false;
}

function isValidCoordPair(pt) {
  if (!Array.isArray(pt) || pt.length < 2) return false;
  const lon = Number(pt[0]);
  const lat = Number(pt[1]);
  return Number.isFinite(lon) && Number.isFinite(lat) && lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
}

/**
 * Computes signed spherical-excess geodesic ring area in m^2 on the WGS84 authalic sphere
 * (`R_A = 6,371,007.2 m`), safely handling antimeridian crossings (`dlon in [-180, 180]`).
 * Positive signed area corresponds to RFC 7946 counter-clockwise (CCW) exterior winding.
 */
export function computeSignedGeodesicRingAreaM2(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return 0;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    if (!isValidCoordPair(ring[i]) || !isValidCoordPair(ring[i + 1])) return 0;
    const lon1 = Number(ring[i][0]);
    const lat1 = Number(ring[i][1]);
    const lon2 = Number(ring[i + 1][0]);
    const lat2 = Number(ring[i + 1][1]);
    let dLon = lon2 - lon1;
    if (dLon > 180) dLon -= 360;
    else if (dLon < -180) dLon += 360;
    total += dLon * DEG_TO_RAD * (2 + Math.sin(lat1 * DEG_TO_RAD) + Math.sin(lat2 * DEG_TO_RAD));
  }
  return (total * WGS84_AUTHALIC_RADIUS_M * WGS84_AUTHALIC_RADIUS_M) / 2;
}

/**
 * Computes unsigned geodesic polygon ring area in hectares on the WGS84 authalic sphere.
 */
export function computeGeodesicRingAreaHa(ring) {
  const areaM2 = Math.abs(computeSignedGeodesicRingAreaM2(ring));
  return Math.round((areaM2 / 10_000) * 100) / 100;
}

/**
 * Detects proper self-intersections, collinear overlaps, and pinched T-junction vertex touches.
 */
export function ringHasSelfIntersection(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return true;
  for (const pt of ring) {
    if (!isValidCoordPair(pt)) return true;
  }
  const segCount = ring.length - 1;
  for (let i = 0; i < segCount; i += 1) {
    const a1 = [Number(ring[i][0]), Number(ring[i][1])];
    const a2 = [Number(ring[i + 1][0]), Number(ring[i + 1][1])];
    for (let j = i + 2; j < segCount; j += 1) {
      if (i === 0 && j === segCount - 1) continue; // closing vertex shares endpoint with ring[0]
      const b1 = [Number(ring[j][0]), Number(ring[j][1])];
      const b2 = [Number(ring[j + 1][0]), Number(ring[j + 1][1])];
      if (segmentsIntersectOrTouch(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

function unwrapGeometries(geom) {
  if (!geom || typeof geom !== 'object') return [];
  if (geom.type === 'Feature') {
    return geom.geometry ? unwrapGeometries(geom.geometry) : [];
  }
  if (geom.type === 'FeatureCollection') {
    const feats = Array.isArray(geom.features) ? geom.features : [];
    return feats.flatMap((f) => unwrapGeometries(f));
  }
  return [geom];
}

function validatePolygonCoordinates(rings, rawPrecisionInfo, errors, warnings) {
  if (!Array.isArray(rings) || rings.length === 0) {
    errors.push('EUDR_POLYGON_MIN_4_COORDINATES');
    return 0;
  }

  let polygonNetAreaM2 = 0;

  for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
    const ring = rings[rIdx];
    const isHole = rIdx > 0;
    if (!Array.isArray(ring) || ring.length < 4) {
      errors.push(isHole ? `EUDR_HOLE_RING_${rIdx}_MIN_4_COORDINATES` : 'EUDR_POLYGON_MIN_4_COORDINATES');
      continue;
    }

    let boundsOk = true;
    let precisionOk = true;
    for (const pt of ring) {
      if (!isValidCoordPair(pt)) {
        boundsOk = false;
      } else if (!rawPrecisionInfo) {
        if (countDecimalPlaces(pt[0]) < 6 || countDecimalPlaces(pt[1]) < 6) {
          precisionOk = false;
        }
      }
    }
    if (!boundsOk) {
      errors.push('EUDR_INVALID_WGS84_COORDINATES');
      continue;
    }
    if (!precisionOk && !rawPrecisionInfo) {
      errors.push('EUDR_WGS84_PRECISION_LT_6_DECIMALS');
    }

    const first = ring[0];
    const last = ring[ring.length - 1];
    if (Number(first[0]) !== Number(last[0]) || Number(first[1]) !== Number(last[1])) {
      errors.push(isHole ? `EUDR_HOLE_RING_${rIdx}_NOT_CLOSED` : 'EUDR_POLYGON_RING_NOT_CLOSED');
    }

    if (ringHasSelfIntersection(ring)) {
      errors.push(isHole ? `EUDR_HOLE_RING_${rIdx}_SELF_INTERSECTING` : 'EUDR_SELF_INTERSECTING_RING');
    }

    const signedM2 = computeSignedGeodesicRingAreaM2(ring);
    if (!isHole && signedM2 < 0) {
      warnings.push('RFC7946_EXTERIOR_RING_CLOCKWISE_SHOULD_BE_CCW');
    } else if (isHole && signedM2 > 0) {
      warnings.push(`RFC7946_HOLE_RING_${rIdx}_CCW_SHOULD_BE_CLOCKWISE`);
    }

    const absM2 = Math.abs(signedM2);
    if (!isHole) {
      polygonNetAreaM2 += absM2;
    } else {
      polygonNetAreaM2 -= absM2;
    }
  }

  if (polygonNetAreaM2 <= 0) {
    errors.push('EUDR_DEGENERATE_ZERO_AREA_POLYGON');
    return 0;
  }
  return polygonNetAreaM2 / 10_000;
}

/**
 * Validates an EUDR Due Diligence Statement (DDS) & GeoJSON production plot offline.
 * Supports Point, Polygon (with interior holes), MultiPolygon, Feature, and FeatureCollection.
 */
export function validateEudrPlotAndDds(payload, options = {}) {
  const errors = [];
  const warnings = [];

  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['EUDR_INVALID_PAYLOAD'], warnings, computedAreaHa: 0 };
  }

  const rawCommodity = String(payload.commodity || '').trim().toLowerCase();
  const commodity = EUDR_COMMODITY_CANONICAL.get(rawCommodity) || '';
  if (!commodity) {
    errors.push(`EUDR_UNSUPPORTED_COMMODITY:${rawCommodity || 'missing'}`);
  }

  if (payload.deforestationFreePost2020 !== true) {
    errors.push('EUDR_DEFORESTATION_CUTOFF_2020_12_31_FAILED');
  }

  const cutoffMs = parseStrictIsoDate(payload.baselineSatelliteDateIso);
  if (cutoffMs === null || cutoffMs > EUDR_CUTOFF_END_UTC_MS) {
    errors.push('EUDR_BASELINE_DATE_MUST_BE_ON_OR_BEFORE_2020_12_31');
  }

  if (payload.countryRiskTier !== undefined) {
    const tier = String(payload.countryRiskTier).trim().toUpperCase();
    if (!VALID_COUNTRY_RISK_TIERS.has(tier)) {
      errors.push(`EUDR_INVALID_COUNTRY_RISK_TIER:${tier}`);
    }
  }

  const declaredAreaHa = Number(payload.declaredAreaHa ?? 0);
  if (!Number.isFinite(declaredAreaHa) || declaredAreaHa < 0) {
    errors.push('EUDR_INVALID_DECLARED_AREA_HA');
  }

  const rawPrecisionInfo =
    typeof options.rawJsonText === 'string'
      ? inspectRawGeoJsonCoordinatePrecision(options.rawJsonText)
      : null;
  if (rawPrecisionInfo && !rawPrecisionInfo.allAtLeast6) {
    errors.push('EUDR_WGS84_PRECISION_LT_6_DECIMALS');
  }

  const geomRoot = payload.geometry;
  const geometries = unwrapGeometries(geomRoot);
  let computedAreaHa = 0;

  if (geometries.length === 0) {
    errors.push('EUDR_MISSING_GEOJSON_GEOMETRY');
  } else {
    let anyPointOnly = false;
    let totalPolygonAreaHa = 0;
    for (const geom of geometries) {
      if (!geom || typeof geom !== 'object') {
        errors.push('EUDR_MISSING_GEOJSON_GEOMETRY');
        continue;
      }
      if (geom.type === 'Point') {
        anyPointOnly = true;
        // Reg (EU) 2023/1115 Art. 9(1)(d): strictly > 4.0 ha requires Polygon EXCEPT cattle establishments
        if (declaredAreaHa > 4.0 && commodity !== 'cattle') {
          errors.push('EUDR_POLYGON_REQUIRED_GT_4HA');
        }
        const coords = geom.coordinates;
        if (!isValidCoordPair(coords)) {
          errors.push('EUDR_INVALID_WGS84_POINT');
        } else if (!rawPrecisionInfo && (countDecimalPlaces(coords[0]) < 6 || countDecimalPlaces(coords[1]) < 6)) {
          errors.push('EUDR_WGS84_PRECISION_LT_6_DECIMALS');
        }
      } else if (geom.type === 'Polygon') {
        totalPolygonAreaHa += validatePolygonCoordinates(geom.coordinates, rawPrecisionInfo, errors, warnings);
      } else if (geom.type === 'MultiPolygon') {
        const polys = Array.isArray(geom.coordinates) ? geom.coordinates : [];
        if (polys.length === 0) {
          errors.push('EUDR_POLYGON_MIN_4_COORDINATES');
        } else {
          for (const polyRings of polys) {
            totalPolygonAreaHa += validatePolygonCoordinates(polyRings, rawPrecisionInfo, errors, warnings);
          }
        }
      } else {
        errors.push(`EUDR_UNSUPPORTED_GEOMETRY_TYPE:${String(geom.type)}`);
      }
    }
    computedAreaHa =
      totalPolygonAreaHa > 0
        ? Math.round(totalPolygonAreaHa * 100) / 100
        : anyPointOnly && Number.isFinite(declaredAreaHa)
          ? declaredAreaHa
          : 0;
  }

  const dedupedErrors = Array.from(new Set(errors));
  return {
    valid: dedupedErrors.length === 0,
    regulation: 'EU EUDR Reg (EU) 2023/1115 as amended by Reg (EU) 2025/2650 (Dec 30, 2026 large/medium; Jun 30, 2027 micro/small)',
    commodity: commodity || rawCommodity,
    declaredAreaHa,
    computedAreaHa,
    cattlePointExemptionApplied: commodity === 'cattle' && declaredAreaHa > 4.0 && geometries.some((g) => g?.type === 'Point'),
    rawJsonPrecisionChecked: Boolean(rawPrecisionInfo),
    errors: dedupedErrors,
    warnings,
  };
}
