# Phase 6.5 피드백 — 감정 체계 변경: 억울함 → 피곤

## 변경 요약

| 구분 | 파일 | 변경 내용 |
|------|------|----------|
| 타입 | `src/config/database.ts` | EMOTION_LIST: `'억울함'` → `'피곤'` |
| 정의 | `data/emotions.json` | v1.0 → v2.0. 억울함 제거, 피곤 추가. distinction_rules 변경 |
| 프롬프트 | `src/classifiers/rag.classifier.ts` | 감정 정의·구분규칙·CRAG pairRules 갱신 |
| 프롬프트 | `src/classifiers/llm-only.classifier.ts` | 감정 정의·구분규칙 갱신 |
| 평가 | `src/evaluation/evaluate.ts` | SIMILAR_PAIRS: `['화남','억울함']` → `['우울','피곤']` |
| 골드 | `data/chat-gold-dataset.json` | 28건 전체 재라벨링 (억울함→피곤 재분배) |

## 세부 사항

### 코드 변경
* **EMOTION_LIST**: 마지막 항목 `'억울함'` → `'피곤'`
  - `EmotionKey` 타입이 자동으로 `'피곤'`을 포함
* **emotions.json**: version `2.0`
  - 피곤 정의: "신체·수면 부족·과로로 인한 에너지 저하. 원인이 비교적 분명한 피로감."
  - 구분규칙: `화남-억울함`(공격 vs 방어) → `우울-피곤`(원인 유무)
* **CRAG pairRules**: `'화남-억울함'` 키 → `'우울-피곤'` 키

### 골드데이터 재라벨링 (주요 변경 건)
* **id 7** (반말→닥쳐): 억울25 → 화남62+피곤15 (배고프고 졸려 언급)
* **id 8** (피곤 폭발): 억울12 → 피곤28 ("너무 피곤하고" 명시)
* **id 13** (항의): 억울20 → 화남58로 흡수
* **id 17** (AI오판 짜증): 억울28 → 화남68+피곤10
* **id 23** (억울 폭발): 억울48 → 슬픔35+우울28+화남22로 복합분배, dominant 변경(억울→슬픔)
* **id 26** (하체운동): 억울17+우울40 → **피곤48**(dominant 변경!)+우울18
* **id 27** (졸음·카페인): 억울26+우울42 → **피곤48**(dominant 변경!)+우울20
* **id 28** (AI오해→화): 억울33 → 화남68+피곤17

### 빌드 & 시드
* `npm run build` — **통과** (TypeScript 에러 0)
* `npm run seed:chat` — **28건 임베딩 재생성 완료**
* 서버 3100 재시작 완료

## 커밋 메시지

```
refactor: replace '억울함' emotion with '피곤' in entire system

- Update EMOTION_LIST, emotions.json (v2.0), prompts, CRAG rules
- Re-label all 28 chat gold entries with new 피곤 scores
- Re-seed embeddings
```
