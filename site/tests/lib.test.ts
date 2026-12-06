import { describe, expect, it, vi } from 'vitest';
import { initials } from '../src/lib/avatar';
import { clip, count, fitTitle, money, ordinal, premium, scriptJson, share, shortMajor, shortSchool, topShare } from '../src/lib/format';
import { cached } from '../src/lib/load';
import { checklistLeft, compareIds, deadlinesIcs, loadSaved, type SavedItem } from '../src/lib/saved';
import { readStored, writeStored } from '../src/lib/storage';
import { niceTicks, quantileDensity, swarm } from '../src/lib/scale';

describe('format', () => {
  it('formats money in full and compact', () => {
    expect(money(105665)).toBe('$105,665');
    expect(money(105665, true)).toBe('$106K');
    expect(money(1_250_000, true)).toBe('$1.3M');
    expect(money(null)).toBe('Not reported');
  });
  it('builds ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 92, 100].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '92nd', '100th']);
  });
  it('never shows Top 0%', () => {
    expect(topShare(1, 1200)).toBe('Top 1%');
    expect(topShare(24, 299)).toBe('Top 9%');
  });
  it('formats shares and premiums', () => {
    expect(share(0.1666)).toBe('17%');
    expect(premium(120, 100)).toBe('+20%');
    expect(premium(90, 100)).toBe('-10%');
    expect(premium(90, null)).toBe('');
  });
});

describe('fitTitle', () => {
  it('keeps the descriptor only when it fits', () => {
    expect(fitTitle('MIT', ' earnings by major', ' earnings')).toBe('MIT earnings by major');
    expect(fitTitle('A'.repeat(50), ' earnings by major', ' earnings')).toBe(`${'A'.repeat(50)} earnings`);
    expect(fitTitle('A'.repeat(70), ' earnings by major', '')).toBe('A'.repeat(70));
  });
});

describe('clip', () => {
  it('keeps short text, drops trailing sentences, then cuts at a word', () => {
    expect(clip('Short.', 20)).toBe('Short.');
    expect(clip('Ranked among U.S. colleges. More detail here.', 30)).toBe('Ranked among U.S. colleges.');
    expect(clip('Mount St. Mary graduates earn $50,000. More detail here.', 45)).toBe('Mount St. Mary graduates earn $50,000.');
    expect(clip('First sentence here. Second one.', 25)).toBe('First sentence here.');
    expect(clip('One very long sentence without any break at all', 20)).toBe('One very long…');
    expect(clip('One very long sentence without any break at all', 20).length).toBeLessThanOrEqual(20);
  });
});

describe('scale', () => {
  it('makes round ticks', () => {
    expect(niceTicks(34000, 272000, 5)).toEqual([50000, 100000, 150000, 200000, 250000]);
  });
  it('stacks dots that share a column and keeps loners on the line', () => {
    const ys = swarm([0, 0, 0, 100], 3, 100);
    expect(ys[0]).toBe(0);
    expect(ys[1]).toBe(-7);
    expect(ys[2]).toBe(7);
    expect(ys[3]).toBe(0);
  });
  it('compresses tall stacks', () => {
    const ys = swarm(Array(41).fill(0), 3, 35);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(35);
  });
});

describe('names', () => {
  it('builds college initials without filler words', () => {
    expect(initials('Massachusetts Institute of Technology')).toBe('MIT');
    expect(initials('Boston College')).toBe('BC');
    expect(initials('University of California-Berkeley')).toBe('UCB');
    expect(initials('Juilliard')).toBe('JU');
  });
  it('shortens long major names', () => {
    expect(shortMajor('Biology, General')).toBe('Biology');
    expect(shortMajor('Business Administration, Management and Operations')).toBe('Business Administration');
    expect(shortMajor('Accounting and Related Services')).toBe('Accounting');
  });
  it('shortens college names to the ones people use', () => {
    expect(shortSchool('University of California-Los Angeles')).toBe('UCLA');
    expect(shortSchool('University of California-Berkeley')).toBe('UC Berkeley');
    expect(shortSchool('University of Southern California')).toBe('USC');
    expect(shortSchool('The University of Texas at Austin')).toBe('UT Austin');
    expect(shortSchool('Columbia University in the City of New York')).toBe('Columbia University');
    expect(shortSchool('University of Michigan-Ann Arbor')).toBe('Michigan');
    expect(shortSchool('Pennsylvania State University-Main Campus')).toBe('Penn State');
    expect(shortSchool('Harvard University')).toBe('Harvard University');
  });
});

