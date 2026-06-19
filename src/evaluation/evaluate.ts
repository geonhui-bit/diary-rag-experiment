import { EMOTION_LIST, EmotionScores } from '../config/database';

export interface GoldEntry {
  text: string;
  emotions: EmotionScores;
  dominant: string;
  category: string;
  situation: string;
}

export interface ClassificationResult {
  text: string;
  emotions: EmotionScores;
  dominant: string;
  latencyMs: number;
}

export interface EvaluationMetrics {
  structureAccuracy: number;
  sumAccuracy: number;
  dominantMatch: number;
  top3Match: number;
  similarPairAccuracy: number;
  avgLatencyMs: number;
  consistencyStdDev: number;
  totalSamples: number;
  details: {
    dominantMatches: number;
    top3Matches: number;
    structureValid: number;
    sumValid: number;
    similarPairCorrect: number;
    similarPairTotal: number;
  };
}

const SIMILAR_PAIRS: [string, string][] = [
  ['기쁨', '설렘'],
  ['기쁨', '뿌듯함'],
  ['슬픔', '우울'],
  ['슬픔', '외로움'],
  ['화남', '억울함'],
];

function getTop3(emotions: Record<string, number>): string[] {
  return Object.entries(emotions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
}

function getDominant(emotions: Record<string, number>): string {
  return Object.entries(emotions).sort((a, b) => b[1] - a[1])[0][0];
}

export function evaluateSingle(
  gold: GoldEntry,
  predicted: ClassificationResult,
): {
  structureValid: boolean;
  sumValid: boolean;
  dominantMatch: boolean;
  top3Match: boolean;
  isSimilarPairCase: boolean;
  similarPairCorrect: boolean | null;
} {
  const structureValid = EMOTION_LIST.every(
    (e) => typeof predicted.emotions[e] === 'number' && predicted.emotions[e] >= 0 && predicted.emotions[e] <= 100,
  );

  const sum = Object.values(predicted.emotions).reduce((s, v) => s + v, 0);
  const sumValid = sum === 100;

  const predictedDominant = getDominant(predicted.emotions);
  const goldDominant = gold.dominant;
  const dominantMatch = predictedDominant === goldDominant;

  const goldTop3 = getTop3(gold.emotions);
  const predictedTop3 = getTop3(predicted.emotions);
  const top3Match = goldTop3.filter((e) => predictedTop3.includes(e)).length >= 2;

  let isSimilarPairCase = false;
  let similarPairCorrect: boolean | null = null;

  if (gold.category === 'boundary') {
    const goldSorted = Object.entries(gold.emotions)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);

    if (goldSorted.length >= 2) {
      const goldPair = [goldSorted[0][0], goldSorted[1][0]].sort();

      for (const [a, b] of SIMILAR_PAIRS) {
        const pair = [a, b].sort();
        if (pair[0] === goldPair[0] && pair[1] === goldPair[1]) {
          isSimilarPairCase = true;
          similarPairCorrect = predictedDominant === goldDominant;
          break;
        }
      }
    }
  }

  return { structureValid, sumValid, dominantMatch, top3Match, isSimilarPairCase, similarPairCorrect };
}

export function evaluateAll(
  golds: GoldEntry[],
  predicteds: ClassificationResult[],
): EvaluationMetrics {
  let structureValid = 0;
  let sumValid = 0;
  let dominantMatches = 0;
  let top3Matches = 0;
  let similarPairCorrect = 0;
  let similarPairTotal = 0;
  let totalLatency = 0;

  for (let i = 0; i < golds.length; i++) {
    const result = evaluateSingle(golds[i], predicteds[i]);
    if (result.structureValid) structureValid++;
    if (result.sumValid) sumValid++;
    if (result.dominantMatch) dominantMatches++;
    if (result.top3Match) top3Matches++;
    if (result.isSimilarPairCase) {
      similarPairTotal++;
      if (result.similarPairCorrect) similarPairCorrect++;
    }
    totalLatency += predicteds[i].latencyMs;
  }

  const n = golds.length;

  return {
    structureAccuracy: (structureValid / n) * 100,
    sumAccuracy: (sumValid / n) * 100,
    dominantMatch: (dominantMatches / n) * 100,
    top3Match: (top3Matches / n) * 100,
    similarPairAccuracy: similarPairTotal > 0 ? (similarPairCorrect / similarPairTotal) * 100 : -1,
    avgLatencyMs: totalLatency / n,
    consistencyStdDev: 0,
    totalSamples: n,
    details: {
      dominantMatches,
      top3Matches,
      structureValid,
      sumValid,
      similarPairCorrect,
      similarPairTotal,
    },
  };
}

export function evaluateConsistency(
  multipleRuns: ClassificationResult[][],
): number {
  if (multipleRuns.length < 2) return 0;

  const stdDevs: number[] = [];

  for (let i = 0; i < multipleRuns[0].length; i++) {
    for (const emotion of EMOTION_LIST) {
      const scores = multipleRuns.map((run) => run[i].emotions[emotion]);
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      const variance = scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length;
      stdDevs.push(Math.sqrt(variance));
    }
  }

  return stdDevs.reduce((a, b) => a + b, 0) / stdDevs.length;
}
