import * as fs from 'fs';
import * as path from 'path';
import { EvaluationMetrics } from './evaluate';

export interface ComparisonReport {
  timestamp: string;
  totalSamples: number;
  runs: number;
  llmOnly: EvaluationMetrics;
  rag: EvaluationMetrics;
  improvement: {
    dominantMatch: string;
    top3Match: string;
    similarPairAccuracy: string;
    consistencyStdDev: string;
    avgLatencyMs: string;
  };
  verdict: string;
}

export function generateReport(
  llmMetrics: EvaluationMetrics,
  ragMetrics: EvaluationMetrics,
  runs: number,
): ComparisonReport {
  const diff = (rag: number, llm: number) => {
    const d = rag - llm;
    return d > 0 ? `+${d.toFixed(1)}%` : `${d.toFixed(1)}%`;
  };

  const latencyDiff = ragMetrics.avgLatencyMs - llmMetrics.avgLatencyMs;
  const latencyStr = latencyDiff > 0 ? `+${latencyDiff.toFixed(0)}ms (RAG 느림)` : `${latencyDiff.toFixed(0)}ms (RAG 빠름)`;

  const stdDevDiff = ragMetrics.consistencyStdDev - llmMetrics.consistencyStdDev;
  const stdDevStr = stdDevDiff < 0
    ? `${stdDevDiff.toFixed(2)} (RAG 더 일관적)`
    : `+${stdDevDiff.toFixed(2)} (LLM 더 일관적)`;

  const dominantImprovement = ragMetrics.dominantMatch - llmMetrics.dominantMatch;
  const similarImprovement = ragMetrics.similarPairAccuracy - llmMetrics.similarPairAccuracy;

  let verdict: string;
  if (dominantImprovement >= 10 && similarImprovement >= 20) {
    verdict = '✅ RAG 도입 강력 추천: 대표감정 일치율과 유사감정 변별력 모두 유의미하게 개선됨';
  } else if (dominantImprovement >= 5 || similarImprovement >= 10) {
    verdict = '🟡 RAG 도입 권장: 부분적 개선 확인. 프로덕션 적용 전 추가 검증 권장';
  } else {
    verdict = '🔴 RAG 효과 미미: 현재 수준에서는 Structured Output + 프롬프트 최적화로 충분할 수 있음';
  }

  const report: ComparisonReport = {
    timestamp: new Date().toISOString(),
    totalSamples: llmMetrics.totalSamples,
    runs,
    llmOnly: llmMetrics,
    rag: ragMetrics,
    improvement: {
      dominantMatch: diff(ragMetrics.dominantMatch, llmMetrics.dominantMatch),
      top3Match: diff(ragMetrics.top3Match, llmMetrics.top3Match),
      similarPairAccuracy: ragMetrics.similarPairAccuracy >= 0 && llmMetrics.similarPairAccuracy >= 0
        ? diff(ragMetrics.similarPairAccuracy, llmMetrics.similarPairAccuracy)
        : 'N/A',
      consistencyStdDev: stdDevStr,
      avgLatencyMs: latencyStr,
    },
    verdict,
  };

  return report;
}

export function printReport(report: ComparisonReport): void {
  console.log('\n' + '='.repeat(70));
  console.log('    감정 분류 RAG vs LLM 비교 실험 결과');
  console.log('='.repeat(70));
  console.log(`실험 시각: ${report.timestamp}`);
  console.log(`테스트 샘플: ${report.totalSamples}건 × ${report.runs}회 반복`);
  console.log('-'.repeat(70));

  const pad = (s: string, n: number) => s.padEnd(n);

  console.log(`\n${pad('지표', 25)} ${pad('LLM Only', 15)} ${pad('RAG+CRAG', 15)} ${pad('차이', 15)}`);
  console.log('-'.repeat(70));
  console.log(`${pad('구조 정확도', 25)} ${pad(report.llmOnly.structureAccuracy.toFixed(1) + '%', 15)} ${pad(report.rag.structureAccuracy.toFixed(1) + '%', 15)}`);
  console.log(`${pad('합계 정확도', 25)} ${pad(report.llmOnly.sumAccuracy.toFixed(1) + '%', 15)} ${pad(report.rag.sumAccuracy.toFixed(1) + '%', 15)}`);
  console.log(`${pad('대표감정 일치율', 25)} ${pad(report.llmOnly.dominantMatch.toFixed(1) + '%', 15)} ${pad(report.rag.dominantMatch.toFixed(1) + '%', 15)} ${pad(report.improvement.dominantMatch, 15)}`);
  console.log(`${pad('Top-3 일치율', 25)} ${pad(report.llmOnly.top3Match.toFixed(1) + '%', 15)} ${pad(report.rag.top3Match.toFixed(1) + '%', 15)} ${pad(report.improvement.top3Match, 15)}`);

  if (report.llmOnly.similarPairAccuracy >= 0) {
    console.log(`${pad('유사감정 변별력', 25)} ${pad(report.llmOnly.similarPairAccuracy.toFixed(1) + '%', 15)} ${pad(report.rag.similarPairAccuracy.toFixed(1) + '%', 15)} ${pad(report.improvement.similarPairAccuracy, 15)}`);
  }

  console.log(`${pad('일관성 (표준편차)', 25)} ${pad(report.llmOnly.consistencyStdDev.toFixed(2), 15)} ${pad(report.rag.consistencyStdDev.toFixed(2), 15)} ${pad(report.improvement.consistencyStdDev, 15)}`);
  console.log(`${pad('평균 레이턴시', 25)} ${pad(report.llmOnly.avgLatencyMs.toFixed(0) + 'ms', 15)} ${pad(report.rag.avgLatencyMs.toFixed(0) + 'ms', 15)} ${pad(report.improvement.avgLatencyMs, 15)}`);

  console.log('\n' + '-'.repeat(70));
  console.log(`결론: ${report.verdict}`);
  console.log('='.repeat(70));
}

export function saveReport(report: ComparisonReport): void {
  const dir = path.join(__dirname, '../../data/results');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, 'comparison-report.json');
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`\n📄 리포트 저장: ${filePath}`);
}
