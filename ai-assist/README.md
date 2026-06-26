# ai-assist — DIARY_RAG_EXPERIMENT 실험 기록

이 폴더는 **감정 분류 RAG vs LLM 비교 실험** 프로젝트의 작업 일지입니다.  
`voice_emotion_prosody/ai-assist/...`와 같은 형식으로, **날짜별**로 리서치·플랜·피드백을 남깁니다.

## 폴더 구조

| 날짜 | 단계 | 문서 |
|------|------|------|
| [2026.6.19](./2026.6.19/) | 프로젝트 셋업 + Phase 1~3 구현 | research, plan, feedback |
| [2026.6.22](./2026.6.22/) | Phase 4 Swagger + Phase 5 긴 대화 지원 | research, plan, feedback |
| [2026.6.23](./2026.6.23/) | Phase 6 Segment RAG + 6.1~6.5 + hold-out 검증 | research, plan, feedback, [improvements](./2026.6.23/improvements.md), [6.3](./2026.6.23/research-6.3.md), [6.4](./2026.6.23/feedback-6.4.md), [6.5](./2026.6.23/emotion-system-change/), [hold-out](./2026.6.23/holdout-validation.md) |
| [2026.6.24](./2026.6.24/segment-aggregation/) | Phase 6.6 aggregation B+C (weight cap + resolution) | [research](./2026.6.24/segment-aggregation/research.md), [plan](./2026.6.24/segment-aggregation/plan.md), [feedback](./2026.6.24/segment-aggregation/feedback.md) |
| [2026.6.24](./2026.6.24/segment-aggregation/) | 골드 B-method 추가 (id 32~37) + Tie-break 정책 메모 | [research](./2026.6.24/segment-aggregation/research-gold-bmethod.md), [plan](./2026.6.24/segment-aggregation/plan-gold-bmethod.md), [feedback](./2026.6.24/segment-aggregation/feedback-gold-bmethod.md), [tie-break](./2026.6.24/segment-aggregation/tie-break-rules.md) |
| [2026.6.25](./2026.6.25/) | 야구 세션 골드 보강 (id 38~39) + 감정 분석 방법 안내 문서 | [baseball-gold](./2026.6.25/baseball-gold/), [emotion-classify-guide](./2026.6.25/emotion-classify-guide/) |

## 지금 어디까지 했나 (한눈에)

| 단계 | 상태 |
|------|------|
| Phase 1 환경 구축 | ✅ 완료 |
| Phase 2 데이터 준비 | ✅ 골드 데이터셋 200건 + 임베딩 시딩 완료 |
| Phase 3 실험 실행 | ✅ **완료 — RAG가 대표감정 +23%p, 유사감정 변별력 100%** |
| Phase 4 Swagger UI 테스트 서버 | ✅ 완료 (http://localhost:3100/api-docs) |
| Phase 5 긴 대화 + chat DB | ✅ 골드 28건 (이후 보강되어 현재 **39건**) |
| Phase 6 Segment RAG | ✅ `/classify/segment-rag` |
| Phase 6.1 튜닝 | ✅ salience·peak, id 25 |
| Phase 6.2 튜닝 | ✅ salience floor, 분할 규칙, id 26 ([improvements](./2026.6.23/improvements.md)) |
| Phase 6.3 튜닝 | ✅ topic-anchor 분할, final 절사, 4번 집중 ([6.3 docs](./2026.6.23/research-6.3.md)) |
| Phase 6.4 골드+검증 | ✅ id 27·28 추가, hold-out `898f8f1c` 검증 ([6.4](./2026.6.23/feedback-6.4.md)) |
| Phase 6.5 감정 체계 변경 | ✅ **억울함→피곤** 전체 교체, 28건 재라벨링 ([6.5](./2026.6.23/emotion-system-change/feedback-6.5.md)) |
| Hold-out 검증 | ✅ `add8336e`(13턴), `3ef77503`(23/31턴) — [결과](./2026.6.23/holdout-validation.md) |
| Phase 6.6 aggregation | ✅ weight cap 40% + resolution discount — [6.6](./2026.6.24/segment-aggregation/feedback.md) |
| 골드 B-method 보강 | ✅ id 32~37 (87턴 세션 6구간) + Tie-break 정책 메모 ([gold-bmethod](./2026.6.24/segment-aggregation/feedback-gold-bmethod.md)) |
| 야구 세션 골드 보강 | ✅ id 38~39 (야구 직관 분노·징크스) → chat 골드 **39건** ([baseball-gold](./2026.6.25/baseball-gold/feedback.md)) |
| 감정 분석 방법 안내 문서 | ✅ AI만 / RAG / Segment RAG 비전문가용 설명 ([guide](./2026.6.25/emotion-classify-guide/draft-v2.md)) |
| 전략 결론 | **일반 RAG 기본** + Segment RAG 선택적 사용 |
| Phase 7 DIARY_BE 적용 | ⏸ gold 보강 후 |

## 핵심 문서

1. **[PLAN.md](../PLAN.md)** — 전체 실험 계획서
2. **[2026.6.19/plan.md](./2026.6.19/plan.md)** — 오늘 작업 플랜
3. **[2026.6.19/research.md](./2026.6.19/research.md)** — 기술 리서치 (RAG/CRAG/pgvector)
4. **[2026.6.19/feedback.md](./2026.6.19/feedback.md)** — 변경 사항 및 진행 상황

## 결과물 위치

| 항목 | 경로 |
|------|------|
| 감정 정의 | `data/emotions.json` |
| 골드 데이터셋 (짧은 일기) | `data/gold-dataset.json` |
| 골드 데이터셋 (긴 대화) | `data/chat-gold-dataset.json` |
| 실험 결과 | `data/results/` |
| 비교 리포트 | `data/results/comparison-report.json` |
