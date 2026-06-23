# plan.md — Phase 6.3

**작성일:** 2026-06-23 (KST)  
**상태:** ✅ 구현 완료

---

## 목표

- **4번 `/segment-rag`만** 장문 대응 메인으로 확정
- 분할 품질 개선 (2구간 → 3~4구간)
- final **3점 미만 절사** 적용
- 논의·결정·향후 계획 **문서화**

---

## 변경 대상

### 1. `src/segment/topic-anchors.ts` (신규)

**Before:** LLM 분할 결과만 사용 → 2구간으로 뭉개짐  
**After:** user 발화 패턴으로 **필수 분할 지점** 탐지

| 패턴 | 분할 |
|------|------|
| 피곤/하체/일하는 | (구간 시작) |
| 주말·추천·할 거 | **새 구간** |
| 다른거·마음에 안 | **새 구간** |
| 재미없·쓰레기 | **새 구간** |

- LLM 구간 수 < 규칙 구간 → **규칙 우선**
- 1~2턴 구간 → 이전 구간에 병합

### 2. `src/segment/segment-splitter.ts`

**Before:** LLM 프롬프트만  
**After:**

- 프롬프트: 장문 **최소 3구간**, 피곤↔추천↔짜증 **각각 분할** 명시
- `mergeWithMandatorySplits()` 호출

### 3. `src/utils/emotion-aggregate.ts`

**Before:** 가중 평균만 → final에 기쁨 2, 설렘 5 등 잡음  
**After:** `pruneEmotionScores()` — **3 미만 → 0**, 합 100 재조정

### 4. `src/classifiers/segment-rag.classifier.ts`

**Before:** `aggregateEmotionScores` → `final`  
**After:** `aggregate` → **`pruneEmotionScores`** → `final`

### 5. 문서

- `research-6.3.md`, `plan-6.3.md`, `feedback-6.3.md`
- `improvements.md` Phase 6.3 섹션
- `ai-assist/README.md` 갱신

---

## 하지 않은 것 (향후)

| 항목 | 이유 |
|------|------|
| 3번 장문 RAG (최근 N턴 가중) | 4번 우선 — hold-out으로 3번은 짧은 텍스트용 |
| sessionId exclude | DIARY_BE 연동 단계 |
| 골드 추가 (화남 장문 등) | hold-out 평가 후 필요 시 |
| 3번 compare 제거 | 짧은 텍스트·실험 비교용 유지 |

---

## 테스트

```bash
npm run server          # :3100
npx ts-node scripts/test-phase62-segment.ts
# Swagger: ebf0e099 43턴 messages → POST /classify/segment-rag
```

**기대:**

- segmentCount **≥ 3**
- 짜증 구간 dominant **화남**
- final **3점 미만** 감정 0 또는 감소

---

## 트레이드오프

| 선택 | 장점 | 단점 |
|------|------|------|
| 규칙 + LLM 하이브리드 | ebf0e099 패턴 **재현성** | 다른 장문 패턴은 규칙 미매칭 가능 |
| final 절사 | UI·리포트 깔끔 | dominant 자체 오분류는 **못 고침** |
| 자기 참조 유지 | 실서비스와 동일 | 골드 세션으로 **벤치마크 착시** — hold-out 필수 |
