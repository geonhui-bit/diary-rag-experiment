export interface ChatMessage {
  role: string;
  content: string;
  createdAt?: string;
}

const CHAT_LENGTH_THRESHOLD = 300;

/** DIARY_BE messages → A:/Q: 한 줄 문자열 */
export function formatMessagesToAQ(messages: ChatMessage[]): string {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('messages 배열이 비어 있습니다');
  }

  const sorted = [...messages].sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    return 0;
  });

  const parts: string[] = [];
  for (const msg of sorted) {
    const role = msg.role?.toLowerCase();
    const content = msg.content?.trim();
    if (!content) continue;

    if (role === 'user') {
      parts.push(`A:${content}`);
    } else if (role === 'assistant') {
      parts.push(`Q:${content}`);
    }
  }

  if (parts.length === 0) {
    throw new Error('user/assistant role 메시지가 없습니다');
  }

  return parts.join('/');
}

export function detectSourceType(text: string): 'diary' | 'chat' {
  if (/A:|Q:/.test(text) || text.length > CHAT_LENGTH_THRESHOLD) {
    return 'chat';
  }
  return 'diary';
}

export function resolveClassifyInput(body: {
  text?: string;
  messages?: ChatMessage[];
}): { text: string; inputSource: 'text' | 'messages' } {
  if (body.messages && Array.isArray(body.messages) && body.messages.length > 0) {
    return {
      text: formatMessagesToAQ(body.messages),
      inputSource: 'messages',
    };
  }

  if (body.text && typeof body.text === 'string' && body.text.trim()) {
    return {
      text: body.text.trim(),
      inputSource: 'text',
    };
  }

  throw new Error('text 또는 messages 중 하나가 필요합니다');
}
