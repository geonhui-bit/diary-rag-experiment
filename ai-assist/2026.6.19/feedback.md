# feedback.md

**작성일:** 2026-06-19 (KST)  
**상태:** Phase 1 완료, Phase 2 진행 중, Phase 3 코드 완료

---

## 변경 사항

### Phase 1 — 프로젝트 초기화

| 파일 | 내용 |
|------|------|
| `package.json` | Node.js 프로젝트 초기화, 의존성: `@google/generative-ai`, `pg`, `dotenv` |
| `tsconfig.json` | TypeScript 설정 (ES2020, NodeNext) |
| `.gitignore` | `node_modules`, `dist`, `.env`, `data/results` 제외 |
| `.env` | DB 연결 정보 + `GEMINI_API_KEY` |

### Phase 1 — Docker pgvector

| 파일 | 내용 |
|------|------|
| `docker-compose.yml` | `pgvector/pgvector:pg16` 이미지, 포트 5433, 볼륨 `pgvector_data` |

**실행:** `docker-compose up -d` → 컨테이너 정상 가동

**에러 해결:**
- Docker Desktop 미실행 상태에서 `docker-compose up` 실패 → Docker Desktop 수동 실행 후 해결
- PowerShell `mkdir -p` 미지원 → `New-Item -ItemType Directory -Force` 로 변경

### Phase 1 — DB 연결 + 테이블 생성

| 파일 | 내용 |
|------|------|
| `src/config/database.ts` | `createClient()` 함수, `EMOTION_LIST` 10개 감정 상수, 타입 정의 |
| `src/vector-store/setup.ts` | pgvector 확장 활성화, `emotion_examples` 테이블 + HNSW 인덱스 생성 |

### Phase 1 — 임베딩 서비스

| 파일 | 내용 |
|------|------|
| `src/embeddings/embed.service.ts` | Gemini `text-embedding-004` 사용, `getEmbedding()` / `getEmbeddings()` |

**변경 이력:**
1. 최초: OpenAI `text-embedding-3-small` (1536차원) 사용 예정
2. 변경: Gemini `text-embedding-004` (768차원)으로 전환
   - 이유: API 키 통일 (Gemini만 사용), 비용 절감, 한국어 성능 유사
   - `package.json`에서 `openai` 의존성 제거
   - `setup.ts` 벡터 차원 1536 → 768 변경

### Phase 1 — 벡터 검색

| 파일 | 내용 |
|------|------|
| `src/vector-store/search.ts` | `findSimilarExamples()` — 코사인 유사도 기반, 상위 K개 검색 |

### Phase 2 — 감정 정의

| 파일 | 내용 |
|------|------|
| `data/emotions.json` | 10개 감정 정의, 유사 쌍 5조, 각 쌍 구분 규칙 |

### Phase 2 — 시딩 스크립트

| 파일 | 내용 |
|------|------|
| `scripts/seed-gold-data.ts` | gold-dataset.json → 임베딩 생성 → emotion_examples 테이블 INSERT |

### Phase 3 — LLM Only 분류기

| 파일 | 내용 |
|------|------|
| `src/classifiers/llm-only.classifier.ts` | Gemini Structured Output 사용, 10개 감정 정의를 프롬프트에 직접 포함 |

**특징:**
- `responseMimeType: "application/json"` + `responseSchema` 로 출력 형식 강제
- 동점 방지 규칙을 프롬프트에 명시
- DIARY_BE `resolveEmotionTies()` 로직 참고

### Phase 3 — RAG + CRAG 분류기

| 파일 | 내용 |
|------|------|
| `src/classifiers/rag.classifier.ts` | 유사 예시 검색 → 1차 분류 → 모호 시 CRAG 2차 보정 |

**CRAG 발동 조건:**
- 상위 2개 감정 점수 차이 < 15
- 해당 쌍이 `emotions.json`의 유사 쌍에 포함
- 발동 시: 쌍 구분 규칙 + 추가 예시를 주입하여 재분류

### Phase 3 — 평가 시스템

| 파일 | 내용 |
|------|------|
| `src/evaluation/evaluate.ts` | 메트릭 계산: Dominant Match, Top-3 Match, Similar Pair Accuracy, Consistency |
| `src/evaluation/report.ts` | 비교 리포트 생성, 콘솔 출력, JSON 파일 저장 |

### Phase 3 — 실험 실행 스크립트

| 파일 | 내용 |
|------|------|
| `scripts/run-experiment.ts` | 두 분류기 × 200건 × 3회 반복 실행, 결과 수집 → 비교 리포트 |

---

### 모델 변경 (deprecated 대응)

| 항목 | 변경 전 | 변경 후 | 이유 |
|------|---------|---------|------|
| 임베딩 모델 | `text-embedding-004` | `gemini-embedding-001` | 2026-01-14 shutdown |
| 분류 LLM | `gemini-2.0-flash-lite` | `gemini-3.1-flash-lite` | 2026-06-01 shutdown |
| 임베딩 호출 방식 | SDK `embedContent()` | REST API 직접 호출 | SDK가 `outputDimensionality` 미지원 |
| 임베딩 차원 | 768 (text-embedding-004 기본) | 768 (gemini-embedding-001 + outputDimensionality) | HNSW 인덱스 2000차원 제한 대응 |

