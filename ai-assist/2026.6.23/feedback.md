# feedback.md — Phase 6.2

**작성일:** 2026-06-23 (KST)  
**상태:** ✅ 완료

---

## 변경 요약

| 파일 | 내용 |
|------|------|
| `src/utils/salience-boost.ts` | **신규** — 거절 패턴 salience ≥ 0.55 |
| `src/segment/segment-splitter.ts` | 분할 규칙 + salience floor |
| `src/classifiers/segment-rag.classifier.ts` | salience floor 적용 |
| `data/chat-gold-dataset.json` | id 26 피곤 (**26건**) |
| `improvements.md` | Phase 6.2 기록, 절사 ⏸ |

---

## 보류 (2번)

- final 3점 미만 절사 — 6.2 재테스트 후 필요 시

---

## 커밋 메시지

```
feat: phase 6.2 salience floor, split rules, tired gold id 26
```

---

## 테스트 결과 (Phase 6.2)

### 피곤 8턴 (id 26 구간)
- final dominant: **우울 46** (이전 구간0: 평온·뿌듯함 과다 → **개선**)
- RAG 1위: **우울** (id 26 검색)

### 추천루프+짜증 합본 (20턴)
| 구간 | salience | dominant | RAG 1위 |
|------|----------|----------|---------|
| 0 피곤 | 0.4 | 우울 | 우울 |
| 1 추천루프 | **0.55** (하한 적용) | 평온 | 설렘 |
| 2 짜증 | **0.65** | **화남** | **화남** (id 25) |

- final: **평온 33**, 화남 22 — 구간0 가중 62%로 아직 희석 (절사 2번 보류 유지)
- salience 하한·분할·id 26 **목표 달성**

### 다음
- Swagger에서 **ebf0e099 전체 43턴** 재실행 권장
- final仍 지저분하면 **2번 절사** 검토
