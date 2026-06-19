import { Client } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

export function createClient(): Client {
  return new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5433', 10),
    database: process.env.DB_NAME || 'emotion_test',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'test1234',
  });
}

export const EMOTION_LIST = [
  '기쁨', '설렘', '뿌듯함', '평온', '놀람',
  '슬픔', '우울', '외로움', '화남', '억울함',
] as const;

export type EmotionKey = typeof EMOTION_LIST[number];
export type EmotionScores = Record<EmotionKey, number>;
