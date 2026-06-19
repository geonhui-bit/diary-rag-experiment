# ai-assist — DIARY_RAG_EXPERIMENT 실험 기록

이 폴더는 **감정 분류 RAG vs LLM 비교 실험** 프로젝트의 작업 일지입니다.  
`voice_emotion_prosody/ai-assist/...`와 같은 형식으로, **날짜별**로 리서치·플랜·피드백을 남깁니다.

## 폴더 구조

| 날짜 | 단계 | 문서 |
|------|------|------|
| [2026.6.19](./2026.6.19/) | 프로젝트 셋업 + Phase 1~3 구현 | research, plan, feedback |

## 지금 어디까지 했나 (한눈에)

| 단계 | 상태 |
|------|------|
| Phase 1 환경 구축 | ✅ 완료 |
| Phase 2 데이터 준비 | ✅ 골드 데이터셋 200건 + 임베딩 시딩 완료 |
| Phase 3 실험 실행 | ✅ **완료 — RAG가 대표감정 +23%p, 유사감정 변별력 100%** |
| Phase 4 실제 대화록 2차 검증 | ⏸ 추후 |
| Phase 5 DIARY_BE 적용 | ⏸ 2차 검증 후 |

## 핵심 문서

1. **[PLAN.md](../PLAN.md)** — 전체 실험 계획서
2. **[2026.6.19/plan.md](./2026.6.19/plan.md)** — 오늘 작업 플랜
3. **[2026.6.19/research.md](./2026.6.19/research.md)** — 기술 리서치 (RAG/CRAG/pgvector)
4. **[2026.6.19/feedback.md](./2026.6.19/feedback.md)** — 변경 사항 및 진행 상황

## 결과물 위치

| 항목 | 경로 |
|------|------|
| 감정 정의 | `data/emotions.json` |
| 골드 데이터셋 | `data/gold-dataset.json` |
| 실험 결과 | `data/results/` |
| 비교 리포트 | `data/results/comparison-report.json` |
