# feedback.md — Phase 6.3

**작성일:** 2026-06-23 (KST)  
**상태:** ✅ 완료

---

## 논의 요약 (기록용)

| 주제 | 결정 |
|------|------|
| LLM Only 장문 포기 | ❌ 기각 |
| RAG vs LLM-only | **RAG(4번)가 맞음** |
| 3번 vs 4번 | **장문 = 4번만** 집중 |
| 골드 자기 참조 | **그대로** — 평가만 hold-out |
| final만 고치면? | ❌ 분할·구간 RAG **먼저** |
| id 26만 추가? | id **25(화남)+26(우울)** 둘 다 추가됨 |

---

## 변경 요약

| 파일 | 내용 |
|------|------|
| `src/segment/segment-types.ts` | **신규** — ConversationSegment 타입 |
| `src/segment/topic-anchors.ts` | **신규** — 규칙 기반 필수 분할 |
| `src/segment/segment-splitter.ts` | 프롬프트 강화 + `mergeWithMandatorySplits` |
| `src/utils/emotion-aggregate.ts` | `pruneEmotionScores` (3점 미만 절사) |
| `src/utils/salience-boost.ts` | import 경로 (`segment-types`) |
| `src/classifiers/segment-rag.classifier.ts` | final에 prune 적용 |
| `ai-assist/2026.6.23/research-6.3.md` | 리서치·누수·방향 |
| `ai-assist/2026.6.23/plan-6.3.md` | 구현 플랜 |
| `ai-assist/2026.6.23/improvements.md` | Phase 6.3 섹션 |
| `scripts/test-phase63-segment.ts` | **신규** smoke test |

---

## Before / After

### 분할

**Before:** LLM 2구간 (피곤+주말+추천 한 덩어리)  
**After:** 규칙 앵커 — 피곤 | 주말·추천 | 거절루프 | 짜증 **최대 4구간**

### final

**Before:** `aggregateEmotionScores` 그대로  
**After:** `pruneEmotionScores(threshold=3)` 후 dominant

```typescript
// segment-rag.classifier.ts
const mergedEmotions = aggregateEmotionScores(weightedScores);
const finalEmotions = pruneEmotionScores(mergedEmotions);
```

---

## 커밋 메시지

```
feat: phase 6.3 topic-anchor split, final score prune, docs
```

---

## 테스트

- `npx ts-node scripts/test-phase63-segment.ts` (서버 :3100 필요)
- hold-out: **골드에 없는** 실제 대화로 Swagger 재검증 권장

---

## 다음 (Phase 6.4 후보)

1. hold-out 세션으로 4번 정량 평가
2. 분할 규칙 확장 (서운함·이별 등)
3. DIARY_BE `sessionId` exclude (선택)
4. 3번 장문 — 필요 시 최근 N턴만 임베딩 (낮은 우선순위)
