# research.md — Segment aggregation 개선 (Phase 6.6)

**작성일:** 2026-06-24 (KST)

---

## 현재 동작

`classifyWithSegmentRAG` 흐름:

1. `splitConversationByTopic` — 구간 분할
2. 구간별 `classifyWithRAG` — 감정 점수
3. `computeSegmentWeight(userCharCount, salience)` — weight 산출
   - `userCharCount × (1 + salience)`
   - salience ≥ 0.7 → ×1.5 peak 보너스
4. `aggregateEmotionScores(weightedScores)` — 가중 평균 → 합 100
5. `pruneEmotionScores` — 3점 미만 절사

**관련 파일**

| 파일 | 역할 |
|------|------|
| `src/classifiers/segment-rag.classifier.ts` | 오케스트레이션 |
| `src/utils/emotion-aggregate.ts` | weight·합산·절사 |
| `src/utils/salience-boost.ts` | salience 하한 |

---

## 문제 (hold-out 관찰)

### 케이스 A — `898f8f1c` (회사 피곤, 화남 피크→수습)

- arc: 피곤 → **짧은 화남 피크** → 담담·피곤 회복
- Segment final: **화남 42** (dominant) ❌
- 기대: **피곤** dominant
- 원인: 구간0 salience 높음 + peak 보너스 → weightShare ~43%

### 케이스 B — `3ef77503` (차, 화남 누적)

- arc: 기쁨 → 피곤 → **화남 누적** (마지막 구간 peak)
- Segment final: **화남 37** ✅
- B+C 적용 후에도 유지되어야 함

---

## 제외한 방안

| 방안 | 제외 이유 |
|------|----------|
| A. 최근성 가중 | LLM attention decay와 중복 — RAG 차별점 아님 |
| 키워드 수습 감지 | 구현 복잡·모호 — 점수 기반으로 대체 |

---

## 발견 사항

- `aggregateEmotionScores`는 구간 간 관계를 전혀 보지 않음
- Segment RAG 고유 강점 = **구간별 점수를 숫자로 보유** → 구간 간 비교 규칙 적용 가능
- weight cap과 resolution discount 모두 aggregation 직전에 적용 가능 (분류기 변경 불필요)