> `gemini-embedding-001`의 기본 출력은 3072차원이지만, pgvector HNSW 인덱스가 2000차원까지만 지원하므로  
> REST API `outputDimensionality: 768` 파라미터로 차원 축소하여 사용.

### 골드 데이터셋 생성 완료

| 파일 | 내용 |
|------|------|
| `data/gold-dataset-part1.json` | 100건 (ID 1-100) |
| `data/gold-dataset-part2.json` | 100건 (ID 101-200) |
| `data/gold-dataset.json` | 200건 합본 (검증 완료: 합계=100, 동점 없음) |

---

## 실험 결과 (200건 × 3회 반복)

실행 시각: 2026-06-19T07:17 (KST 16:17)  
총 소요: 약 33분 (1,200+ API 호출)

### 핵심 비교표

| 지표 | LLM Only | RAG+CRAG | 차이 |
|------|:--------:|:--------:|:----:|
| 구조 정확도 | 100% | 100% | — |
| 합계 정확도 | 100% | 100% | — |
| **대표감정 일치율** | 74.0% (148/200) | **97.0%** (194/200) | **+23.0%p** |
| **Top-3 일치율** | 95.0% (190/200) | **100.0%** (200/200) | +5.0%p |
| **유사감정 변별력** | 84.0% (21/25) | **100.0%** (25/25) | **+16.0%p** |
| **일관성 (표준편차)** | 1.64 | **0.37** | RAG가 4.4배 안정적 |
| 평균 레이턴시 | 881ms | 1,352ms | RAG가 471ms 느림 |

### 결론

> 🟡 RAG 도입 권장: 부분적 개선 확인. 프로덕션 적용 전 추가 검증 권장

- RAG가 대표감정 정확도를 **23%p** 개선 (74% → 97%)
- 유사 감정 구분(슬픔↔우울, 기쁨↔설렘 등)에서 **100% 정확** 달성 (LLM Only는 4건 오답)
- 3회 반복 시 일관성도 RAG가 훨씬 안정적 (편차 0.37 vs 1.64)
- 레이턴시 471ms 증가는 리포트 생성 시점 고려 시 무시 가능
- **단, 현재 골드 데이터셋은 짧은 일기 문장 기반이므로 실제 대화록으로 2차 검증 필요**

### CRAG 보정 발동 현황

- 주로 complex 카테고리(ID 89-100, 188-200)에서 발동
- 졸업식, 결혼식, 이직 등 복합 감정 상황에서 상위 2개 감정 차이가 5점 이하인 경우 자동 보정

---

## 현재 상태

| 항목 | 상태 |
|------|------|
| Docker pgvector 컨테이너 | ✅ 가동 중 (포트 5433) |
| DB 테이블 + 인덱스 | ✅ 생성 완료 (VECTOR(768), HNSW) |
| 코드 (분류기, 평가, 시딩) | ✅ 전부 구현 완료 |
| 골드 데이터셋 (200건) | ✅ 생성 + 검증 완료 |
| 임베딩 + pgvector 시딩 | ✅ 200건 저장 완료 |
| 실험 실행 | ✅ 완료 (리포트 저장됨) |

---

## 기술적 결정 기록

### Gemini 임베딩 선택 이유

| 기준 | Gemini (gemini-embedding-001) | OpenAI (text-embedding-3-small) |
|------|-------------------------------|--------------------------------|
| API 키 | Gemini 키 하나로 통일 | 별도 키 필요 |
| 기본 차원 | 3072 (768로 축소 사용) | 1536 |
| 비용 | 무료 | 유료 (~$0.02) |
| 한국어 품질 | 양호 | 양호 |
| 대규모 시 | 대안 전환 고려 | 약간 유리 |

> **대안 경로:** Gemini 임베딩 품질 문제 발생 시, OpenAI `text-embedding-3-small`로 전환 가능.  
> 변경 범위: `embed.service.ts` 1개 파일 + `setup.ts` 차원 768→1536.

### pgvector 선택 이유

- DIARY_BE가 이미 PostgreSQL(Cloud SQL) 사용 중
- 감정 예시 수백~천 건 수준에서 전용 벡터 DB는 오버스펙
- `CREATE EXTENSION vector` 한 줄로 활성화
- 프로덕션 적용 시 Cloud SQL에 동일하게 적용 가능

### Docker 분리 이유

- 프로덕션 DB와 100% 격리
- 실패해도 `docker-compose down -v` 로 깨끗하게 제거
- 데이터는 Docker Named Volume (`pgvector_data`)에 영속 저장

---

## 남은 작업

| 우선순위 | 내용 | 상태 |
|----------|------|------|
| ~~**P0**~~ | ~~골드 데이터셋 200건 완성~~ | ✅ 완료 |
| ~~**P1**~~ | ~~`seed-gold-data.ts` 실행 (임베딩 + DB 저장)~~ | ✅ 완료 |
| ~~**P2**~~ | ~~`run-experiment.ts` 실행 (전체 실험)~~ | ✅ 완료 |
| **P3** | 실제 대화록 기반 2차 검증 | ⏸ 추후 진행 |
| **P4** | 검증 통과 시 DIARY_BE 적용 검토 | ⏸ P3 이후 |
