import { Client } from 'pg';
import { getEmbedding } from '../embeddings/embed.service';
import { detectSourceType } from '../utils/conversation-format';

export interface SimilarExample {
  id: number;
  diary_text: string;
  emotion_label: Record<string, number>;
  dominant: string;
  similarity: number;
  source_type?: string;
}

export type SourceTypeFilter = 'diary' | 'chat' | 'auto';

async function queryBySourceType(
  db: Client,
  embedding: number[],
  sourceType: 'diary' | 'chat',
  limit: number,
): Promise<SimilarExample[]> {
  const result = await db.query(
    `SELECT id, diary_text, emotion_label, dominant, source_type,
            1 - (embedding <=> $1::vector) AS similarity
     FROM emotion_examples
     WHERE embedding IS NOT NULL
       AND verified = true
       AND source_type = $2
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    [JSON.stringify(embedding), sourceType, limit],
  );

  return result.rows;
}

export async function findSimilarExamples(
  db: Client,
  diaryText: string,
  limit: number = 3,
  sourceType: SourceTypeFilter = 'auto',
): Promise<SimilarExample[]> {
  const embedding = await getEmbedding(diaryText);
  const resolved = sourceType === 'auto' ? detectSourceType(diaryText) : sourceType;

  let results = await queryBySourceType(db, embedding, resolved, limit);

  if (results.length === 0 && resolved === 'chat') {
    results = await queryBySourceType(db, embedding, 'diary', limit);
  }

  return results;
}
