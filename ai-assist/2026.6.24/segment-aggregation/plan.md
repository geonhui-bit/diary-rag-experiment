# plan.md — Phase 6.6 Segment aggregation (B+C)

**작성일:** 2026-06-24 (KST)

---

## 변경 대상

### 1. `src/utils/emotion-aggregate.ts`

**추가 상수**

```typescript
MAX_SEGMENT_WEIGHT_SHARE = 0.4
RESOLUTION_MIN_SCORE = 30
RESOLUTION_DROP_RATIO = 0.3
RESOLUTION_DISCOUNT = 0.6
```

**추가 함수**

| 함수 | 역할 |
|------|------|
| `capSegmentWeights(weights)` | 한 구간 40% 초과 시 초과분 비례 재분배 |
| `applyResolutionDiscount(segmentEmotions)` | 이후 구간에서 감정 급락 시 앞 구간 해당 감정 ×0.6 |

### 2. `src/classifiers/segment-rag.classifier.ts`

**Before**

```typescript
const mergedEmotions = aggregateEmotionScores(weightedScores);
```

**After**

```typescript
const discountedEmotions = applyResolutionDiscount(
  weightedScores.map((s) => s.emotions),
);
weightedScores.forEach((s, i) => { s.emotions = discountedEmotions[i]; });

const cappedWeights = capSegmentWeights(weightedScores.map((s) => s.weight));
weightedScores.forEach((s, i) => { s.weight = cappedWeights[i]; });
// weightShare 재계산

const mergedEmotions = aggregateEmotionScores(weightedScores);
```

---

## B. 비중 상한

```
total = sum(weights)
for each i: if weights[i]/total > 0.4 → cap at 0.4×total
excess → 나머지 구간에 (원래 weight 비율로) 재분배
```

## C. 수습 감지 (점수 기반)

```
for 구간 i, 감정 X:
  peak = emotions[i][X]
  if peak < 30: skip
  if any j>i where emotions[j][X] <= peak × 0.3:
    emotions[i][X] *= 0.6
```

---

## 검증

| 세션 | 기대 dominant | 화남 |
|------|--------------|------|
| `3ef77503` | 화남 유지 | ~37–40 |
| `898f8f1c` | 피곤 | ~28–35 (42에서 하락) |
| `npm run test:phase63` | smoke 통과 | — |

---

## 트레이드오프

- 상한 40%는 튜닝 파라미터 — 극단 피크만 막고 arc는 C가 보완
- resolution은 **모든 감정**에 적용 (화남만 아님) — 기쁨 피크 후 수습도 동일 규칙
