import { assert, assertEquals } from 'jsr:@std/assert@1';
import { collapseSpelledLetters, isFollowUpCandidate, mentionsFlipIdentity, planLookup, isFlipChannelResult } from './rex-web-query.ts';

// Flip's Rex-lane lines, Dec 31 2026 (ET), from bridge_notes.
const profile = { body: 'Rex can you look up YouTube and look at my profile over', created_at: '2026-12-31T18:55:47.458Z' };
const l1 = { body: 'Rex would you look up Lord Mr flip Mouse on YouTube', created_at: '2026-12-31T18:56:16.186Z' };
const over = { body: 'over', created_at: '2026-12-31T18:56:20.064Z' };
const l2 = { body: 'spelling on that Rex is l o r d m r f l i p m o s over', created_at: '2026-12-31T18:56:45.392Z' };
const l3 = { body: 'Lordmrflipmos', created_at: '2026-12-31T18:57:07.350Z' };
const l4 = { body: 'would you be able to look up that video over', created_at: '2026-12-31T18:57:31.275Z' };
const newestFirst = (...rows: { body: string; created_at: string }[]) => rows.slice().reverse();

Deno.test('four YouTube lines produce the corrected channel query', () => {
  const cases: [typeof l1, ReturnType<typeof newestFirst>, boolean][] = [
    [l1, newestFirst(profile), false],
    [l2, newestFirst(profile, l1, over), true],
    [l3, newestFirst(profile, l1, over, l2), true],
    [l4, newestFirst(profile, l1, over, l2, l3), true],
  ];
  for (const [line, prior, followUp] of cases) {
    const plan = planLookup(line.body, line.created_at, prior);
    console.log(line.created_at.slice(11, 19) + 'Z  ' + JSON.stringify(line.body) + '  ->  ' + JSON.stringify(plan.query) + (plan.followUp ? '  (follow-up)' : ''));
    assert(plan.run, line.body);
    assertEquals(plan.query, 'LordMrFlipMOS YouTube', line.body);
    assertEquals(plan.followUp, followUp, line.body);
    assert(plan.selfLookup, line.body);
  }
  const p = planLookup(profile.body, profile.created_at, []);
  console.log('18:55:47Z  ' + JSON.stringify(profile.body) + '  ->  ' + JSON.stringify(p.query));
  assertEquals(p.query, 'LordMrFlipMOS YouTube');
});

Deno.test('spelled letters collapse', () => {
  assertEquals(collapseSpelledLetters('l o r d m r f l i p m o s'), 'lordmrflipmos');
  assertEquals(collapseSpelledLetters('L-O-R-D'), 'LORD');
  assertEquals(collapseSpelledLetters('plan a b test'), 'plan a b test');
});

Deno.test('Flip identity aliases, spacing and case', () => {
  for (const s of ['Flip Mos', 'flipmos', 'FLIP MOS', 'Flip Moss', "Flip Moss's", 'Lord Mister Flip Mos', 'Lord Mr Flip Mouse', 'lord mr flip moss', 'Lordmrflipmos']) {
    assert(mentionsFlipIdentity(s), s);
  }
  assert(!mentionsFlipIdentity('the weather'));
});

Deno.test('follow-ups need a recent earlier lookup', () => {
  assert(!planLookup('Lordmrflipmos', '2026-12-31T19:30:00Z', []).run);
  assert(!planLookup('Lordmrflipmos', '2026-12-31T19:10:00Z', [l1]).run);
  assert(!planLookup('returns', '2026-12-31T18:56:50Z', []).run);
  const w = planLookup('what is the weather today over', '2026-12-31T18:56:50Z', [l1]);
  assert(w.run && !w.followUp);
  assertEquals(w.query, 'what is the weather today');
  assert(!isFollowUpCandidate('thanks'));
  assert(isFollowUpCandidate('try again'));
});

Deno.test('channel result detection', () => {
  assert(isFlipChannelResult('https://www.youtube.com/@LordMrFlipMOS'));
  assert(isFlipChannelResult('https://youtube.com/@lordmrflipmos/videos'));
  assert(!isFlipChannelResult('https://www.youtube.com/@mrflip2603'));
});
