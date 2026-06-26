import { EMOTION_LIST, EmotionKey, EmotionScores } from '../config/database';

export interface WeightedSegmentScore {
  emotions: EmotionScores;
  weight: number;
}

/** user(A) 발화 글자 수 */
export function countUserChars(userText: string): number {
  return userText.trim().length;
}

/** user 글자수 × (1 + salience) 가중 평균 → 합 100 */
export function aggregateEmotionScores(segments: WeightedSegmentScore[]): EmotionScores {
  if (segments.length === 0) {
    const empty = {} as EmotionScores;
    for (const e of EMOTION_LIST) empty[e] = 0;
    empty['평온'] = 100;
    return empty;
  }

  const merged = {} as Record<EmotionKey, number>;
  for (const e of EMOTION_LIST) merged[e] = 0;

  let totalWeight = 0;
  for (const seg of segments) {
    const w = seg.weight > 0 ? seg.weight : 1;
    totalWeight += w;
    for (const e of EMOTION_LIST) {
      merged[e] += seg.emotions[e] * w;
    }
  }

  if (totalWeight <= 0) totalWeight = 1;

  const result = {} as EmotionScores;
  for (const e of EMOTION_LIST) {
    result[e] = Math.round(merged[e] / totalWeight);
  }

  const sum = Object.values(result).reduce((s, v) => s + v, 0);
  if (sum !== 100) {
    const dominant = Object.entries(result).sort((a, b) => b[1] - a[1])[0][0] as EmotionKey;
    result[dominant] = Math.max(0, result[dominant] + (100 - sum));
  }

  return result;
}

export function getDominant(emotions: EmotionScores): EmotionKey {
  return Object.entries(emotions).sort((a, b) => b[1] - a[1])[0][0] as EmotionKey;
}

/** final 합산 후 미세 잡음 제거 — threshold 미만은 0, 합 100 재조정 */
export const FINAL_SCORE_PRUNE_THRESHOLD = 3;

export function pruneEmotionScores(
  emotions: EmotionScores,
  threshold: number = FINAL_SCORE_PRUNE_THRESHOLD,
): EmotionScores {
  const pruned = {} as EmotionScores;
  for (const e of EMOTION_LIST) {
    pruned[e] = emotions[e] >= threshold ? emotions[e] : 0;
  }

  const nonZero = EMOTION_LIST.filter((e) => pruned[e] > 0);
  if (nonZero.length === 0) {
    const dominant = getDominant(emotions);
    for (const e of EMOTION_LIST) pruned[e] = 0;
    pruned[dominant] = 100;
    return pruned;
  }

  const sum = nonZero.reduce((s, e) => s + pruned[e], 0);
  if (sum === 0) {
    pruned[nonZero[0]] = 100;
    return pruned;
  }

  for (const e of EMOTION_LIST) {
    pruned[e] = nonZero.includes(e) ? Math.round((pruned[e] / sum) * 100) : 0;
  }

  const roundedSum = Object.values(pruned).reduce((s, v) => s + v, 0);
  if (roundedSum !== 100) {
    const dominant = getDominant(pruned);
    pruned[dominant] = Math.max(0, pruned[dominant] + (100 - roundedSum));
  }

  return pruned;
}

/** salience ≥ 이 값이면 peak 구간 — final 합산 시 추가 가중 */
export const PEAK_SALIENCE_THRESHOLD = 0.7;
export const PEAK_WEIGHT_MULTIPLIER = 1.5;

/** 한 구간이 전체 weight에서 차지할 수 있는 최대 비율 */
export const MAX_SEGMENT_WEIGHT_SHARE = 0.4;

/** 수습 감지: 이 점수 이상인 감정만 대상 */
export const RESOLUTION_MIN_SCORE = 30;

/** 이후 구간 점수가 peak × 이 비율 이하면 "수습됨" */
export const RESOLUTION_DROP_RATIO = 0.3;

/** 수습된 구간의 해당 감정 점수에 곱하는 계수 */
export const RESOLUTION_DISCOUNT = 0.6;

/**
 * 한 구간 weight 비중이 MAX_SEGMENT_WEIGHT_SHARE를 넘으면 상한 적용 후 초과분을 나머지에 재분배.
 * 합계는 유지된다.
 */
export function capSegmentWeights(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return [...weights];

  const capped = [...weights];
  const maxWeight = total * MAX_SEGMENT_WEIGHT_SHARE;
  const EPS = 1e-9;

  let changed = true;
  while (changed) {
    changed = false;
    let excess = 0;
    const eligible: number[] = [];

    for (let i = 0; i < capped.length; i++) {
      if (capped[i] > maxWeight + EPS) {
        excess += capped[i] - maxWeight;
        capped[i] = maxWeight;
        changed = true;
      } else if (capped[i] < maxWeight - EPS) {
        eligible.push(i);
      }
    }

    if (excess <= EPS) break;
    if (eligible.length === 0) break;

    const eligibleSum = eligible.reduce((s, i) => s + capped[i], 0);
    if (eligibleSum <= EPS) {
      const share = excess / eligible.length;
      for (const i of eligible) capped[i] += share;
    } else {
      for (const i of eligible) {
        capped[i] += (capped[i] / eligibleSum) * excess;
      }
    }
  }

  return capped;
}

/**
 * 구간 i의 감정 X가 높은데 이후 구간에서 X가 크게 낮아지면 앞 구간 X에 discount 적용.
 * 구간 간 점수 비교만 사용 (키워드 없음).
 */
export function applyResolutionDiscount(segments: EmotionScores[]): EmotionScores[] {
  if (segments.length <= 1) {
    return segments.map((s) => ({ ...s }));
  }

  const result = segments.map((s) => ({ ...s }));

  for (let i = 0; i < segments.length - 1; i++) {
    for (const e of EMOTION_LIST) {
      const peak = segments[i][e];
      if (peak < RESOLUTION_MIN_SCORE) continue;

      const threshold = peak * RESOLUTION_DROP_RATIO;
      let resolved = false;
      for (let j = i + 1; j < segments.length; j++) {
        if (segments[j][e] <= threshold) {
          resolved = true;
          break;
        }
      }
      if (resolved) {
        result[i][e] = Math.round(result[i][e] * RESOLUTION_DISCOUNT);
      }
    }
  }

  return result;
}

export function computeSegmentWeight(userCharCount: number, salience: number): number {
  const safeSalience = Math.min(1, Math.max(0, salience));
  const safeChars = userCharCount > 0 ? userCharCount : 1;
  let weight = safeChars * (1 + safeSalience);
  if (safeSalience >= PEAK_SALIENCE_THRESHOLD) {
    weight *= PEAK_WEIGHT_MULTIPLIER;
  }
  return weight;
}
