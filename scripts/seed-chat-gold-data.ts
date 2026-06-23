import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '../src/config/database';
import { getEmbeddings } from '../src/embeddings/embed.service';
import { ChatMessage, formatMessagesToAQ } from '../src/utils/conversation-format';

interface ChatGoldEntry {
  id: number;
  messages?: ChatMessage[];
  text?: string;
  emotions: Record<string, number>;
  dominant: string;
  category?: string;
  situation?: string;
  verified?: boolean;
}

async function seed() {
  const filePath = path.join(__dirname, '../data/chat-gold-dataset.json');
  if (!fs.existsSync(filePath)) {
    console.error(`❌ 파일 없음: ${filePath}`);
    process.exit(1);
  }

  const entries: ChatGoldEntry[] = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  if (entries.length === 0) {
    console.log('ℹ️  chat-gold-dataset.json이 비어 있습니다. 항목 추가 후 다시 실행하세요.');
    process.exit(0);
  }

  const texts = entries.map((e) => {
    if (e.text?.trim()) return e.text.trim();
    if (e.messages?.length) return formatMessagesToAQ(e.messages);
    throw new Error(`id ${e.id}: text 또는 messages가 필요합니다`);
  });

  console.log(`📦 chat 골드 ${entries.length}건 로드 완료`);

  const db = createClient();
  await db.connect();

  await db.query("DELETE FROM emotion_examples WHERE source_type = 'chat'");
  console.log('🗑️  기존 chat 데이터 삭제');

  console.log('🔄 임베딩 생성 중...');
  const embeddings = await getEmbeddings(texts);
  console.log(`✅ ${embeddings.length}건 임베딩 완료`);

  console.log('💾 DB 저장 중...');
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const verified = entry.verified !== false;

    await db.query(
      `INSERT INTO emotion_examples (diary_text, emotion_label, dominant, category, situation, source_type, verified, embedding)
       VALUES ($1, $2, $3, $4, $5, 'chat', $6, $7)`,
      [
        texts[i],
        JSON.stringify(entry.emotions),
        entry.dominant,
        entry.category || 'chat',
        entry.situation || null,
        verified,
        JSON.stringify(embeddings[i]),
      ],
    );
  }

  console.log(`✅ chat ${entries.length}건 저장 완료`);
  await db.end();
}

seed().catch((err) => {
  console.error('❌ chat 시딩 실패:', err);
  process.exit(1);
});
