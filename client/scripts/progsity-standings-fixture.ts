// Usage (from the repository root): FIXTURE_PORT=55451 bun client/scripts/progsity-standings-fixture.ts
// Then: cd client && npm run build && SERVER_URL=http://127.0.0.1:55451 npx next start -H 127.0.0.1 -p 55453
// In-memory stand-in for server/src/routes/savedStandingsRoute.ts, for loopback browser QA only.
// It mirrors the route's request/response shapes and the combined-universities algorithm.
const PORT = Number(process.env.FIXTURE_PORT || 55451);

type Key = string;
const standings = new Map<Key, { provider: string; slug: string; data: any; savedAt: string }>();
const contests = new Map<Key, { provider: string; slug: string; title: string; startsAt: string | null; durationMinutes: number; savedAt: string; published: boolean; registrationFee: number }>();
const aliases = new Map<string, string>(); // alias -> canonical
const blacklist = new Set<string>();
let listSavedAt: string | null = null;
const key = (p: string, s: string) => `${p}\u0000${s}`;
const clone = (v: any) => JSON.parse(JSON.stringify(v));

function applyAliases(data: any) {
  const map = new Map([...aliases].map(([a, c]) => [a.trim().toLowerCase(), c]));
  const mapRow = (row: any) => {
    if (row.institution && map.has(row.institution.trim().toLowerCase())) row.institution = map.get(row.institution.trim().toLowerCase());
    (row.skippedTeams || []).forEach(mapRow);
  };
  (data?.standings || []).forEach(mapRow);
}

function combined() {
  const map = new Map([...aliases].map(([a, c]) => [a.trim().toLowerCase(), c]));
  const contestsList: any[] = [];
  const universityMap = new Map<string, any>();
  for (const s of standings.values()) {
    const c = contests.get(key(s.provider, s.slug));
    if (!c?.published) continue;
    const contestKey = `${s.provider}-${s.slug}`;
    contestsList.push({ provider: s.provider, slug: s.slug, title: s.data.contest?.title || s.slug });
    const uni = new Map<string, { score: number; penalty: number; teams: number }>();
    for (const team of s.data.standings || []) {
      let inst = team.institution || 'Unknown';
      if (map.has(inst.trim().toLowerCase())) inst = map.get(inst.trim().toLowerCase())!;
      if (!uni.has(inst)) uni.set(inst, { score: 0, penalty: 0, teams: 0 });
      const st = uni.get(inst)!;
      st.score += team.score || 0; st.penalty += team.penalty || 0; st.teams += 1;
      for (const skip of team.skippedTeams || []) { st.score += skip.score || 0; st.penalty += skip.penalty || 0; st.teams += 1; }
    }
    [...uni.entries()].map(([uniName, st]) => ({ uniName, ...st }))
      .sort((a, b) => b.score - a.score || a.penalty - b.penalty)
      .forEach((u, idx) => {
        if (!universityMap.has(u.uniName)) universityMap.set(u.uniName, { university: u.uniName, totalScore: 0, totalPenalty: 0, totalTeams: 0, performances: {} });
        const o = universityMap.get(u.uniName);
        o.totalScore += u.score; o.totalPenalty += u.penalty; o.totalTeams += u.teams;
        o.performances[contestKey] = { rank: idx + 1, score: u.score, penalty: u.penalty, teams: u.teams };
      });
  }
  const universities = [...universityMap.values()].sort((a, b) => b.totalScore - a.totalScore || a.totalPenalty - b.totalPenalty);
  return { success: true, contests: contestsList, universities };
}

const json = (body: any, status = 200) => Response.json(body, { status });

Bun.serve({
  port: PORT,
  hostname: '127.0.0.1',
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/saved-standings/, '') || '/';
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    // QA-only inspection endpoint
    if (path === '/__state') return json({ standings: [...standings.values()].map(s => ({ provider: s.provider, slug: s.slug, savedAt: s.savedAt, title: s.data.contest?.title, rows: s.data.standings?.length })), contests: [...contests.values()] });
    if (path === '/__seed' && req.method === 'POST') {
      const now = new Date().toISOString();
      standings.set(key(body.provider, body.slug), { provider: body.provider, slug: body.slug, data: body.data, savedAt: body.savedAt || now });
      const c = body.data.contest;
      contests.set(key(body.provider, body.slug), { provider: body.provider, slug: body.slug, title: c.title, startsAt: c.startsAt, durationMinutes: c.durationMinutes, savedAt: now, published: !!body.published, registrationFee: body.registrationFee || 0 });
      return json({ success: true });
    }
    if (path === '/list-status') return json({ success: true, saved: !!listSavedAt, savedAt: listSavedAt });
    if (path === '/all') return json({ success: true, contests: [...contests.values()].map(c => ({ ...c, isSaved: standings.has(key(c.provider, c.slug)) })) });
    if (path === '/' && req.method === 'GET') {
      const s = standings.get(key(url.searchParams.get('provider') || '', url.searchParams.get('slug') || ''));
      if (!s) return json({ success: true, saved: false });
      const data = clone(s.data);
      const c = contests.get(key(s.provider, s.slug));
      if (data.contest) data.contest.registrationFee = c?.registrationFee || 0;
      applyAliases(data);
      return json({ success: true, saved: true, data, savedAt: s.savedAt });
    }
    if (path === '/save') {
      const { provider, slug, data } = body;
      if (!provider || !slug || !data?.contest) return json({ error: 'Missing required fields' }, 400);
      const now = new Date().toISOString();
      standings.set(key(provider, slug), { provider, slug, data: clone(data), savedAt: now });
      const old = contests.get(key(provider, slug));
      contests.set(key(provider, slug), { provider, slug, title: data.contest.title, startsAt: data.contest.startsAt, durationMinutes: parseInt(data.contest.durationMinutes, 10) || 0, savedAt: now, published: old?.published || false, registrationFee: old?.registrationFee || 0 });
      return json({ success: true, message: 'Standings and contest saved successfully' });
    }
    if (path === '/delete') { standings.delete(key(body.provider, body.slug)); contests.delete(key(body.provider, body.slug)); return json({ success: true }); }
    if (path === '/published') return json({ success: true, contests: [...contests.values()].filter(c => c.published) });
    if (path === '/toggle-publish') {
      const c = contests.get(key(body.provider, body.slug));
      if (!c) return json({ error: 'Contest not found' }, 404);
      c.published = !c.published;
      return json({ success: true, published: c.published });
    }
    if (path === '/update-registration-fee') { const c = contests.get(key(body.provider, body.slug)); if (c) c.registrationFee = Number(body.registrationFee) || 0; return json({ success: true }); }
    if (path === '/combined-universities') return json(combined());
    if (path === '/aliases') return json({ success: true, aliases: [...aliases].map(([aliasName, canonicalName]) => ({ aliasName, canonicalName })) });
    if (path === '/blacklist') return json({ success: true, blacklist: [...blacklist] });
    if (path === '/blacklist/add') { blacklist.add(String(body.teamName).trim()); return json({ success: true }); }
    if (path === '/aliases/merge') { aliases.set(String(body.aliasName).trim(), String(body.canonicalName).trim()); return json({ success: true }); }
    if (path === '/raw-universities' || path === '/raw-teams') return json({ success: true, universities: [], teams: [] });
    return json({ error: 'Not found in fixture' }, 404);
  },
});
console.log(`saved-standings fixture listening on http://127.0.0.1:${PORT}`);
