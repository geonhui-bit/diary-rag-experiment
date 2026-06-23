import { ChatMessage } from './conversation-format';
import { ConversationSegment } from '../segment/segment-types';

/** 반복 거절·불만 user 발화 시 salience 하한 */
export const REJECTION_SALIENCE_FLOOR = 0.55;

const REJECTION_PATTERNS = [
  /다른\s*거/i,
  /마음에\s*안/i,
  /재미없/i,
  /쓰레기/i,
  /별로/i,
  /안\s*들/i,
  /ㄴㄴ/,
  /싫/i,
  /그니까\s*어디/i,
];

export function userTextHasRejectionSignal(userText: string): boolean {
  const t = userText.trim();
  if (!t) return false;
  return REJECTION_PATTERNS.some((p) => p.test(t));
}

export function collectUserText(messages: ChatMessage[]): string {
  return messages
    .filter((m) => m.role?.toLowerCase() === 'user')
    .map((m) => m.content?.trim() ?? '')
    .filter(Boolean)
    .join('\n');
}

/** LLM salience + user 패턴 기반 하한 적용 */
export function applySalienceFloor(
  segment: ConversationSegment,
  segmentMessages: ChatMessage[],
): number {
  let salience = Math.min(1, Math.max(0, segment.salience));
  const userText = collectUserText(segmentMessages);
  if (userTextHasRejectionSignal(userText)) {
    salience = Math.max(salience, REJECTION_SALIENCE_FLOOR);
  }
  return salience;
}
