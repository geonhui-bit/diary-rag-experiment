# research.md — 감정 분류 정확도 개선을 위한 RAG 도입 검토

**작성일:** 2026-06-19 (KST)  
**목적:** DIARY_BE의 감정 분류 시스템을 10개 감정으로 확장할 때, RAG 방식이 LLM 단독 대비 분류 정확도를 개선하는지 검증

---

## 1. 현재 시스템 분석 (DIARY_BE)

### 감정 분류 파이프라인

| 파이프라인 | 모델 | 감정 수 | 스키마 강제 | 환각 위험 |
|-----------|------|:-------:|:----------:|:---------:|
| Personal Report | Gemini 3.1 flash-lite | 5개 (한국어) | ✅ Response Schema | 낮음 |
| Diary AI Report | GPT-4.1 | 5개 (영어) | ❌ 없음 (JSON.parse만) | **높음** |

### 현재 5개 감정

`기쁨, 평온, 놀람, 슬픔, 화남` — 서로 충분히 달라서 LLM이 구분에 큰 어려움 없음.

### 식별된 문제

1. **점수 배분 일관성 부족**: 같은 텍스트 → 매번 다른 비율
2. **유사 감정 구분 한계**: 10개 확장 시 "슬픔 vs 우울", "화남 vs 억울함" 구분 어려움 예상
3. **LLM 환각**: 점수 합계 ≠ 100, 동점 발생, 비합리적 배분 등

---

## 2. 검토한 접근법들

### 2.1 Structured Output (형식 강제)

- OpenAI `strict: true` + JSON Schema / Gemini Response Schema
- **해결하는 것**: 잘못된 필드명, 형식 깨짐, 환각 필드
- **해결 못 하는 것**: 유사 감정 간 정확한 점수 배분

### 2.2 RAG (Retrieval-Augmented Generation)

- 벡터 DB에 감정 예시를 저장, 유사 텍스트 검색 → LLM 프롬프트에 참고자료로 주입
- **장점**: 참고 기준이 생겨 일관성 향상, 유사 감정 구분에 도움
- **한계**: 최종 판단은 여전히 LLM. 100% 정확하지 않음

### 2.3 CRAG (Corrective RAG)

- RAG의 진화: 매번 검색하지 않고, 1차 분류 후 모호한 경우만 추가 검색 → 2차 보정
- **장점**: 명확한 건 빠르게, 모호한 것만 정밀 보강. 비용 효율적
- **이번 실험에 채택**: RAG + CRAG 조합

### 2.4 전용 분류 모델 (Fine-tuned Classifier)

- KoBERT/KoELECTRA 등을 감정 데이터로 파인튜닝
- **장점**: LLM 안 거침, 매번 동일 결과, 빠르고 저렴
- **현실적 한계**: GPU 필요, 학습 데이터 수천 건 필요, 현재 규모에서 과도
- **결론**: 장기 목표로 보류. RAG에서 쌓이는 데이터로 나중에 학습 가능

### 2.5 벡터 DB 선택

| 옵션 | 판단 |
|------|------|
| Pinecone, Qdrant 등 전용 벡터 DB | 감정 예시 수백~천 건 수준에서 **오버스펙** |
| **pgvector (PostgreSQL 확장)** | 기존 PostgreSQL에 추가. 추가 인프라 불필요. **채택** |

> pgvector는 DIARY_BE가 이미 사용하는 Cloud SQL(PostgreSQL)에 `CREATE EXTENSION vector` 한 줄로 활성화 가능.

---

## 3. 감정 체계 설계

### 10개 감정 선정 기준

- 기존 5개 감정을 유지하되, 유사한 감정을 추가하여 **LLM의 유사 감정 변별력**을 테스트
- 각 계열에 2~3개씩 배치하여 경계 케이스 다수 발생하도록 설계

### 유사 감정 쌍 (실험의 핵심 변수)

| 쌍 | 구분 기준 | LLM이 헷갈리는 이유 |
|----|----------|-------------------|
| 기쁨 ↔ 설렘 | 시제 (현재 vs 미래) | 둘 다 긍정, 맥락 차이만 존재 |
| 기쁨 ↔ 뿌듯함 | 원인 (외부 vs 자기 노력) | 둘 다 "좋은 감정" |
| 슬픔 ↔ 우울 | 원인 구체성 | 둘 다 "안 좋은 감정" |
| 슬픔 ↔ 외로움 | 상실 vs 고립 | 상황이 겹칠 수 있음 |
| 화남 ↔ 억울함 | 공격 vs 방어 | 부당한 상황에서 동시 발생 |

---

## 4. 임베딩 모델 결정

| 모델 | 기본 차원 | 사용 차원 | 비용 | 판단 |
|------|:--------:|:--------:|------|------|
| **gemini-embedding-001** | 3072 | 768 | 무료 | **채택** — API 키 통일, outputDimensionality로 차원 축소 |
| OpenAI text-embedding-3-small | 1536 | 1536 | 유료 (~$0.02) | **대안** — 임베딩 품질 문제 시 전환 가능 |

> `text-embedding-004`는 2026-01-14 shutdown. `gemini-embedding-001`로 대체.  
> pgvector HNSW 인덱스가 2000차원 제한이므로, REST API `outputDimensionality: 768`로 축소 사용.  
> 200건 규모에서 두 모델 간 체감 차이 없음. Gemini로 통일하여 인프라 단순화.

---

## 5. 참고 자료

- [RAG 원본 논문 (Meta, 2020)](https://arxiv.org/abs/2005.11401)
- [CRAG: Corrective RAG (2024)](https://arxiv.org/abs/2401.15884)
- [Self-RAG (2023)](https://arxiv.org/abs/2310.11511)
- [pgvector GitHub](https://github.com/pgvector/pgvector)
- [Cloud SQL pgvector 지원 문서](https://cloud.google.com/sql/docs/postgres/features)
- [Gemini Embedding API](https://ai.google.dev/gemini-api/docs/embeddings)