describe('saved list', () => {
  const item = (kind: SavedItem['kind'], schoolId?: number): SavedItem => ({
    key: `${kind}:${schoolId}`,
    kind,
    name: '',
    sub: '',
    url: '/',
    schoolId,
  });
  it('compares saved colleges first, then colleges of saved programs, once each', () => {
    const items = [item('program', 3), item('school', 1), item('major'), item('program', 1), item('school', 2)];
    expect(compareIds(items)).toEqual([1, 2, 3]);
  });
  it('stops at four colleges', () => {
    expect(compareIds([1, 2, 3, 4, 5].map((id) => item('school', id)))).toHaveLength(4);
  });
});

describe('quantile density', () => {
  const q = Array.from({ length: 21 }, (_, i) => 40000 + i * 2000);
  const grid = Array.from({ length: 101 }, (_, i) => 30000 + i * 600);
  it('is zero outside the data and peaks inside it', () => {
    const d = quantileDensity(q, grid, 1000);
    expect(d[0]).toBe(0);
    expect(d[100]).toBe(0);
    expect(Math.max(...d)).toBeGreaterThan(0);
  });
  it('integrates to about one', () => {
    const d = quantileDensity(q, grid, 1000);
    expect(d.reduce((sum, v) => sum + v * 600, 0)).toBeCloseTo(1, 1);
  });
});

describe('scriptJson', () => {
  it('cannot close the script element it sits in', () => {
    const out = scriptJson({ name: 'A </script><script>alert(1)</script>' });
    expect(out).not.toContain('</script');
    expect(JSON.parse(out)).toEqual({ name: 'A </script><script>alert(1)</script>' });
  });
});

describe('cached', () => {
  it('shares one request per key and retries after a failure', async () => {
    let calls = 0;
    const load = cached(async (key: string) => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return key.toUpperCase();
    });
    await expect(load('a')).rejects.toThrow('offline');
    await expect(load('a')).resolves.toBe('A');
    await expect(load('a')).resolves.toBe('A');
    expect(calls).toBe(2);
  });
});

describe('storage', () => {
  it('reads nothing and writes nothing when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    });
    expect(readStored('k')).toBeNull();
    expect(() => writeStored('k', 'v')).not.toThrow();
    expect(loadSaved()).toEqual([]);
    vi.unstubAllGlobals();
  });
  it('drops saved entries that are malformed or point off the site', () => {
    const good = { key: 'school:1', kind: 'school', name: 'A', sub: '', url: '/schools/a-1/' };
    const stored = JSON.stringify([good, { ...good, url: 'javascript:alert(1)' }, { ...good, url: '//evil.example/' }, { key: 2 }, null]);
    vi.stubGlobal('localStorage', { getItem: () => stored });
    expect(loadSaved()).toEqual([good]);
    vi.unstubAllGlobals();
  });
});

describe('fit and cost for the reader', () => {
  it('labels reach, target and likely from SAT and admission rate', async () => {
    const { fit } = await import('../src/lib/fit');
    expect(fit(1550, 1500, 0.05)).toBe('reach'); // very selective: a reach for everyone
    expect(fit(1300, 1400, 0.5)).toBe('reach');
    expect(fit(1420, 1400, 0.4)).toBe('target');
    expect(fit(1450, 1400, 0.6)).toBe('likely');
    expect(fit(1500, 1380, 0.3)).toBe('likely');
    expect(fit(null, 1400, 0.4)).toBeNull();
  });
  it('adds out-of-state tuition only at public colleges in another state', async () => {
    const { outOfStateExtra } = await import('../src/lib/fit');
    const umich = { state: 'MI', control: 'public', tuitionIn: 17000, tuitionOut: 57000 };
    expect(outOfStateExtra('MA', umich)).toBe(40000);
    expect(outOfStateExtra('MI', umich)).toBe(0);
    expect(outOfStateExtra('', umich)).toBe(0);
    expect(outOfStateExtra('MA', { ...umich, control: 'private' })).toBe(0);
  });
  it('estimates the monthly payment on the standard 10-year plan', async () => {
    const { monthlyPayment } = await import('../src/lib/fit');
    expect(monthlyPayment(40000)).toBeCloseTo(454.18, 1);
    expect(monthlyPayment(0)).toBe(0);
  });
  it("finds the reader's major under its near-identical code", async () => {
    const { majorProgram, siblingId } = await import('../src/lib/fit');
    expect(siblingId('1107')).toBe('1101');
    expect(siblingId('1107-5')).toBe('1101-5');
    expect(siblingId('2601')).toBeNull();
    const programs = [
      { c: '1101', e: [1, 2, 3, 4] },
      { c: '2601', e: [null, null, null, null] },
    ];
    expect(majorProgram(programs, '1107')?.c).toBe('1101');
    expect(majorProgram(programs, '2601')).toBeUndefined();
  });
  it('reads back only valid profile values', async () => {
    const { loadProfile } = await import('../src/lib/prefs');
    const store: Record<string, string> = {
      'income-bracket': '2',
      'home-state': 'MA',
      'intended-major': '{"id":"1107","name":"Computer Science"}',
      'sat-score': '1450',
    };
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null });
    expect(loadProfile()).toEqual({ income: 2, state: 'MA', major: { id: '1107', name: 'Computer Science' }, sat: 1450 });
    Object.assign(store, { 'income-bracket': '9', 'home-state': 'Massachusetts', 'intended-major': '{"id":"x"}', 'sat-score': '2400' });
    expect(loadProfile()).toEqual({ income: -1, state: '', major: null, sat: null });
    vi.unstubAllGlobals();
  });
});

