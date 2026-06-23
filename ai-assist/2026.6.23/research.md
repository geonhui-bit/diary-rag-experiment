# research.md — Phase 6: Segment RAG + 서운함 골드

**작성일:** 2026-06-23 (KST)

---

## 현재 동작

| API | 처리 방식 |
|-----|-----------|
| `/classify/llm-only` | 입력 전체 → LLM 1회 |
| `/classify/rag` | 입력 전체 → RAG 예시 3개 → LLM 1회 (+ CRAG) |
| `/classify/compare` | 위 두 방식 병렬 비교 |

- `messages` → `createdAt` 정렬 → `A:/Q:` 변환
- 장문 chat(49턴) 통째 입력 시 **주제 혼합** → dominant가 후반 긍정(뿌듯함)으로 쏠림
- "서운해" 구간은 점수에 거의 반영 안 됨 (LLM Only: 슬픔 0, 억울함 9 오분류)

## 6/23 실험 결과 (session 87b7a91a, 49턴)

| | LLM Only | RAG |
|--|----------|-----|
| dominant | 뿌듯함 | 뿌듯함 |
| 슬픔 | 0 | 5 |
| 억울함 | 9 | 0 |

- RAG가 억울함 오분류는 제거했으나 **서운함 dominant 반영 불가**
- RAG 예시: 외로움(이별), 설렘(퇴근), 화남(반복질문) — **서운함 전용 골드 없음**

## 구조 (관련 파일)

| 파일 | 역할 |
|------|------|
| `src/utils/conversation-format.ts` | messages → A/Q, sourceType |
| `src/classifiers/rag.classifier.ts` | `classifyWithRAG(db, text)` |
| `src/vector-store/search.ts` | cosine 유사도 top 3 |
| `data/chat-gold-dataset.json` | chat 골드 **23건** (서운함 유형 없음) |

## 발견 사항

1. **장문 = 1임베딩 1분류** 한계 — Phase 6에서 구간 분할 필요
2. **합산 규칙** — user 글자 수 × (1 + salience) 가중 평균이 가장 자연스러움
3. **분할 주체** — LLM이 감정·화제 전환점 파악에 적합
4. **서운해** — id 24 골드 추가 시 구간별 RAG 검색 품질 개선 기대
