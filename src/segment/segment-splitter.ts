import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { ChatMessage } from '../utils/conversation-format';
import { applySalienceFloor } from '../utils/salience-boost';
import { mergeWithMandatorySplits } from './topic-anchors';
import { ConversationSegment, MAX_SEGMENTS, MIN_MESSAGES_FOR_SPLIT } from './segment-types';
import * as dotenv from 'dotenv';

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export { ConversationSegment, MIN_MESSAGES_FOR_SPLIT, MAX_SEGMENTS } from './segment-types';

function sortMessages(messages: ChatMessage[]): ChatMessage[] {
  return [...messages].sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    return 0;
  });
}

function buildSegmentSchema() {
  return {
    type: SchemaType.OBJECT,
    properties: {
      segments: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            messageIndices: {
              type: SchemaType.ARRAY,
              items: { type: SchemaType.INTEGER },
            },
            summary: { type: SchemaType.STRING },
            salience: { type: SchemaType.NUMBER },
          },
          required: ['messageIndices', 'summary', 'salience'],
        },
      },
    },
    required: ['segments'],
  };
}

function formatIndexedMessages(messages: ChatMessage[]): string {
  return messages
    .map((m, i) => `[${i}] ${m.role}: ${m.content?.trim() ?? ''}`)
    .join('\n');
}

function buildSplitPrompt(messages: ChatMessage[]): string {
  return `
<role>당신은 대화를 감정·화제 단위로 나누는 AI입니다.</role>

<task>
아래 인덱스가 붙은 대화를 **감정 또는 화제가 바뀌는 지점**에서 2~${MAX_SEGMENTS}개 구간으로 나누십시오.
각 구간은 연속된 messageIndices만 포함해야 합니다. 모든 인덱스(0~${messages.length - 1})가 정확히 한 번씩 배정되어야 합니다.
</task>

<rules>
  <rule>감정 단어·ㅠㅠ·"서운해" 등 직접 표현: salience **0.7~1.0**.</rule>
  <rule>추천·제안을 반복 거절("다른거", "마음에 안 들어", "재미없다", "쓰레기" 등): salience **0.5~0.7** (정보 질문보다 높게).</rule>
  <rule>순수 정보 질문(날씨, 날짜, "뭐 있는데" 등)만 있는 구간: salience **0~0.2**.</rule>
  <rule>피곤·일상 루틴·가벼운 잡담: salience **0.3~0.5**.</rule>
  <rule>**주제가 바뀌면 반드시 분할**하십시오. 예: 피곤/일하는 중 ↔ 주말·추천 요청.</rule>
  <rule>user가 "할 거 추천", "추천", "어디가", "뭐 있는데" 등 **새 활동·장소 주제**를 시작하면 **새 구간**으로 나누십시오.</rule>
  <rule>피곤·운동 ↔ 주말/추천 ↔ "다른거" 반복 ↔ "재미없다/쓰레기"는 **각각 별도 구간**(3~4개)으로 나누십시오.</rule>
  <rule>장문(20턴 이상)이면 **최소 3개 구간**을 목표로 하십시오. 2개만 나누지 마십시오.</rule>
  <rule>1~2턴만 있는 구간은 만들지 말고 **이전 구간에 합치십시오**.</rule>
  <rule>summary는 한 줄 한국어로 (예: "추천 거절 → 짜증").</rule>
</rules>

<conversation>
${formatIndexedMessages(messages)}
</conversation>`;
}

function validateAndNormalizeSegments(
  raw: ConversationSegment[],
  messageCount: number,
): ConversationSegment[] {
  const used = new Set<number>();
  const valid: ConversationSegment[] = [];

  for (const seg of raw) {
    const indices = [...new Set(seg.messageIndices)]
      .filter((i) => i >= 0 && i < messageCount && !used.has(i))
      .sort((a, b) => a - b);

    if (indices.length === 0) continue;

    for (const i of indices) used.add(i);

    valid.push({
      messageIndices: indices,
      summary: seg.summary?.trim() || '대화 구간',
      salience: Math.min(1, Math.max(0, Number(seg.salience) || 0.3)),
    });
  }

  const missing: number[] = [];
  for (let i = 0; i < messageCount; i++) {
    if (!used.has(i)) missing.push(i);
  }

  if (missing.length > 0) {
    if (valid.length === 0) {
      valid.push({
        messageIndices: Array.from({ length: messageCount }, (_, i) => i),
        summary: '전체 대화',
        salience: 0.3,
      });
    } else {
      const last = valid[valid.length - 1];
      last.messageIndices = [...last.messageIndices, ...missing].sort((a, b) => a - b);
    }
  }

  return valid.slice(0, MAX_SEGMENTS);
}

function singleSegment(messageCount: number): ConversationSegment[] {
  return [
    {
      messageIndices: Array.from({ length: messageCount }, (_, i) => i),
      summary: '전체 대화',
      salience: 0.3,
    },
  ];
}

export async function splitConversationByTopic(
  messages: ChatMessage[],
): Promise<{ sortedMessages: ChatMessage[]; segments: ConversationSegment[] }> {
  const sorted = sortMessages(messages);

  if (sorted.length < MIN_MESSAGES_FOR_SPLIT) {
    return { sortedMessages: sorted, segments: singleSegment(sorted.length) };
  }

  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: buildSegmentSchema() as any,
      temperature: 0.2,
    },
  });

  const result = await model.generateContent(buildSplitPrompt(sorted));
  const parsed = JSON.parse(result.response.text()) as { segments: ConversationSegment[] };
  let segments = validateAndNormalizeSegments(parsed.segments ?? [], sorted.length);
  segments = mergeWithMandatorySplits(segments, sorted);

  segments = segments.map((seg) => {
    const msgs = seg.messageIndices.map((i) => sorted[i]).filter(Boolean);
    const salience = applySalienceFloor(seg, msgs);
    return { ...seg, salience };
  });

  return { sortedMessages: sorted, segments };
}

export function extractSegmentMessages(
  sortedMessages: ChatMessage[],
  indices: number[],
): ChatMessage[] {
  return indices.map((i) => sortedMessages[i]).filter(Boolean);
}
