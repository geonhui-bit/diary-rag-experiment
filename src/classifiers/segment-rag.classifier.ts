import { Client } from 'pg';
import { classifyWithRAG } from './rag.classifier';
import {
  ConversationSegment,
  extractSegmentMessages,
  splitConversationByTopic,
} from '../segment/segment-splitter';
import {
  ChatMessage,
  formatMessagesToAQ,
  detectSourceType,
} from '../utils/conversation-format';
import {
  aggregateEmotionScores,
  applyResolutionDiscount,
  capSegmentWeights,
  computeSegmentWeight,
  countUserChars,
  getDominant,
  pruneEmotionScores,
  WeightedSegmentScore,
} from '../utils/emotion-aggregate';
import { applySalienceFloor } from '../utils/salience-boost';
import { EmotionScores } from '../config/database';

export interface SegmentClassificationResult {
  index: number;
  summary: string;
  salience: number;
  messageCount: number;
  userCharCount: number;
  weight: number;
  weightShare: string;
  formattedText: string;
  dominant: string;
  emotions: EmotionScores;
  latencyMs: number;
  cragApplied: boolean;
  ragExamples: Array<{
    text: string;
    dominant: string;
    sourceType: string;
  }>;
}

export interface SegmentRAGResult {
  method: 'Segment RAG';
  inputSource: 'text' | 'messages';
  sourceType: 'diary' | 'chat';
  segmentCount: number;
  splitSkipped: boolean;
  final: {
    dominant: string;
    emotions: EmotionScores;
  };
  segments: SegmentClassificationResult[];
  latencyMs: number;
}

function userTextFromMessages(messages: ChatMessage[]): string {
  return messages
    .filter((m) => m.role?.toLowerCase() === 'user')
    .map((m) => m.content?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
}

export async function classifyWithSegmentRAG(
  db: Client,
  options: { text?: string; messages?: ChatMessage[] },
): Promise<SegmentRAGResult> {
  const startTime = Date.now();
  let inputSource: 'text' | 'messages' = 'text';
  let sortedMessages: ChatMessage[] = [];
  let segments: ConversationSegment[] = [];
  let splitSkipped = false;

  if (options.messages && options.messages.length > 0) {
    inputSource = 'messages';
    const split = await splitConversationByTopic(options.messages);
    sortedMessages = split.sortedMessages;
    segments = split.segments;
    splitSkipped = sortedMessages.length < 6;
  } else if (options.text?.trim()) {
    const text = options.text.trim();
    const ragResult = await classifyWithRAG(db, text);
    const latencyMs = Date.now() - startTime;

    return {
      method: 'Segment RAG',
      inputSource: 'text',
      sourceType: detectSourceType(text),
      segmentCount: 1,
      splitSkipped: true,
      final: {
        dominant: ragResult.dominant,
        emotions: ragResult.emotions,
      },
      segments: [
        {
          index: 0,
          summary: '전체 텍스트 (분할 생략)',
          salience: 0.3,
          messageCount: 0,
          userCharCount: text.length,
          weight: computeSegmentWeight(text.length, 0.3),
          weightShare: '100%',
          formattedText: text,
          dominant: ragResult.dominant,
          emotions: ragResult.emotions,
          latencyMs: ragResult.latencyMs,
          cragApplied: ragResult.cragApplied,
          ragExamples: ragResult.ragExamples.map((ex) => ({
            text:
              ex.diary_text.substring(0, 120) + (ex.diary_text.length > 120 ? '...' : ''),
            dominant: ex.dominant,
            sourceType: ex.source_type ?? 'chat',
          })),
        },
      ],
      latencyMs,
    };
  } else {
    throw new Error('text 또는 messages 중 하나가 필요합니다');
  }

  const segmentResults: SegmentClassificationResult[] = [];
  const weightedScores: WeightedSegmentScore[] = [];
  let totalWeight = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const segMessages = extractSegmentMessages(sortedMessages, seg.messageIndices);
    const salience = applySalienceFloor(seg, segMessages);
    const formattedText = formatMessagesToAQ(segMessages);
    const userCharCount = countUserChars(userTextFromMessages(segMessages));
    const weight = computeSegmentWeight(userCharCount, salience);
    totalWeight += weight;

    const ragResult = await classifyWithRAG(db, formattedText);

    weightedScores.push({ emotions: ragResult.emotions, weight });

    segmentResults.push({
      index: i,
      summary: seg.summary,
      salience,
      messageCount: segMessages.length,
      userCharCount,
      weight,
      weightShare: '0%',
      formattedText,
      dominant: ragResult.dominant,
      emotions: ragResult.emotions,
      latencyMs: ragResult.latencyMs,
      cragApplied: ragResult.cragApplied,
      ragExamples: ragResult.ragExamples.map((ex) => ({
        text: ex.diary_text.substring(0, 120) + (ex.diary_text.length > 120 ? '...' : ''),
        dominant: ex.dominant,
        sourceType: ex.source_type ?? 'chat',
      })),
    });
  }

  const discountedEmotions = applyResolutionDiscount(
    weightedScores.map((s) => s.emotions),
  );
  weightedScores.forEach((s, i) => {
    s.emotions = discountedEmotions[i];
  });

  const cappedWeights = capSegmentWeights(weightedScores.map((s) => s.weight));
  weightedScores.forEach((s, i) => {
    s.weight = cappedWeights[i];
  });
  segmentResults.forEach((seg, i) => {
    seg.weight = cappedWeights[i];
  });

  totalWeight = cappedWeights.reduce((s, w) => s + w, 0);
  for (const seg of segmentResults) {
    seg.weightShare =
      totalWeight > 0 ? ((seg.weight / totalWeight) * 100).toFixed(1) + '%' : '0%';
  }

  const mergedEmotions = aggregateEmotionScores(weightedScores);
  const finalEmotions = pruneEmotionScores(mergedEmotions);
  const finalDominant = getDominant(finalEmotions);

  const fullText = formatMessagesToAQ(sortedMessages);

  return {
    method: 'Segment RAG',
    inputSource,
    sourceType: detectSourceType(fullText),
    segmentCount: segments.length,
    splitSkipped,
    final: {
      dominant: finalDominant,
      emotions: finalEmotions,
    },
    segments: segmentResults,
    latencyMs: Date.now() - startTime,
  };
}
