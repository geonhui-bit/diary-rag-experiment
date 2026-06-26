# Feedback — 야구 골드 2건 추가

## 변경 요약

| 파일 | 작업 |
|------|------|
| `DIARY_RAG_EXPERIMENT/data/chat-gold-dataset.json` | id 38, 39 추가 |
| `ai-assist/2026.6.25/baseball-gold/research.md` | 리서치 |
| `ai-assist/2026.6.25/baseball-gold/plan.md` | 플랜 |
| `ai-assist/2026.6.25/baseball-gold/feedback.md` | 본 문서 |

## 추가 예시

### id 38 — 야구직관→연패·실점·팬분노
* 직관 → 1회 3실점 → 6회 6실점 → 꼴찌·연패 → TV vs 직관 화 → 키움 해체 → 슬픔
* dominant: **화남**

### id 39 — 직관징크스→AI반복검색·속상
* 패배 요정 징크스 → 오늘 이길 것 같아 → 봇이 또 키움 꼴지 검색 → 속상/화남
* dominant: **화남**

## seed 결과

- `npm run seed:chat` → **39건** 정상 반영 ✅

## Segment RAG 의견 (코드 수정 보류)

| 항목 | 결정 |
|------|------|
| 골드 추가 | ✅ 지금 진행 |
| 비중 상한(40%) 튜닝 | ❌ 보류 — 77턴에서 자연 해소 |
| 오프닝 세그 피곤 오분류 | ❌ 보류 — 비중 0.6% |
| RAG vs Segment 라우팅 | ❌ 보류 — 제품 정책 후 |

**다음 액션:** 77턴 hold-out 재분류로 RAG 검색 개선 확인

## 커밋 메시지

```
feat: add baseball fan anger gold examples (id 38-39)

- Add live game frustration and AI repeated-search hurt patterns
- Document Segment RAG hold-off on code changes pending validation
```
