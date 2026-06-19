import { Client } from 'pg';
import { getEmbedding } from '../embeddings/embed.service';

export interface SimilarExample {
  id: number;
  diary_text: string;
  emotion_label: Record<string, number>;
  dominant: string;
  similarity: number;
}

export async function findSimilarExamples(
  db: Client,
  diaryText: string,
  limit: number = 3,
): Promise<SimilarExample[]> {
  const embedding = await getEmbedding(diaryText);

  const result = await db.query(
    `SELECT id, diary_text, emotion_label, dominant,
            1 - (embedding <=> $1::vector) AS similarity
     FROM emotion_examples
     WHERE embedding IS NOT NULL
     ORDER BY embedding <=> $1::vector
     LIMIT $2`,
    [JSON.stringify(embedding), limit],
  );

  return result.rows;
}
