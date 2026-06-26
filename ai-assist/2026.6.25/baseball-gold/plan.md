# Plan — 야구 골드 2건 추가

## Step 1. 골드 데이터 추가

### 변경 대상
`DIARY_RAG_EXPERIMENT/data/chat-gold-dataset.json`

| id | situation | dominant | 턴수 | 출처 |
|----|-----------|----------|------|------|
| 38 | 야구직관→연패·실점·팬분노 | 화남 | 16 | 세그 1 |
| 39 | 직관징크스→AI반복검색·속상 | 화남 | 14 | 세그 3 |

### 감정 점수 (Segment 분류 결과 기반)

**id 38:** 화남 45, 슬픔 25, 우울 15, 피곤 10, 놀람 5

**id 39:** 화남 40, 슬픔 25, 놀람 18, 설렘 12, 기쁨 5

## Step 2. seed

```bash
cd DIARY_RAG_EXPERIMENT
npm run seed:chat
```

→ 39건 임베딩·DB 반영 확인

## Step 3. 검증

- 77턴 JSON → `/classify/rag`, `/classify/segment-rag`
- RAG `ragExamples`에 id 38·39 관련 예시 노출 여부 확인
- dominant 화남 유지 여부 확인

## 트레이드오프

* 2건만 추가 — 넥센 회상(세그 4)은 보류
* 같은 세션 출처지만 패턴이 기존 골드와 완전히 다름
