import express from 'express';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
import { createClient } from './config/database';
import { classifyWithLLM } from './classifiers/llm-only.classifier';
import { classifyWithRAG } from './classifiers/rag.classifier';
import { classifyWithSegmentRAG } from './classifiers/segment-rag.classifier';
import { detectSourceType, resolveClassifyInput } from './utils/conversation-format';
import * as dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(express.json({ limit: '2mb' }));

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: {
      title: '감정 분류 RAG vs LLM 비교 API',
      version: '1.3.0',
      description:
        'LLM-only vs RAG+CRAG 비교. text 또는 messages(DIARY_BE JSON) 입력. 장문 chat은 /classify/segment-rag 권장 (규칙+LLM 분할, final 3점 미만 절사).',
    },
    components: {
      schemas: {
        ChatMessage: {
          type: 'object',
          required: ['role', 'content'],
          properties: {
            role: { type: 'string', enum: ['user', 'assistant'] },
            content: { type: 'string' },
            createdAt: { type: 'string', description: 'ISO 날짜 (있으면 오름차순 정렬)' },
          },
        },
        ClassifyRequest: {
          type: 'object',
          description: 'text 또는 messages 중 하나 필수. messages가 있으면 우선 사용.',
          properties: {
            text: {
              type: 'string',
              description: '분류할 일기/대화 텍스트',
              example: '오늘 면접 결과가 나왔는데 합격이었다. 진짜 꿈만 같다.',
            },
            messages: {
              type: 'array',
              description: 'DIARY_BE 메시지 배열 (user→A, assistant→Q)',
              items: { $ref: '#/components/schemas/ChatMessage' },
            },
          },
          example: {
            messages: [
              { role: 'user', content: '노래 되게 좋다.' },
              { role: 'assistant', content: '비트감이 확실하죠?' },
            ],
          },
        },
        EmotionResult: {
          type: 'object',
          properties: {
            emotions: { type: 'object' },
            dominant: { type: 'string' },
            latencyMs: { type: 'number' },
          },
        },
      },
    },
  },
  apis: [__filename],
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @openapi
 * /classify/llm-only:
 *   post:
 *     summary: LLM Only 감정 분류
 *     tags: [감정 분류]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClassifyRequest'
 *     responses:
 *       200:
 *         description: 분류 결과
 */
app.post('/classify/llm-only', async (req, res) => {
  try {
    const { text, inputSource } = resolveClassifyInput(req.body);
    const result = await classifyWithLLM(text);
    res.json({
      method: 'LLM Only',
      inputSource,
      formattedText: inputSource === 'messages' ? text : undefined,
      sourceType: detectSourceType(text),
      emotions: result.emotions,
      dominant: result.dominant,
      latencyMs: result.latencyMs,
    });
  } catch (err: any) {
    const status = err.message?.includes('필요') ? 400 : 500;
    res.status(status).json({ error: err.message });
  }
});

/**
 * @openapi
 * /classify/rag:
 *   post:
 *     summary: RAG + CRAG 감정 분류
 *     tags: [감정 분류]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClassifyRequest'
 *     responses:
 *       200:
 *         description: 분류 결과
 */
app.post('/classify/rag', async (req, res) => {
  try {
    const { text, inputSource } = resolveClassifyInput(req.body);
    const db = createClient();
    await db.connect();

    const result = await classifyWithRAG(db, text);
    await db.end();

    res.json({
      method: 'RAG + CRAG',
      inputSource,
      formattedText: inputSource === 'messages' ? text : undefined,
      sourceType: detectSourceType(text),
      emotions: result.emotions,
      dominant: result.dominant,
      latencyMs: result.latencyMs,
      cragApplied: result.cragApplied,
      ragExamples: result.ragExamples.map((ex) => ({
        text: ex.diary_text,
        dominant: ex.dominant,
        sourceType: ex.source_type,
        similarity: (ex.similarity * 100).toFixed(1) + '%',
      })),
    });
  } catch (err: any) {
    const status = err.message?.includes('필요') ? 400 : 500;
    res.status(status).json({ error: err.message });
  }
});

/**
 * @openapi
 * /classify/compare:
 *   post:
 *     summary: LLM Only vs RAG+CRAG 비교
 *     description: "text(한 줄) 또는 messages(DIARY_BE JSON) 입력. messages는 자동으로 A/Q 형식으로 변환."
 *     tags: [감정 분류]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClassifyRequest'
 *     responses:
 *       200:
 *         description: 두 방식의 비교 결과
 */
app.post('/classify/compare', async (req, res) => {
  try {
    const { text, inputSource } = resolveClassifyInput(req.body);
    const sourceType = detectSourceType(text);

    const db = createClient();
    await db.connect();

    const [llmResult, ragResult] = await Promise.all([
      classifyWithLLM(text),
      classifyWithRAG(db, text),
    ]);

    await db.end();

    const emotionKeys = Object.keys(llmResult.emotions);
    const comparison = emotionKeys.map((key) => ({
      emotion: key,
      llmOnly: (llmResult.emotions as any)[key],
      rag: (ragResult.emotions as any)[key],
      diff: (ragResult.emotions as any)[key] - (llmResult.emotions as any)[key],
    }));

    res.json({
      input: text,
      inputSource,
      sourceType,
      llmOnly: {
        dominant: llmResult.dominant,
        emotions: llmResult.emotions,
        latencyMs: llmResult.latencyMs,
      },
      rag: {
        dominant: ragResult.dominant,
        emotions: ragResult.emotions,
        latencyMs: ragResult.latencyMs,
        cragApplied: ragResult.cragApplied,
        ragExamples: ragResult.ragExamples.map((ex) => ({
          text: ex.diary_text.substring(0, 120) + (ex.diary_text.length > 120 ? '...' : ''),
          dominant: ex.dominant,
          sourceType: ex.source_type,
        })),
      },
      comparison,
      sameDominant: llmResult.dominant === ragResult.dominant,
    });
  } catch (err: any) {
    const status = err.message?.includes('필요') ? 400 : 500;
    res.status(status).json({ error: err.message });
  }
});

/**
 * @openapi
 * /classify/segment-rag:
 *   post:
 *     summary: Segment RAG 감정 분류 (장문 대화)
 *     description: "LLM+규칙 주제 분할 → 구간별 RAG+CRAG → user글자×salience 가중 합산 → final 3점 미만 절사."
 *     tags: [감정 분류]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClassifyRequest'
 *     responses:
 *       200:
 *         description: 구간별 분류 + 가중 합산 최종 결과
 */
app.post('/classify/segment-rag', async (req, res) => {
  try {
    const db = createClient();
    await db.connect();

    const result = await classifyWithSegmentRAG(db, {
      text: req.body.text,
      messages: req.body.messages,
    });

    await db.end();
    res.json(result);
  } catch (err: any) {
    const status = err.message?.includes('필요') ? 400 : 500;
    res.status(status).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3100;

app.listen(PORT, () => {
  console.log(`\n🚀 감정 분류 테스트 서버 실행 중`);
  console.log(`   Swagger UI: http://localhost:${PORT}/api-docs`);
  console.log(`   LLM Only:   POST http://localhost:${PORT}/classify/llm-only`);
  console.log(`   RAG+CRAG:   POST http://localhost:${PORT}/classify/rag`);
  console.log(`   비교:       POST http://localhost:${PORT}/classify/compare`);
  console.log(`   Segment:    POST http://localhost:${PORT}/classify/segment-rag\n`);
});
