/**
 * Where one person stands this month: among everyone, in their team and at
 * their company, plus how that team and company compare with the others.
 */
const TOP = 10;
export const METRICS = ['steps', 'calories'];

/** Highest first; equal scores share a rank and the next one is skipped. */
export function rankRows(rows) {
  const sorted = [...rows].sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)));
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row.score !== sorted[i - 1].score) rank = i + 1;
    return { ...row, rank };
  });
}

/** The top rows, then the caller's neighbourhood if they're further down. */
function board(rows, mineId, label) {
  const ranked = rankRows(rows);
  const at = ranked.findIndex((r) => r.id === mineId);
  const shown = ranked.filter((_, i) => i < TOP || (at >= TOP && Math.abs(i - at) <= 1));
  const mine = at >= 0 && ranked[at].score > 0 ? ranked[at] : null;
  const next = mine ? ranked.slice(0, at).reverse().find((r) => r.score > mine.score) : null;
  return {
    rank: mine?.rank ?? null,
    of: ranked.length,
    score: at >= 0 ? ranked[at].score : 0,
    ahead: next ? { name: label(next), gap: next.score - mine.score } : null,
    rows: shown.map((r) => ({ rank: r.rank, name: label(r), score: r.score, me: r.id === mineId })),
  };
}

/** "Mutale Mwansa" -> "Mutale M." Strangers don't need the full name. */
export function shortName(name) {
  const [first, ...rest] = String(name ?? '').trim().split(/\s+/);
  if (!first || first.includes('@')) return 'A runner';
  return rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first;
}

/**
 * `snapshot`: { totals: Map(uid -> { steps, calories }), teams, companies,
 * names: Map(uid -> display name) }, with memberIds on each team and company.
 */
export function buildRanks(uid, snapshot, metric = 'steps') {
  const { totals, teams, companies, names } = snapshot;
  const scoreOf = (id) => totals.get(id)?.[metric] ?? 0;
  const person = (id) => ({ id, score: scoreOf(id) });
  const fullName = (r) => {
    const name = names.get(r.id);
    return name && !name.includes('@') ? name : 'A runner';
  };
  const sum = (ids) => ids.reduce((n, id) => n + scoreOf(id), 0);

  const active = [...totals.keys()].filter((id) => scoreOf(id) > 0);
  const everyone = board(active.map(person), uid, (r) => shortName(names.get(r.id)));

  const team = teams.find((t) => t.memberIds.includes(uid));
  const company = companies.find((c) => c.memberIds.includes(uid));
  const teamBoard = board(teams.map((t) => ({ id: t.id, name: t.name, score: sum(t.memberIds) })), team?.id, (r) => r.name);
  const companyBoard = board(
    companies.map((c) => ({
      id: c.id,
      name: c.name,
      // Average, so a big company doesn't win by size alone.
      score: c.memberIds.length ? Math.round(sum(c.memberIds) / c.memberIds.length) : 0,
    })),
    company?.id,
    (r) => r.name,
  );

  return {
    everyone,
    team: team ? { name: team.name, ...board(team.memberIds.map(person), uid, fullName) } : null,
    company: company ? { name: company.name, ...board(company.memberIds.map(person), uid, fullName) } : null,
    teams: teamBoard,
    companies: companyBoard,
  };
}

/** Reads everything `buildRanks` needs for the month containing `now`. */
export async function loadSnapshot(db, now = new Date()) {
  const month = now.toISOString().slice(0, 7);
  const [logs, teamDocs, companyDocs] = await Promise.all([
    db.collection('dailyActivityLogs')
      .where('date', '>=', `${month}-01`)
      .where('date', '<=', `${month}-31`)
      .select('userId', 'steps', 'calories')
      .get(),
    db.collection('teams').where('isActive', '==', true).get(),
    db.collection('companies').where('isActive', '==', true).get(),
  ]);

  const totals = new Map();
  for (const doc of logs.docs) {
    const { userId, steps, calories } = doc.data();
    if (!userId) continue;
    const t = totals.get(userId) ?? { steps: 0, calories: 0 };
    t.steps += Number(steps) || 0;
    t.calories += Number(calories) || 0;
    totals.set(userId, t);
  }
  const group = (doc) => ({
    id: doc.id,
    name: String(doc.data().name ?? ''),
    memberIds: Array.isArray(doc.data().memberIds) ? doc.data().memberIds : [],
  });
  const teams = teamDocs.docs.map(group);
  const companies = companyDocs.docs.map(group);

  const ids = [...new Set([...totals.keys(), ...[...teams, ...companies].flatMap((g) => g.memberIds)])];
  const names = new Map();
  for (let i = 0; i < ids.length; i += 300) {
    const refs = ids.slice(i, i + 300).map((id) => db.collection('users').doc(id));
    const docs = await db.getAll(...refs, { fieldMask: ['displayName'] });
    for (const d of docs) if (d.exists) names.set(d.id, String(d.data().displayName ?? ''));
  }
  return { month, totals, teams, companies, names };
}
