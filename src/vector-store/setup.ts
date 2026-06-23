import { createClient } from '../config/database';

async function setup() {
  const db = createClient();
  await db.connect();

  console.log('🔧 pgvector 확장 활성화...');
  await db.query('CREATE EXTENSION IF NOT EXISTS vector');

  console.log('🔧 emotion_examples 테이블 생성...');
  await db.query(`
    CREATE TABLE IF NOT EXISTS emotion_examples (
      id SERIAL PRIMARY KEY,
      diary_text TEXT NOT NULL,
      emotion_label JSONB NOT NULL,
      dominant VARCHAR(20) NOT NULL,
      category VARCHAR(20) DEFAULT 'general',
      situation VARCHAR(50),
      source_type VARCHAR(10) DEFAULT 'diary',
      verified BOOLEAN DEFAULT true,
      embedding VECTOR(768)
    )
  `);

  console.log('🔧 컬럼 마이그레이션 (source_type, verified)...');
  await db.query(`
    ALTER TABLE emotion_examples ADD COLUMN IF NOT EXISTS source_type VARCHAR(10) DEFAULT 'diary'
  `);
  await db.query(`
    ALTER TABLE emotion_examples ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT true
  `);
  await db.query(`
    UPDATE emotion_examples SET source_type = 'diary' WHERE source_type IS NULL
  `);
  await db.query(`
    UPDATE emotion_examples SET verified = true WHERE verified IS NULL
  `);

  console.log('🔧 HNSW 인덱스 생성...');
  await db.query(`
    CREATE INDEX IF NOT EXISTS emotion_examples_embedding_idx
    ON emotion_examples
    USING hnsw (embedding vector_cosine_ops)
  `);

  console.log('✅ pgvector 세팅 완료');
  await db.end();
}

setup().catch((err) => {
  console.error('❌ 세팅 실패:', err);
  process.exit(1);
});
