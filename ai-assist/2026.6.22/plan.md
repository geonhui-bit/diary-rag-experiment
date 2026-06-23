# plan.md — Phase 5: 긴 대화 지원 + chat 골드 DB

**작성일:** 2026-06-22 (KST)  
**상태:** ✅ 구현 완료

---

## 목표

1. DIARY_BE `messages` JSON을 Swagger에 **통째로 붙여넣기** → A:/Q: 자동 변환 후 분류
2. **짧은 일기(diary)** / **긴 대화(chat)** 예시를 DB에서 분리 검색
3. 수동 라벨링한 대화를 `chat-gold-dataset.json` → pgvector에 적재

---

## 구현 내용

### Phase 5-A — messages 입력 (방식 1)

| 파일 | 내용 |
|------|------|
| `src/utils/conversation-format.ts` | `formatMessagesToAQ`, `resolveClassifyInput`, `detectSourceType` |
| `src/server.ts` | 3개 classify API가 `text` 또는 `messages` 수신 |

**입력 규칙:**
- `messages` 있으면 **우선** (user→A, assistant→Q, createdAt 오름차순)
- 없으면 기존 `text` 한 줄
- 짧은 `text` → `sourceType: diary`, A:/Q: 또는 300자 초과 → `chat`

### Phase 5-B — DB 스키마

| 컬럼 | 설명 |
|------|------|
| `source_type` | `diary` \| `chat` |
| `verified` | `true`만 RAG 검색에 사용 |

`npm run setup-db` 로 기존 테이블에 컬럼 추가.

### Phase 5-C — 시딩

| 스크립트 | 용도 |
|----------|------|
| `npm run seed` | diary 200건만 (chat 데이터 유지) |
| `npm run seed:chat` | `data/chat-gold-dataset.json` → chat DB |

### Phase 5-D — RAG 검색 분기

`src/vector-store/search.ts`:
- auto: 텍스트 형식에 따라 diary/chat 검색
- chat 결과 0건 → diary fallback

### Phase 5-E — 프롬프트

classifier 2개에 A/Q 대화 규칙 2줄 추가.

---

## 사용법

### 한 줄 일기 (기존과 동일)
```json
{ "text": "오늘 면접 결과가 나왔는데 합격이었다. 진짜 꿈만 같다." }
```

### DIARY_BE 대화 JSON
```json
{
  "messages": [
    { "role": "user", "content": "노래 되게 좋다.", "createdAt": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

### chat 골드 추가 후 DB 반영
1. `data/chat-gold-dataset.json`에 항목 추가
2. `npm run seed:chat`

---

## 라벨링 루프 (운영)

```
compare(messages) → 피드백 → 점수 조정 → chat-gold-dataset.json → seed:chat → 반복
```

---

## DIARY_BE 영향

**없음** — `DIARY_RAG_EXPERIMENT` + 로컬 pgvector만 변경.

---

## chat 골드 선별 기준 (운영)

모든 구간을 DB에 넣지 않음. 아래를 만족할 때만 추가:

1. user 발화에 **감정 근거**가 있는가
2. 기존 골드와 **주제·패턴이 겹치지** 않는가
3. **정보 조회만**인 구간(평온 위주)은 스킵

**현재 적재:** `chat-gold-dataset.json` **23건**
