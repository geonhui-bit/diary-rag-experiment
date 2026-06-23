export interface ConversationSegment {
  messageIndices: number[];
  summary: string;
  salience: number;
}

export const MIN_MESSAGES_FOR_SPLIT = 6;
export const MAX_SEGMENTS = 8;
