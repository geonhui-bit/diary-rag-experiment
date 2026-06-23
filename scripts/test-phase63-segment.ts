/**
 * Phase 6.3 smoke test — topic-anchor split + final prune
 * Usage: npm run server && npm run test:phase63
 */
export {};
const BASE = 'http://localhost:3100';

const tiredMessages = [
  { role: 'user', content: '오늘 하체했더니 너무 피곤하다', createdAt: '2026-06-18T10:39:13.407+09:00' },
  { role: 'assistant', content: '와, 오늘 하체 운동을 하셨군요!', createdAt: '2026-06-18T10:39:13.682+09:00' },
  { role: 'user', content: '아니 일하는 중인데', createdAt: '2026-06-18T10:44:15.256+09:00' },
  { role: 'assistant', content: '세상에, 하체 운동을 하고 나서 바로 일까지', createdAt: '2026-06-18T10:44:15.497+09:00' },
  { role: 'user', content: '일하느라 회사에 앉아잇는데 쉴 틈이 어딨어. 쉬는건 침대에 누워있어야 쉬는거지', createdAt: '2026-06-18T10:44:56.685+09:00' },
  { role: 'assistant', content: '맞아요, 역시 침대와 한 몸', createdAt: '2026-06-18T10:44:56.929+09:00' },
  { role: 'user', content: '맨날 퇴근하고 집가서 씻고 바로 누워버리는데?', createdAt: '2026-06-18T10:46:12.584+09:00' },
  { role: 'assistant', content: '역시 그게 최고의 루틴이죠!', createdAt: '2026-06-18T10:46:12.826+09:00' },
];

const recommendLoop = [
  { role: 'user', content: '주말에 할 거 추천 좀', createdAt: '2026-06-18T10:50:51.792+09:00' },
  { role: 'assistant', content: '넷플릭스나 유튜브', createdAt: '2026-06-18T10:50:53.944+09:00' },
  { role: 'user', content: '일산 근처에서 할거 추천', createdAt: '2026-06-18T10:57:13.443+09:00' },
  { role: 'assistant', content: '아람누리 도서관', createdAt: '2026-06-18T10:57:15.828+09:00' },
  { role: 'user', content: '다른거 추천', createdAt: '2026-06-18T11:08:17.421+09:00' },
  { role: 'assistant', content: '킨텍스 쪽 현대백화점', createdAt: '2026-06-18T11:08:17.667+09:00' },
  { role: 'user', content: '다른거', createdAt: '2026-06-18T11:09:42.571+09:00' },
  { role: 'assistant', content: '고양꽃전시관', createdAt: '2026-06-18T11:09:45.324+09:00' },
];

const frustration = [
  { role: 'user', content: '다 재미없다~', createdAt: '2026-06-18T11:13:53.933+09:00' },
  { role: 'assistant', content: '추천이 마음에 안 드셨군요', createdAt: '2026-06-18T11:13:54.174+09:00' },
  { role: 'user', content: '다 마음에 안든다~', createdAt: '2026-06-18T11:18:02.537+09:00' },
  { role: 'assistant', content: '영 시원치 않으셨군요', createdAt: '2026-06-18T11:18:02.777+09:00' },
  { role: 'user', content: '다 쓰레기야~', createdAt: '2026-06-18T11:30:48.608+09:00' },
  { role: 'assistant', content: '완전 쓰레기라니', createdAt: '2026-06-18T11:30:48.857+09:00' },
];

const combined = [...tiredMessages, ...recommendLoop, ...frustration];

function countNonZero(emotions: Record<string, number>): number {
  return Object.values(emotions).filter((v) => v > 0).length;
}

async function postSegment(label: string, messages: object[]) {
  const res = await fetch(`${BASE}/classify/segment-rag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  const data = (await res.json()) as any;
  if (data.error) {
    console.log(`\n[${label}] ERROR:`, data.error);
    return;
  }
  const nz = countNonZero(data.final?.emotions ?? {});
  console.log(`\n=== ${label} ===`);
  console.log(
    'segments:',
    data.segmentCount,
    '| final:',
    data.final.dominant,
    data.final.emotions,
    `| nonZero: ${nz}`,
  );
  for (const s of data.segments ?? []) {
    console.log(
      `  [${s.index}] ${s.summary} | sal ${s.salience} | w ${s.weightShare} | dom ${s.dominant}`,
    );
  }
}

async function main() {
  console.log('Phase 6.3 — expect segmentCount >= 3 on combined');
  await postSegment('피곤 8턴', tiredMessages);
  await postSegment('추천+짜증 합본', combined);
}

main().catch(console.error);
