# Feedback — 골드 데이터 B-method 추가 + Tie-break 규칙 메모

## 변경 요약

| 파일 | 작업 |
|------|------|
| `DIARY_RAG_EXPERIMENT/data/chat-gold-dataset.json` | id 32~37 (6건) 추가 |
| `ai-assist/2026.6.24/segment-aggregation/research.md` | 리서치 문서 작성 |
| `ai-assist/2026.6.24/segment-aggregation/plan.md` | 플랜 문서 작성 |
| `ai-assist/2026.6.24/segment-aggregation/tie-break-rules.md` | Tie-break 정책 메모 (미구현) |
| `ai-assist/2026.6.24/segment-aggregation/feedback.md` | 본 문서 |

---

## 세부 사항

### 1. 골드 데이터 추가 (6건)

87턴 장문 대화(`07f72cc5`)에서 B-method로 6구간 발췌:

| id | situation | dominant | 목적 |
|----|-----------|----------|------|
| 32 | AI옛주제→넋담 | 평온 | 봇 맥락 고정 불만 → 무관심 패턴 |
| 33 | 시각정보·메타질문 | 놀람 | AI 시스템 호기심 패턴 (신규) |
| 34 | AI구조·API탐색 | 기쁨 | 메타질문 + 감탄 패턴 (신규) |
| 35 | 특허업무·성취 | 뿌듯함 | 직장 성취 + 설렘 패턴 |
| 36 | 업무실수·당황 | 놀람 | 실수 → 자책 패턴 |
| 37 | 점심행복·식곤 | 기쁨 | 행복 + 피곤 혼합 패턴 |

**seed 결과:** `npm run seed:chat` → 37건 정상 반영

### 2. Tie-break 규칙 메모

* 4가지 옵션(긍정 우선 / Peak 기준 / 빈도 우선 / 사용자 선택) 정리
* 현재는 **구현하지 않음** — 향후 PM/디자인과 결정 예정
* 텍스트 보완 전략 함께 기록

---

## 검증 상태

* [x] seed:chat 37건 성공
* [ ] hold-out 대화 재분류 테스트 (서버 시작 후 수동 수행)

---

## 다음 단계

1. RAG 서버(`localhost:3100`) 시작
2. 87턴 대화 (긴 버전) → RAG / Segment RAG 분류 재실행
3. 이전 결과 대비 개선 확인:
   - RAG 검색이 메타 대화 예시(32~34)를 반환하는가?
   - Segment RAG 개별 구간 정확도가 향상되었는가?
4. 결과에 따라 추가 예시 필요 여부 결정

---

## 커밋 메시지

```
feat: add 6 segmented gold examples from long conversation (B-method)

- Add gold examples id 32~37 from 87-turn session (07f72cc5)
- Cover meta-conversation, work achievement, mistake patterns
- Document tie-break rules for dominant emotion selection (future)
```
