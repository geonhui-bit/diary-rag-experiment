# research.md — Phase 6.3 (4번 집중 + 평가·누수 정리)

**작성일:** 2026-06-23 (KST)

---

## 현재 동작 (Phase 6.2까지)

| API | 처리 |
|-----|------|
| 1 `/llm-only` | 통째 LLM |
| 2 `/rag` | 통째 RAG + CRAG |
| 3 `/compare` | 1+2 병렬 |
| 4 `/segment-rag` | LLM 분할 → 구간별 RAG → 가중 합산 → `final` |

- 입력: `messages`(DIARY_BE JSON) 또는 `text` → `A:/Q:` 변환
- chat 골드 **26건** (`data/chat-gold-dataset.json`)
- 검색: pgvector cosine top 3, **자기 제외 없음**

---

## 실험에서 드러난 문제

### session `ebf0e099` (43턴, 추천 짜증)

| API | 결과 요약 |
|-----|-----------|
| 3 compare LLM | dominant **화남** — 상대적으로 깔끔 |
| 3 compare RAG | dominant **우울** — 앞(피곤) + id 26 골드에 끌림 |
| 4 segment-rag | 구간1 **화남** OK / 구간0·**final** 지저분 (평온·설렘 등) |
| 4 분할 | **2구간**만 — 피곤+주말+추천이 한 덩어리 |

### session `87b7a91a` (49턴, id 24 추가 전)

- RAG·LLM 모두 dominant **뿌듯함** — **서운함/슬픔** 반영 실패
- 골드에 **서운 패턴 없음** → 엉뚱한 예시(설렘·외로움) 검색

---

## 자기 참조(골드 누수)

- id **25**, **26** = `ebf0e099` **같은 세션**에서 뽑은 구간
- 테스트 입력에 골드와 **동일 문장** 포함 → 유사도 1위 **구조상 필연**
- **실서비스 RAG**에는 정상 (비슷한 과거 대화 참조)
- **벤치마크**만 hold-out (골드 넣은 세션 ≠ 최종 평가 세션)

**결론:** 코드로 전역 exclude **안 함**. 나중에 DIARY_BE 연동 시 `sessionId` exclude **선택**.

---

## 방향 결정 (대화 합의)

| 항목 | 결정 |
|------|------|
| LLM Only로 장문 포기 | **기각** — RAG 실험 목적과 상충 |
| 3번 장문 RAG 급한 수정 | **보류** — 4번이 장문 정답 경로 |
| 4번 segment-rag | **메인** — 분할 → 구간 RAG → 가중 → final |
| final 3점 절사 | 분할 개선 **후** 적용 (Phase 6.3) |
| 골드 자기 참조 | **그대로 둠** — 평가 세션만 분리 |

---

## 4번 파이프라인 (수정 포인트)

```
[1 분할 split] → [2 구간 RAG] → [3 가중 weight] → [4 합산] → [5 final 절사]
     ↑ 1순위              ↑ 분할 품질              ↑ 4순위
```

- **final만** 고치면 구간0 **평온 35** 같은 **큰 오분류**는 못 고침
- **분할**이 3~4구간이어야 구간 RAG·final 모두 개선

---

## 관련 파일

| 파일 | 역할 |
|------|------|
| `src/segment/segment-splitter.ts` | LLM 분할 |
| `src/segment/topic-anchors.ts` | **6.3 신규** — 규칙 기반 필수 분할 |
| `src/utils/emotion-aggregate.ts` | 가중 합산 + **pruneEmotionScores** |
| `src/classifiers/segment-rag.classifier.ts` | 4번 오케스트레이션 |
| `src/vector-store/search.ts` | top 3 검색 (변경 없음) |

---

## 발견 사항

1. 골드 id 26은 **4번 구간0**용인데 **3번 통째 RAG** dominant를 우울로 **끌어내림** (부작용)
2. 4번 **구간1 + id 25**는 잘 동작하나, **같은 세션 골드**라 평가 과대 가능
3. 장문 평가는 **hold-out 대화** 필수
