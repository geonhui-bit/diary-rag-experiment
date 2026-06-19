import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { EMOTION_LIST, EmotionScores } from '../config/database';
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

function buildPrompt(): string {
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
    <emotion name="화남">강한 분노, 공격적 감정. 대상에 대한 적대감.</emotion>
    <emotion name="억울함">부당하다는 느낌, 방어적 감정. 공정하지 않은 대우에 대한 반응.</emotion>
  </emotion_definitions>

  <distinction_rules>
    <rule pair="기쁨-설렘">기쁨은 현재 일어난 좋은 일, 설렘은 미래에 대한 기대감.</rule>
    <rule pair="기쁨-뿌듯함">기쁨은 외부 자극에 의한 즐거움, 뿌듯함은 자기 노력의 결과에 대한 만족.</rule>
    <rule pair="슬픔-우울">슬픔은 구체적 원인(이별, 실패)이 있음. 우울은 원인 불명의 무기력.</rule>
    <rule pair="슬픔-외로움">슬픔은 상실/실패 중심. 외로움은 관계 부재/고립 중심.</rule>
    <rule pair="화남-억울함">화남은 공격적 분노. 억울함은 부당함에 대한 방어적 감정.</rule>
  </distinction_rules>

  <scoring_rules>
    <rule>10개 감정 각각 0 이상 100 이하 정수.</rule>
    <rule>반드시 10개 값의 합이 100이어야 합니다.</rule>
    <rule priority="critical">동점 절대 금지: 0을 제외하고, 1 이상인 비-제로 값끼리는 같은 숫자 불가. 중복 시 한쪽 +1, 다른 쪽 -1 조정.</rule>
    <rule>dominant은 가장 높은 점수를 가진 감정 이름.</rule>
    <rule>해당하지 않는 감정은 0점 가능. 0점은 여러 개 가능.</rule>
    <rule>텍스트가 너무 짧거나 감정 파악이 불가하면: 평온 100, 나머지 0.</rule>
  </scoring_rules>
</system_prompt>

다음 텍스트의 감정을 분석해 JSON으로만 답하시오.`;
}

export async function classifyWithLLM(diaryText: string): Promise<{
  emotions: EmotionScores;
  dominant: string;
  latencyMs: number;
}> {
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: buildEmotionSchema() as any,
    },
  });

  const prompt = buildPrompt();
  const startTime = Date.now();

  const result = await model.generateContent(`${prompt}\n\n텍스트: "${diaryText}"`);
  const latencyMs = Date.now() - startTime;

  const raw = result.response.text();
  const parsed = JSON.parse(raw);

  const emotions = resolveEmotionTies(parsed.emotions);
  const total = Object.values(emotions).reduce((s: number, v) => s + (v as number), 0);
  if (total !== 100) {
    const diff = 100 - total;
    const dominantKey = parsed.dominant || Object.entries(emotions).sort((a, b) => (b[1] as number) - (a[1] as number))[0][0];
    emotions[dominantKey as keyof typeof emotions] = (emotions[dominantKey as keyof typeof emotions] || 0) + diff;
  }

  const dominant = Object.entries(emotions).sort((a, b) => (b[1] as number) - (a[1] as number))[0][0];

  return { emotions: emotions as EmotionScores, dominant, latencyMs };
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