describe('checklistLeft', () => {
  const base = { key: 'school:1', kind: 'school' as const, name: 'A', sub: '', url: '/a/' };
  it('lists the steps left once the checklist is started', () => {
    expect(checklistLeft(base)).toBeNull();
    expect(checklistLeft({ ...base, done: ['essays', 'recs', 'scores', 'transcript'] })).toBe('Still to do: FAFSA, CSS Profile');
    expect(checklistLeft({ ...base, done: ['essays', 'recs', 'scores', 'transcript', 'fafsa', 'css'] })).toBe('Checklist done');
  });
});

describe('deadlinesIcs', () => {
  it('lists upcoming deadlines still in progress as all-day events', () => {
    const base = { kind: 'school' as const, sub: '', url: '/schools/a/' };
    const items: SavedItem[] = [
      { ...base, key: 'school:1', name: 'Smith, Jones; College', due: '2099-01-05', status: 'applying' },
      { ...base, key: 'school:2', name: 'Applied Already', due: '2099-01-06', status: 'applied' },
      { ...base, key: 'school:3', name: 'Past Due', due: '2000-01-01' },
      { ...base, key: 'school:4', name: 'No Date' },
    ];
    const ics = deadlinesIcs(items, 'https://example.org', new Date('2026-12-05T12:00:00Z'));
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('DTSTART;VALUE=DATE:20990105');
    expect(ics).toContain('SUMMARY:Application due: Smith\\, Jones\\; College');
    expect(ics).toContain('URL:https://example.org/schools/a/');
    expect(ics).toContain('UID:school-1-20990105@example.org');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});

describe('count', () => {
  it('uses the singular for one', () => {
    expect(count(1, 'college')).toBe('1 college');
    expect(count(2442, 'college')).toBe('2,442 colleges');
    expect(count(0, 'ranking')).toBe('0 rankings');
  });
});

describe('account sync', () => {
  it('keeps local entries first and adds the account entries this browser lacks', async () => {
    const { mergeSaved } = await import('../src/lib/account');
    const item = (key: string) => ({ key, kind: 'school' as const, name: key, sub: '', url: `/schools/${key}/` });
    expect(mergeSaved([item('a'), item('b')], [item('b'), item('c')]).map((i) => i.key)).toEqual(['a', 'b', 'c']);
  });
  it('keeps the newest edit of an entry from either side', async () => {
    const { mergeSaved } = await import('../src/lib/account');
    const item = { key: 'school:1', kind: 'school' as const, name: 'A', sub: '', url: '/schools/a-1/' };
    const local = { ...item, status: 'considering' as const, at: 1 };
    const remote = { ...item, status: 'admitted' as const, at: 2 };
    expect(mergeSaved([local], [remote])[0].status).toBe('admitted');
    expect(mergeSaved([{ ...local, at: 3 }], [remote])[0].status).toBe('considering');
  });
  it('drops saved notes with values the board does not know', async () => {
    const { loadSaved } = await import('../src/lib/saved');
    const good = { key: 'school:1', kind: 'school', name: 'A', sub: '', url: '/schools/a-1/', status: 'applied', offer: 21000, note: 'Visit in May' };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify([good, { ...good, key: 'school:2', status: 'maybe' }]) });
    expect(loadSaved()).toEqual([good]);
    vi.unstubAllGlobals();
  });
});

describe('consent', () => {
  it('defaults to analytics on and ads off, and honors Global Privacy Control', async () => {
    const { loadConsent } = await import('../src/lib/consent');
    vi.stubGlobal('localStorage', { getItem: () => null });
    vi.stubGlobal('navigator', {});
    expect(loadConsent()).toEqual({ analytics: true, ads: false, decided: false });
    vi.stubGlobal('navigator', { globalPrivacyControl: true });
    expect(loadConsent().analytics).toBe(false);
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ analytics: false, ads: true }) });
    expect(loadConsent()).toEqual({ analytics: false, ads: true, decided: true });
    vi.unstubAllGlobals();
  });
});
