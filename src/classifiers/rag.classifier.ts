import { Client } from 'pg';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { EMOTION_LIST, EmotionScores } from '../config/database';
import { findSimilarExamples, SimilarExample } from '../vector-store/search';
import * as dotenv from 'dotenv';

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

function buildEmotionSchema() {
  const emotionProps: Record<string, any> = {};
  for (const e of EMOTION_LIST) {
    emotionProps[e] = { type: SchemaType.INTEGER };
  }

  return {
    type: SchemaType.OBJECT,
    properties: {
      emotions: {
        type: SchemaType.OBJECT,
        properties: emotionProps,
        required: [...EMOTION_LIST],
      },
      dominant: { type: SchemaType.STRING },
    },
    required: ['emotions', 'dominant'],
  };
}

function buildRAGPrompt(examples: SimilarExample[]): string {
  const exampleText = examples
    .map(
      (ex, i) =>
        `  예시${i + 1} (유사도 ${(ex.similarity * 100).toFixed(1)}%): "${ex.diary_text}"\n` +
        `    → 감정: ${JSON.stringify(ex.emotion_label)}\n` +
        `    → 대표감정: ${ex.dominant}`,
    )
    .join('\n');

  return `
<system_prompt>
  <role>당신은 일기/대화 텍스트에서 감정을 분석하는 AI입니다.</role>
  <task>주어진 텍스트를 분석하여 10개 감정의 비율과 대표감정을 JSON으로 출력하십시오.</task>

  <emotion_definitions>
    <emotion name="기쁨">단순한 좋은 기분, 즐거움. 현재 일어난 일에 대한 긍정적 반응.</emotion>
    <emotion name="설렘">미래에 대한 기대감, 두근거림. 아직 일어나지 않은 일에 대한 긍정적 예감.</emotion>
    <emotion name="뿌듯함">성취/노력의 결과로 인한 내적 만족. 자신의 행동에 대한 자부심.</emotion>
    <emotion name="평온">감정 강도가 낮은 안정/편안 상태. 특별한 감정 없이 차분한 상태.</emotion>
    <emotion name="놀람">예상 밖의 상황에 대한 반응. 긍정/부정 어느 쪽이든 가능.</emotion>
    <emotion name="슬픔">구체적 상실/실패로 인한 감정. 원인이 명확함.</emotion>
    <emotion name="우울">원인 불명의 지속적 무기력. 특정 원인 없이 기분이 가라앉음.</emotion>
    <emotion name="외로움">관계 부재/고립감. 사람과의 연결이 부족하다는 느낌.</emotion>
    <emotion name="화남">강한 분노, 공격적 감정. 대상에 대한 적대감이나 짜증.</emotion>
    <emotion name="피곤">신체·수면 부족·과로로 인한 에너지 저하. 원인이 비교적 분명한 피로감.</emotion>
  </emotion_definitions>

  <distinction_rules>
    <rule pair="기쁨-설렘">기쁨은 현재 일어난 좋은 일, 설렘은 미래에 대한 기대감.</rule>
    <rule pair="기쁨-뿌듯함">기쁨은 외부 자극에 의한 즐거움, 뿌듯함은 자기 노력의 결과에 대한 만족.</rule>
    <rule pair="슬픔-우울">슬픔은 구체적 원인(이별, 실패)이 있음. 우울은 원인 불명의 무기력.</rule>
    <rule pair="슬픔-외로움">슬픔은 상실/실패 중심. 외로움은 관계 부재/고립 중심.</rule>
    <rule pair="우울-피곤">우울은 원인 불명의 무기력. 피곤은 과로·수면부족·운동 등 원인이 분명한 에너지 저하.</rule>
  </distinction_rules>

  <reference_examples>
    아래는 비슷한 텍스트의 감정 분류 예시입니다. 참고하되 맹목적으로 따르지 마십시오.
${exampleText}
  </reference_examples>

  <scoring_rules>
    <rule>10개 감정 각각 0 이상 100 이하 정수.</rule>
    <rule>반드시 10개 값의 합이 100이어야 합니다.</rule>
    <rule priority="critical">동점 절대 금지: 0을 제외하고, 1 이상인 비-제로 값끼리는 같은 숫자 불가. 중복 시 한쪽 +1, 다른 쪽 -1 조정.</rule>
    <rule>dominant은 가장 높은 점수를 가진 감정 이름.</rule>
    <rule>해당하지 않는 감정은 0점 가능. 0점은 여러 개 가능.</rule>
    <rule>텍스트가 너무 짧거나 감정 파악이 불가하면: 평온 100, 나머지 0.</rule>
    <rule>각 감정에 점수를 부여할 때, 텍스트에서 해당 감정과 관련된 표현이나 맥락이 있는지 확인하라. 관련성이 없는 감정은 0점으로 처리하라.</rule>
    <rule>합계 100을 맞추기 위해 관련 없는 감정에 점수를 억지로 분배하지 마라. 근거가 있는 감정들 사이에서 비율을 조정하라.</rule>
    <rule>A:/Q: 형식 대화에서는 user(A) 발화를 점수의 주된 근거로 하라. assistant(Q)는 맥락만 참고하라.</rule>
    <rule>대화 흐름에서 감정이 바뀌면 앞·뒤 모두 반영하되, 마지막 사용자(A) 반응에 더 비중을 두어라.</rule>
  </scoring_rules>
</system_prompt>

다음 텍스트의 감정을 분석해 JSON으로만 답하시오.`;
}

