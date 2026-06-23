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

export function computeSegmentWeight(userCharCount: number, salience: number): number {
  const safeSalience = Math.min(1, Math.max(0, salience));
  const safeChars = userCharCount > 0 ? userCharCount : 1;
  let weight = safeChars * (1 + safeSalience);
  if (safeSalience >= PEAK_SALIENCE_THRESHOLD) {
    weight *= PEAK_WEIGHT_MULTIPLIER;
  }
  return weight;
}
