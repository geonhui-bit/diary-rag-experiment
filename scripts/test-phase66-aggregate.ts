/**
 * Phase 6.6 unit smoke — capSegmentWeights + applyResolutionDiscount
 * Usage: npx ts-node scripts/test-phase66-aggregate.ts
 */
import {
  capSegmentWeights,
  applyResolutionDiscount,
  aggregateEmotionScores,
  pruneEmotionScores,
  getDominant,
  MAX_SEGMENT_WEIGHT_SHARE,
} from '../src/utils/emotion-aggregate';
import { EMOTION_LIST, EmotionScores } from '../src/config/database';

function emptyScores(): EmotionScores {
  const s = {} as EmotionScores;
  for (const e of EMOTION_LIST) s[e] = 0;
  return s;
}

function scores(partial: Partial<EmotionScores>): EmotionScores {
  return { ...emptyScores(), ...partial };
}

let passed = 0;
let failed = 0;

function assert(label: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${label}`);
  } else {
    failed++;
    console.log(`  ❌ ${label}`);
  }
}

console.log('\n=== capSegmentWeights ===');
{
  const w = capSegmentWeights([500, 300, 200]);
  const total = w.reduce((a, b) => a + b, 0);
  const maxShare = Math.max(...w) / total;
  assert('합계 유지', Math.abs(total - 1000) < 0.01);
  assert(`최대 비중 ≤ ${MAX_SEGMENT_WEIGHT_SHARE}`, maxShare <= MAX_SEGMENT_WEIGHT_SHARE + 0.001);
  assert('첫 구간 상한 적용', w[0] <= 400 + 0.01);
}

console.log('\n=== applyResolutionDiscount ===');
{
  const segs = [
    scores({ 화남: 65, 피곤: 20 }),
    scores({ 화남: 15, 피곤: 40 }),
    scores({ 화남: 10, 피곤: 50 }),
    scores({ 화남: 0, 피곤: 55 }),
  ];
  const out = applyResolutionDiscount(segs);
  assert('구간0 화남 discount (65→39)', out[0].화남 === 39);
  assert('구간0 피곤 유지 (20<30)', out[0].피곤 === 20);
}

{
  const segs = [
    scores({ 기쁨: 35, 화남: 5 }),
    scores({ 피곤: 45, 화남: 20 }),
    scores({ 화남: 80, 피곤: 10 }),
  ];
  const out = applyResolutionDiscount(segs);
  assert('차 대화: 구간2 화남 peak — discount 없음', out[2].화남 === 80);
  assert('차 대화: 구간1 화남 20 — 이후 80이므로 수습 아님', out[1].화남 === 20);
}

console.log('\n=== B+C 통합 시뮬 ===');
{
  const segmentEmotions = [
    scores({ 화남: 65, 피곤: 15, 우울: 10 }),
    scores({ 화남: 15, 피곤: 35, 우울: 20 }),
    scores({ 화남: 10, 피곤: 45, 우울: 15 }),
    scores({ 화남: 0, 피곤: 50, 우울: 10 }),
  ];
  const rawWeights = [430, 280, 200, 150];
  const discounted = applyResolutionDiscount(segmentEmotions);
  const capped = capSegmentWeights(rawWeights);
  const weighted = discounted.map((emotions, i) => ({ emotions, weight: capped[i] }));
  const merged = pruneEmotionScores(aggregateEmotionScores(weighted));
  const dom = getDominant(merged);
  assert(`회사 피곤 시뮬 dominant=피곤 (got ${dom})`, dom === '피곤');
  assert(`회사 피곤 시뮬 화남 < 35 (got ${merged.화남})`, merged.화남 < 35);
}

console.log(`\n--- ${passed} passed, ${failed} failed ---\n`);
process.exit(failed > 0 ? 1 : 0);
