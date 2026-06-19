import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '../src/config/database';
import { classifyWithLLM } from '../src/classifiers/llm-only.classifier';
import { classifyWithRAG } from '../src/classifiers/rag.classifier';
import {
  GoldEntry,
  ClassificationResult,
  evaluateAll,
  evaluateConsistency,
} from '../src/evaluation/evaluate';
import { generateReport, printReport, saveReport } from '../src/evaluation/report';

const RUNS = 3;
const DELAY_BETWEEN_CALLS_MS = 500;

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function loadGoldDataset(): Promise<GoldEntry[]> {
  const filePath = path.join(__dirname, '../data/gold-dataset.json');
  if (!fs.existsSync(filePath)) {
    throw new Error(`골드 데이터셋 없음: ${filePath}\nnpm run seed 를 먼저 실행하세요.`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

async function runLLMOnly(
  entries: GoldEntry[],
  runIndex: number,
): Promise<ClassificationResult[]> {
  const results: ClassificationResult[] = [];

  for (let i = 0; i < entries.length; i++) {
    try {
      const result = await classifyWithLLM(entries[i].text);
      results.push({
        text: entries[i].text,
        emotions: result.emotions,
        dominant: result.dominant,
        latencyMs: result.latencyMs,
      });
    } catch (err: any) {
      console.error(`  ❌ LLM Only [${runIndex + 1}] #${i + 1} 실패: ${err.message}`);
      results.push({
        text: entries[i].text,
        emotions: { 기쁨: 0, 설렘: 0, 뿌듯함: 0, 평온: 100, 놀람: 0, 슬픔: 0, 우울: 0, 외로움: 0, 화남: 0, 억울함: 0 } as any,
        dominant: '평온',
        latencyMs: 0,
      });
    }

    if ((i + 1) % 10 === 0) {
      console.log(`  LLM Only [Run ${runIndex + 1}] ${i + 1}/${entries.length} 완료`);
    }
    await sleep(DELAY_BETWEEN_CALLS_MS);
  }

  return results;
}

async function runRAG(
  entries: GoldEntry[],
  runIndex: number,
): Promise<ClassificationResult[]> {
  const db = createClient();
  await db.connect();

  const results: ClassificationResult[] = [];

  for (let i = 0; i < entries.length; i++) {
    try {
      const result = await classifyWithRAG(db, entries[i].text);
      results.push({
        text: entries[i].text,
        emotions: result.emotions,
        dominant: result.dominant,
        latencyMs: result.latencyMs,
      });

      if (result.cragApplied) {
        console.log(`  🔄 CRAG 보정 적용: #${i + 1} "${entries[i].text.substring(0, 30)}..."`);
      }
    } catch (err: any) {
      console.error(`  ❌ RAG [${runIndex + 1}] #${i + 1} 실패: ${err.message}`);
      results.push({
        text: entries[i].text,
        emotions: { 기쁨: 0, 설렘: 0, 뿌듯함: 0, 평온: 100, 놀람: 0, 슬픔: 0, 우울: 0, 외로움: 0, 화남: 0, 억울함: 0 } as any,
        dominant: '평온',
        latencyMs: 0,
      });
    }

    if ((i + 1) % 10 === 0) {
      console.log(`  RAG+CRAG [Run ${runIndex + 1}] ${i + 1}/${entries.length} 완료`);
    }
    await sleep(DELAY_BETWEEN_CALLS_MS);
  }

  await db.end();
  return results;
}

async function main() {
  console.log('🚀 감정 분류 RAG vs LLM 비교 실험 시작\n');

  const goldEntries = await loadGoldDataset();
  console.log(`📦 골드 데이터셋: ${goldEntries.length}건`);
  console.log(`🔁 반복 횟수: ${RUNS}회`);
  console.log(`📊 총 API 호출 예상: ${goldEntries.length * RUNS * 2}회\n`);

  const llmAllRuns: ClassificationResult[][] = [];
  const ragAllRuns: ClassificationResult[][] = [];

  for (let run = 0; run < RUNS; run++) {
    console.log(`\n${'─'.repeat(50)}`);
    console.log(`  Run ${run + 1}/${RUNS}`);
    console.log(`${'─'.repeat(50)}`);

    console.log('\n📝 그룹 A: LLM Only 실행 중...');
    const llmResults = await runLLMOnly(goldEntries, run);
    llmAllRuns.push(llmResults);

    const resultsDir = path.join(__dirname, '../data/results');
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    fs.writeFileSync(
      path.join(resultsDir, `llm-only-run${run + 1}.json`),
      JSON.stringify(llmResults, null, 2),
      'utf-8',
    );

    console.log('\n📝 그룹 B: RAG+CRAG 실행 중...');
    const ragResults = await runRAG(goldEntries, run);
    ragAllRuns.push(ragResults);

    fs.writeFileSync(
      path.join(resultsDir, `rag-run${run + 1}.json`),
      JSON.stringify(ragResults, null, 2),
      'utf-8',
    );
  }

  console.log('\n\n📊 평가 중...');

  const llmBestRun = llmAllRuns[0];
  const ragBestRun = ragAllRuns[0];

  const llmMetrics = evaluateAll(goldEntries, llmBestRun);
  const ragMetrics = evaluateAll(goldEntries, ragBestRun);

  llmMetrics.consistencyStdDev = evaluateConsistency(llmAllRuns);
  ragMetrics.consistencyStdDev = evaluateConsistency(ragAllRuns);

  const report = generateReport(llmMetrics, ragMetrics, RUNS);
  printReport(report);
  saveReport(report);

  console.log('\n✅ 실험 완료!');
}

main().catch((err) => {
  console.error('❌ 실험 실패:', err);
  process.exit(1);
});
