import * as dotenv from 'dotenv';

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = 'gemini-embedding-001';
const OUTPUT_DIMENSIONALITY = 768;
const BASE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:embedContent`;

async function callEmbedAPI(text: string): Promise<number[]> {
  const res = await fetch(`${BASE_URL}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${MODEL}`,
      content: { parts: [{ text }] },
      outputDimensionality: OUTPUT_DIMENSIONALITY,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Embedding API error ${res.status}: ${err}`);
  }

  const data = (await res.json()) as { embedding: { values: number[] } };
  return data.embedding.values;
}

export async function getEmbedding(text: string): Promise<number[]> {
  return callEmbedAPI(text);
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const allEmbeddings: number[][] = [];

  for (let i = 0; i < texts.length; i++) {
    const embedding = await callEmbedAPI(texts[i]);
    allEmbeddings.push(embedding);

    if ((i + 1) % 20 === 0) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  return allEmbeddings;
}
