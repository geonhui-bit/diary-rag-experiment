import { ChatMessage } from '../utils/conversation-format';
import { ConversationSegment } from './segment-types';

/** user 발화 기준 주제 전환 — 필수 분할 지점(메시지 인덱스) */
export function detectMandatorySplitPoints(messages: ChatMessage[]): number[] {
  const splits: number[] = [];
  let seenTired = false;
  let seenRecommend = false;
  let lastSplitPhase = '';

  for (let i = 0; i < messages.length; i++) {
    const role = messages[i].role?.toLowerCase();
    if (role !== 'user') continue;

    const text = messages[i].content?.trim() ?? '';
    if (!text) continue;

    const isTired = /피곤|하체|운동|일하는\s*중|침대|누워|퇴근/.test(text);
    const isWeekend = /주말|금요일|집에서|쉬/.test(text);
    const isRecommend =
      /추천|할\s*거|어디\s*가|어디가|뭐\s*있|일산|근처/.test(text) && !/재미없|쓰레기/.test(text);
    const isRejectionLoop = /다른\s*거|다른거|마음에\s*안|안\s*들/.test(text);
    const isFrustrationPeak = /재미없|쓰레기|개\s*빡|짜/.test(text);

    if (isTired) seenTired = true;

    if (seenTired && (isWeekend || isRecommend) && lastSplitPhase !== 'weekend_recommend') {
      splits.push(i);
      lastSplitPhase = 'weekend_recommend';
      if (isRecommend) seenRecommend = true;
      continue;
    }

    if ((seenRecommend || isRejectionLoop) && isRejectionLoop && lastSplitPhase !== 'rejection') {
      splits.push(i);
      lastSplitPhase = 'rejection';
      continue;
    }

    if (isFrustrationPeak && lastSplitPhase !== 'frustration') {
      splits.push(i);
      lastSplitPhase = 'frustration';
    }
  }

  return [...new Set(splits)].sort((a, b) => a - b);
}

function inferSummary(messages: ChatMessage[]): string {
  const userText = messages
    .filter((m) => m.role?.toLowerCase() === 'user')
    .map((m) => m.content ?? '')
    .join(' ');

  if (/쓰레기|재미없/.test(userText)) return '추천 불만 → 짜증 폭발';
  if (/다른\s*거|마음에\s*안/.test(userText)) return '추천 반복 거절';
  if (/추천|할\s*거|주말/.test(userText)) return '주말·장소 추천 요청';
  if (/피곤|하체|일하는|침대/.test(userText)) return '피곤·일상 루틴';
  return '대화 구간';
}

function inferSalience(messages: ChatMessage[]): number {
  const userText = messages
    .filter((m) => m.role?.toLowerCase() === 'user')
    .map((m) => m.content ?? '')
    .join(' ');

  if (/쓰레기|재미없|서운/.test(userText)) return 0.75;
  if (/다른\s*거|마음에\s*안/.test(userText)) return 0.6;
  if (/추천|할\s*거/.test(userText)) return 0.35;
  if (/피곤|하체/.test(userText)) return 0.4;
  return 0.3;
}

/** 필수 분할 지점으로 구간 재구성 (1~2턴 구간은 이전에 병합) */
export function buildSegmentsFromSplitPoints(
  messageCount: number,
  splitAt: number[],
  sortedMessages: ChatMessage[],
): ConversationSegment[] {
  const starts = [0, ...splitAt.filter((p) => p > 0 && p < messageCount)];
  const uniqueStarts = starts.filter((p, idx) => idx === 0 || p !== starts[idx - 1]);

  const raw: ConversationSegment[] = [];

  for (let s = 0; s < uniqueStarts.length; s++) {
    const start = uniqueStarts[s];
    const end =
      s + 1 < uniqueStarts.length ? uniqueStarts[s + 1] - 1 : messageCount - 1;
    if (start > end) continue;

    const indices: number[] = [];
    for (let i = start; i <= end; i++) indices.push(i);

    const msgs = indices.map((i) => sortedMessages[i]).filter(Boolean);
    raw.push({
      messageIndices: indices,
      summary: inferSummary(msgs),
      salience: inferSalience(msgs),
    });
  }

  if (raw.length === 0) {
    return [
      {
        messageIndices: Array.from({ length: messageCount }, (_, i) => i),
        summary: '전체 대화',
        salience: 0.3,
      },
    ];
  }

  // 1~2 메시지 구간은 이전 구간에 병합 (마지막 구간 제외 시 다음에 병합)
  const merged: ConversationSegment[] = [];
  for (const seg of raw) {
    if (seg.messageIndices.length <= 2 && merged.length > 0) {
      const prev = merged[merged.length - 1];
      prev.messageIndices = [...prev.messageIndices, ...seg.messageIndices].sort(
        (a, b) => a - b,
      );
      const msgs = prev.messageIndices.map((i) => sortedMessages[i]).filter(Boolean);
      prev.summary = inferSummary(msgs);
      prev.salience = Math.max(prev.salience, seg.salience);
    } else {
      merged.push({ ...seg, messageIndices: [...seg.messageIndices] });
    }
  }

  return merged;
}

/** LLM 분할 vs 규칙 분할 — 더 세분화된 쪽 채택 */
export function mergeWithMandatorySplits(
  llmSegments: ConversationSegment[],
  sortedMessages: ChatMessage[],
): ConversationSegment[] {
  const mandatory = detectMandatorySplitPoints(sortedMessages);
  if (mandatory.length === 0) return llmSegments;

  const ruleSegments = buildSegmentsFromSplitPoints(
    sortedMessages.length,
    mandatory,
    sortedMessages,
  );

  if (ruleSegments.length > llmSegments.length) {
    return ruleSegments;
  }

  // LLM이 더 많이 나눴지만 필수 지점을 놓친 경우: 필수 지점 주입
  const mandatorySet = new Set(mandatory);
  const covered = new Set<number>();
  for (const seg of llmSegments) {
    for (const i of seg.messageIndices) covered.add(i);
  }

  let missedMandatory = false;
  for (const m of mandatorySet) {
    if (!covered.has(m)) {
      missedMandatory = true;
      break;
    }
  }

  if (missedMandatory) {
    return ruleSegments;
  }

  return llmSegments;
}
