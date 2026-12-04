/**
 * Exit-cost model.
 *
 *   costFraction = coefficient * (sizeUsd / liquidityUsd) ^ exponent
 *
 * A power law is the simplest curve that captures what an AMM actually does: cost grows
 * sublinearly with size and explodes as the position approaches pool depth. The parameters are
 * not chosen by hand — `calibrate` fits them to real Jupiter quotes, and the engine refuses to
 * produce a verdict until that fit exists.
 */

export interface ModelParams {
  coefficient: number;
  exponent: number;
}

export interface CalibrationPoint {
  sizeUsd: number;
  liquidityUsd: number;
  /** Loss as a fraction of notional, e.g. 0.031 for 3.1%. */
  costFraction: number;
}

const MIN_POINTS = 2;

/** Least squares on ln(cost) = ln(coefficient) + exponent * ln(size / liquidity). */
export function calibrate(points: CalibrationPoint[]): ModelParams | null {
  const usable = points.filter(
    (point) =>
      Number.isFinite(point.sizeUsd) &&
      point.sizeUsd > 0 &&
      Number.isFinite(point.liquidityUsd) &&
      point.liquidityUsd > 0 &&
      Number.isFinite(point.costFraction) &&
      point.costFraction > 0,
  );
  if (usable.length < MIN_POINTS) return null;

  const xs = usable.map((point) => Math.log(point.sizeUsd / point.liquidityUsd));
  const ys = usable.map((point) => Math.log(point.costFraction));
  const n = usable.length;
  const meanX = xs.reduce((sum, x) => sum + x, 0) / n;
  const meanY = ys.reduce((sum, y) => sum + y, 0) / n;

  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i]! - meanX;
    numerator += dx * (ys[i]! - meanY);
    denominator += dx * dx;
  }
  if (denominator === 0) return null;

  const exponent = numerator / denominator;
  const coefficient = Math.exp(meanY - exponent * meanX);
  if (!Number.isFinite(exponent) || !Number.isFinite(coefficient) || coefficient <= 0) return null;
  if (exponent <= 0) return null;

  return { coefficient, exponent };
}

export function exitCostFraction(
  params: ModelParams,
  sizeUsd: number,
  liquidityUsd: number,
): number | null {
  if (!Number.isFinite(sizeUsd) || sizeUsd <= 0) return null;
  if (!Number.isFinite(liquidityUsd) || liquidityUsd <= 0) return null;
  if (!Number.isFinite(params.coefficient) || params.coefficient <= 0) return null;
  if (!Number.isFinite(params.exponent) || params.exponent <= 0) return null;

  const fraction = params.coefficient * Math.pow(sizeUsd / liquidityUsd, params.exponent);
  return Number.isFinite(fraction) ? fraction : null;
}

/** Invert the model: the largest position that still exits within `limitPct`. */
export function maxSafeSizeUsd(
  params: ModelParams,
  liquidityUsd: number,
  limitPct: number,
): number | null {
  if (!Number.isFinite(liquidityUsd) || liquidityUsd <= 0) return null;
  if (!Number.isFinite(limitPct) || limitPct <= 0) return null;
  if (!Number.isFinite(params.coefficient) || params.coefficient <= 0) return null;
  if (!Number.isFinite(params.exponent) || params.exponent <= 0) return null;

  const size = liquidityUsd * Math.pow(limitPct / 100 / params.coefficient, 1 / params.exponent);
  return Number.isFinite(size) && size > 0 ? size : null;
}