function buildCRAGCorrectionPrompt(
  diaryText: string,
  firstResult: Record<string, number>,
  confusedPair: [string, string],
): string {
  const pairRules: Record<string, string> = {
    '기쁨-설렘': '기쁨은 현재 일어난 좋은 일에 대한 반응. 설렘은 미래에 대한 기대감/두근거림. 핵심: 시제(현재 vs 미래).',
    '기쁨-뿌듯함': '기쁨은 외부 자극에 의한 즐거움. 뿌듯함은 자기 노력/성취의 결과. 핵심: 원인(외부 vs 자기 노력).',
    '설렘-뿌듯함': '설렘은 미래 기대감. 뿌듯함은 과거 성취 만족. 핵심: 시점(미래 vs 과거).',
    '슬픔-우울': '슬픔은 구체적 원인(이별, 실패)이 있음. 우울은 원인 불명의 무기력. 핵심: 원인의 구체성.',
    '슬픔-외로움': '슬픔은 상실/실패 중심. 외로움은 관계 부재/고립 중심. 핵심: 상실 vs 고립.',
    '우울-외로움': '우울은 전반적 무기력/의욕 상실. 외로움은 사람과의 연결 부족. 핵심: 무기력 vs 고립감.',
    '우울-피곤': '우울은 원인 불명의 무기력/기분 가라앉음. 피곤은 과로·수면부족 등 원인이 분명한 에너지 저하. 핵심: 원인 유무.',
  };

  const sorted = [confusedPair[0], confusedPair[1]].sort().join('-');
  const rule = pairRules[sorted] || `${confusedPair[0]}과 ${confusedPair[1]}을 정확히 구분하십시오.`;

  return `
<correction_prompt>
  이전 분류에서 "${confusedPair[0]}"과 "${confusedPair[1]}"의 점수 차이가 너무 작아 구분이 모호합니다.

  <distinction_rule>${rule}</distinction_rule>

  이전 결과: ${JSON.stringify(firstResult)}

  위 구분 기준을 적용하여 "${confusedPair[0]}"과 "${confusedPair[1]}"의 점수를 재조정하십시오.
  나머지 감정은 그대로 유지하되, 합계가 100이 되도록 하십시오.
</correction_prompt>

텍스트: "${diaryText}"`;
}

export async function classifyWithRAG(
  db: Client,
  diaryText: string,
): Promise<{
  emotions: EmotionScores;
  dominant: string;
  latencyMs: number;
  ragExamples: SimilarExample[];
  cragApplied: boolean;
}> {
  const startTime = Date.now();

  const examples = await findSimilarExamples(db, diaryText, 3);

  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: buildEmotionSchema() as any,
      temperature: 0.2,
    },
  });

  const prompt = buildRAGPrompt(examples);
  const result = await model.generateContent(`${prompt}\n\n텍스트: "${diaryText}"`);
  let parsed = JSON.parse(result.response.text());
  let emotions = resolveEmotionTies(parsed.emotions);
  let cragApplied = false;

  const sorted = Object.entries(emotions)
    .filter(([, v]) => (v as number) > 0)
    .sort((a, b) => (b[1] as number) - (a[1] as number));

  if (sorted.length >= 2) {
    const top1Score = sorted[0][1] as number;
    const top2Score = sorted[1][1] as number;
    if (top1Score - top2Score <= 5) {
      const confusedPair: [string, string] = [sorted[0][0], sorted[1][0]];
      const correctionPrompt = buildCRAGCorrectionPrompt(diaryText, emotions, confusedPair);

      const correctionResult = await model.generateContent(correctionPrompt);
      const corrected = JSON.parse(correctionResult.response.text());
      emotions = resolveEmotionTies(corrected.emotions);
      cragApplied = true;
    }
  }

  const total = Object.values(emotions).reduce((s: number, v) => s + (v as number), 0);
  if (total !== 100) {
    const diff = 100 - total;
    const dominantKey = Object.entries(emotions).sort((a, b) => (b[1] as number) - (a[1] as number))[0][0];
    emotions[dominantKey] = (emotions[dominantKey] || 0) + diff;
  }

  const dominant = Object.entries(emotions).sort((a, b) => (b[1] as number) - (a[1] as number))[0][0];
  const latencyMs = Date.now() - startTime;

  return {
    emotions: emotions as EmotionScores,
    dominant,
    latencyMs,
    ragExamples: examples,
    cragApplied,
  };
}

function resolveEmotionTies(emotions: Record<string, number>): Record<string, number> {
  const result = { ...emotions };
  const keys = Object.keys(result);
  const nonZeroKeys = keys.filter((k) => result[k] > 0);

  for (let i = 0; i < nonZeroKeys.length; i++) {
    for (let j = i + 1; j < nonZeroKeys.length; j++) {
      if (result[nonZeroKeys[i]] === result[nonZeroKeys[j]] && result[nonZeroKeys[i]] > 0) {
        result[nonZeroKeys[i]] += 1;
        result[nonZeroKeys[j]] -= 1;
        if (result[nonZeroKeys[j]] < 0) {
          result[nonZeroKeys[j]] = 0;
          result[nonZeroKeys[i]] -= 1;
        }
      }
    }
  }
  return result;
}
