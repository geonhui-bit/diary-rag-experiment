# plan.md — RAG vs LLM 감정 분류 비교 실험

**작성일:** 2026-06-19 (KST)  
**상태:** Phase 1~3 완료 (실험 결과 확보)

---

## 전제

| 항목 | 결정 |
|------|------|
| 분류 LLM | **Gemini 3.1 flash-lite** (DIARY_BE와 동일) |
| 임베딩 | **Gemini embedding-001** (768차원, outputDimensionality 지정) |
| 벡터 저장 | **pgvector** (Docker PostgreSQL 16) |
| 감정 수 | **10개** (기존 5 + 유사 감정 5) |
| 골드 데이터셋 | **200건** (일반 150 + 경계 25 + 복합 25) |
| 환경 | **완전 독립** — DIARY_BE 프로덕션 DB 미접촉 |

---

## 로드맵

```
Phase 1   환경 구축                    ✅ (6/19)
  ├─ 프로젝트 초기화 (npm, tsconfig)    ✅
  ├─ Docker pgvector 세팅              ✅
  ├─ DB 연결 + 테이블 생성              ✅
  ├─ Gemini Structured Output 스키마    ✅
  └─ 임베딩 서비스 구현                 ✅

Phase 2   데이터 준비                   ✅ (6/19)
  ├─ 감정 정의 파일 (emotions.json)     ✅
  ├─ 골드 데이터셋 200건                ✅ 생성 + 검증 완료
  └─ 임베딩 + pgvector 시딩             ✅ 200건 저장 완료

Phase 3   실험 실행                    ✅ (6/19)
  ├─ LLM Only 분류기                   ✅ 구현 + 실행 완료
  ├─ RAG + CRAG 분류기                 ✅ 구현 + 실행 완료
  ├─ 평가 시스템 (메트릭 계산)           ✅ 구현 + 실행 완료
  └─ 비교 리포트 생성                   ✅ 저장 완료

Phase 4   Swagger UI 테스트 서버         ⏳ 다음 작업
  ├─ Express + Swagger 서버 구축
  ├─ POST /classify/llm-only 엔드포인트
  ├─ POST /classify/rag 엔드포인트
  ├─ POST /classify/compare 엔드포인트 (두 결과 나란히 비교)
  └─ 직접 텍스트 입력 → 감정 분류 결과 확인 가능

Phase 5   2차 검증 (실제 대화록)         ⏸ Phase 4 이후
  ├─ Swagger에서 실제 사용자 대화록 복붙 테스트
  ├─ 대화록 → 요약 → RAG 검색 파이프라인
  └─ 실제 환경 정확도 재검증

Phase 6   DIARY_BE 적용 검토            ⏸ Phase 5 이후
  └─ 2차 검증 통과 시 프로덕션 적용
```

---

## Phase 1 — 환경 구축 (완료)

### Docker pgvector

```yaml
# docker-compose.yml
서비스: pgvector (pgvector/pgvector:pg16)
포트: 5433 (호스트) → 5432 (컨테이너)
볼륨: pgvector_data (영속적)
```

- 로컬 Docker에서 실행, 프로덕션 DB와 완전 분리
- 볼륨 마운트로 컨테이너 재시작해도 데이터 유지

### DB 스키마

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE emotion_examples (
  id           SERIAL PRIMARY KEY,
  diary_text   TEXT NOT NULL,
  emotions     JSONB NOT NULL,       -- {"기쁨": 40, "설렘": 30, ...}
  category     VARCHAR(20),          -- general / boundary / complex
  embedding    VECTOR(768)           -- Gemini embedding
);

-- HNSW 인덱스 (코사인 유사도)
CREATE INDEX ON emotion_examples
  USING hnsw (embedding vector_cosine_ops);
```

### Structured Output 스키마 (10개 감정)

```
기쁨, 설렘, 뿌듯함, 평온, 놀람, 슬픔, 우울, 외로움, 화남, 억울함
```

규칙:
- 각 감정 0~100 정수
- 합계 = 100 (허용 오차 ±2)
- 비-0점 감정 간 동점 금지
- 0점은 허용

---

## Phase 2 — 데이터 준비 (진행 중)

### 감정 정의 (`data/emotions.json`)

10개 감정 각각에 대해:
- 정의 (한 문장)
- 유사 감정 쌍 5조
- 쌍별 구분 기준 (한 줄 규칙)

### 골드 데이터셋 (`data/gold-dataset.json`)

| 유형 | 건수 | 목적 |
|------|:----:|------|
| 일반 (general) | 150건 | 감정별 15건, 10개 감정 × 다양한 상황 |
| 경계 (boundary) | 25건 | 유사 감정 쌍 5조 × 5건, 쌍 구분 능력 측정 |
| 복합 (complex) | 25건 | 3개 이상 감정 혼재, 점수 분배 능력 측정 |

- 각 건: 일기 텍스트 + 정답 감정 점수 (10개, 합=100) + 카테고리

### 임베딩 + 시딩

```
scripts/seed-gold-data.ts
→ gold-dataset.json 로드
→ Gemini text-embedding-004로 임베딩
→ emotion_examples 테이블에 INSERT
```

---

## Phase 3 — 실험 실행

### Group A: LLM Only (`llm-only.classifier.ts`)

```
일기 텍스트 → Gemini 프롬프트 (감정 정의 + 규칙 내장) → Structured Output → 결과
```

- DIARY_BE Personal Report와 동일 접근
- 감정 정의를 프롬프트에 직접 포함
- 3회 반복 → 일관성 측정

### Group B: RAG + CRAG (`rag.classifier.ts`)

```
일기 텍스트 → 임베딩 → pgvector 유사 예시 3건 검색
→ Gemini 프롬프트 (감정 정의 + 유사 예시 + 규칙) → 1차 분류
→ 상위 2개 감정 차이 < 15점? → CRAG 발동
  → 해당 감정 쌍 구분 규칙 + 추가 예시 → 2차 보정 분류
→ 최종 결과
```

### 평가 메트릭

| 메트릭 | 설명 |
|--------|------|
| Dominant Match | 1순위 감정이 정답과 일치 |
| Top-3 Match | 상위 3개 감정이 정답과 일치 |
| Similar Pair Accuracy | 유사 감정 쌍에서 올바른 감정 선택 |
| Consistency (Std Dev) | 3회 반복 시 표준편차 (낮을수록 안정적) |
| Latency | 분류 소요 시간 |

---

## 완료 기준

- [x] Docker pgvector 정상 가동
- [x] DB 스키마 생성
- [x] 임베딩 서비스 구현 (gemini-embedding-001, REST API)
- [x] 감정 정의 파일 완성
- [x] 골드 데이터셋 200건 완성 (검증 통과)
- [x] 임베딩 + pgvector 시딩 (200건 저장)
- [x] LLM Only 분류기 구현 (gemini-3.1-flash-lite)
- [x] RAG + CRAG 분류기 구현 (gemini-3.1-flash-lite)
- [x] 평가 시스템 구현
- [x] 실험 실행 + 비교 리포트 생성 (완료, data/results/)
- [ ] Swagger UI 테스트 서버 구축 (다음 작업)
- [ ] 실제 대화록 기반 2차 검증 (Swagger에서 직접 테스트)
- [ ] DIARY_BE 적용 판단 (2차 검증 후)

---

## 예상 비용

| 항목 | 추정치 |
|------|--------|
| Gemini 임베딩 (200건) | 무료 |
| Gemini 분류 (200 × 3회 × 2그룹) | ~$0.5 미만 |
| Docker (로컬) | 무료 |
| **합계** | **~$0.5** |
