import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '../src/config/database';
import { getEmbeddings } from '../src/embeddings/embed.service';

interface GoldEntry {
  id: number;
  text: string;
  emotions: Record<string, number>;
  dominant: string;
  category: string;
  situation?: string;
}

async function seed() {
  const dataDir = path.join(__dirname, '../data');
  const files = ['gold-dataset.json'];
  let allEntries: GoldEntry[] = [];

  for (const file of files) {
    const filePath = path.join(dataDir, file);
    if (!fs.existsSync(filePath)) {
      console.error(`❌ 파일 없음: ${filePath}`);
      process.exit(1);
    }
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    allEntries = allEntries.concat(data);
  }

  console.log(`📦 총 ${allEntries.length}건 로드 완료`);

  const db = createClient();
  await db.connect();

  await db.query("DELETE FROM emotion_examples WHERE source_type = 'diary'");
  console.log('🗑️  기존 diary 데이터 삭제');

  const texts = allEntries.map((e) => e.text);
  console.log('🔄 임베딩 생성 중...');
  const embeddings = await getEmbeddings(texts);
  console.log(`✅ ${embeddings.length}건 임베딩 완료`);

  console.log('💾 DB 저장 중...');
  for (let i = 0; i < allEntries.length; i++) {
    const entry = allEntries[i];
    await db.query(
      `INSERT INTO emotion_examples (diary_text, emotion_label, dominant, category, situation, source_type, verified, embedding)
       VALUES ($1, $2, $3, $4, $5, 'diary', true, $6)`,
      [
        entry.text,
        JSON.stringify(entry.emotions),
        entry.dominant,
        entry.category,
        entry.situation || null,
        JSON.stringify(embeddings[i]),
      ],
    );

    if ((i + 1) % 20 === 0) {
      console.log(`  ${i + 1}/${allEntries.length}건 저장 완료`);
    }
  }

  console.log(`✅ 전체 ${allEntries.length}건 저장 완료`);
  await db.end();
}

seed().catch((err) => {
  console.error('❌ 시딩 실패:', err);
  process.exit(1);
});
