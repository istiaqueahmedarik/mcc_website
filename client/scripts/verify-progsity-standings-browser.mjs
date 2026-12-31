// Loopback browser QA for issue #112. Next runs against the in-memory saved-standings fixture;
// Progsity imports use the real public Progsity API. Writes screenshots and results.json to OUT.
// Start client/scripts/progsity-standings-fixture.mjs and `next start` first (see that file), then:
//   PLAYWRIGHT_MODULE=file:///path/to/playwright-core/index.mjs FORMS_QA_CHROME=/path/to/chrome OUT=/tmp/progsity-qa \
//     node client/scripts/verify-progsity-standings-browser.mjs
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const APP = process.env.APP_URL || 'http://127.0.0.1:55453';
const FIXTURE = process.env.FIXTURE_URL || 'http://127.0.0.1:55451';
const OUT = process.env.OUT;
const SLUG = 'mu-cse-fest-2026-iupc';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
}
const fixtureState = async () => (await fetch(`${FIXTURE}/saved-standings/__state`)).json();
const seed = (body) => fetch(`${FIXTURE}/saved-standings/__seed`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

function snapshot(provider, slug, title, extra = {}, problemExtra = {}) {
  const problem = { label: 'A', title: 'Synthetic A', solved: true, tries: 2, penalty: 45, firstSolved: false };
  return {
    contest: { id: slug, slug, title, provider, startsAt: '2026-11-01T04:00:00.000Z', durationMinutes: 300 },
    problems: [{ label: 'A', title: 'Synthetic A', solvedBy: 1, attemptedBy: 2 }, { label: 'B', title: 'Synthetic B', solvedBy: 0, attemptedBy: 1 }],
    standings: [
      { originalRank: 1, displayRank: 1, teamName: 'Synthetic Alpha', institution: 'Synthetic University', score: 1, penalty: 45, skippedTeams: [],
        problems: [problem, { label: 'B', title: 'Synthetic B', solved: false, tries: 1, penalty: 0, ...problemExtra }] },
    ],
    ...extra,
  };
}

// Seed: BASPOJ and Toph regression snapshots, a Progsity snapshot whose slug Progsity does not have
// (to force a re-sync failure), and a frozen Progsity snapshot with a pending cell.
await seed({ provider: 'baps', slug: 'qa-baps-contest', data: snapshot('baps', 'qa-baps-contest', 'QA BAPS Contest'), published: true });
await seed({ provider: 'toph', slug: 'qa-toph-contest', data: snapshot('toph', 'qa-toph-contest', 'QA Toph Contest'), published: true });
await seed({ provider: 'progsity', slug: 'mcc-qa-missing-contest', data: snapshot('progsity', 'mcc-qa-missing-contest', 'QA Saved Progsity Snapshot'), savedAt: '2026-12-01T00:00:00.000Z' });
await seed({ provider: 'progsity', slug: 'mcc-qa-frozen-contest', data: snapshot('progsity', 'mcc-qa-frozen-contest', 'QA Frozen Progsity Snapshot', { frozen: true, inProgress: true }, { pending: 2 }) });

// Upstream truth for comparison (both pages).
const upstream = [];
for (const page of [1, 2]) {
  const r = await fetch(`https://api.progsity.io/v1/contests/${SLUG}/standings?view=auto&page=${page}`, { headers: { accept: 'application/json' } });
  upstream.push(...(await r.json()).data.rows);
}

const browser = await chromium.launch({ executablePath: process.env.FORMS_QA_CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const dialogs = [];
page.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
const shot = (name) => page.screenshot({ path: path.join(OUT, name), fullPage: false });
const visible = async (locator, timeout = 90_000) => {
  try { await locator.first().waitFor({ state: 'visible', timeout }); return true; } catch { return false; }
};

try {
  // 1. Import by URL from the admin contests manager.
  await page.goto(`${APP}/admin/contests`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  const input = page.getByPlaceholder('Paste Toph, BAPS OJ or Progsity contest link...');
  await input.fill('https://progsity.io.evil.invalid/en/contests/test');
  await page.getByRole('button', { name: 'Fetch Standings' }).click();
  check('lookalike Progsity domain is rejected in the URL box',
    await page.getByText('Unrecognized URL format. Please paste a valid Toph, BAPS OJ or Progsity contest link.').first().isVisible());
  await input.fill(`https://www.progsity.io/en/contests/${SLUG}?tab=standings`);
  await input.scrollIntoViewIfNeeded();
  await shot('01-admin-url-input.png');
  await page.getByRole('button', { name: 'Fetch Standings' }).click();
  await page.waitForURL(`**/admin/contests/progsity/${SLUG}`, { timeout: 120_000 });
  await page.getByText('Inter University Programming Contest - MU CSE Fest 2026').first().waitFor({ timeout: 120_000 });
  check('Progsity URL with locale and ?tab opens the provider standings page', page.url().endsWith(`/admin/contests/progsity/${SLUG}`));
  check('header badge says PROGSITY', await page.getByText('PROGSITY', { exact: true }).first().isVisible());
  check('unsaved warning is shown before saving', await page.getByText('This standings page is not saved in the database yet.', { exact: false }).first().isVisible());
  const source = page.getByRole('link', { name: 'Progsity', exact: true });
  check('source link points at the Progsity standings tab',
    (await source.getAttribute('href')) === `https://www.progsity.io/en/contests/${SLUG}?tab=standings`);

  // Compare the top row as rendered with upstream rank 1.
  const top = upstream[0];
  const topCellA = top.cells.find(c => c.letter === 'A');
  const bodyText = await page.locator('body').innerText();
  check('rank-1 team, institution, solved and penalty render as on Progsity',
    bodyText.includes(top.name.trim()) && bodyText.includes(top.identity.institution) && bodyText.includes(String(top.penaltyMinutes)),
    `${top.name.trim()} | ${top.identity.institution} | ${top.solved} solved | ${top.penaltyMinutes}`);
  check('solved cell shows attempts/penalty like the other providers',
    bodyText.includes(`${topCellA.attempts}/${topCellA.penaltyMinutes}`), `${topCellA.attempts}/${topCellA.penaltyMinutes}`);
  await shot('02-progsity-live-unsaved.png');

  // 2. Save, then reload.
  await page.getByRole('button', { name: 'Save to Database' }).first().click();
  await page.getByText('Saved in Database:', { exact: false }).first().waitFor({ timeout: 60_000 });
  let state = await fixtureState();
  const saved = state.standings.find(s => s.provider === 'progsity' && s.slug === SLUG);
  check('save stores the Progsity snapshot under provider progsity', !!saved, saved ? `${saved.rows} top-level rows` : 'missing');
  await page.reload({ waitUntil: 'domcontentloaded' });
  check('reload shows the saved snapshot', await page.getByText('Saved in Database:', { exact: false }).first().isVisible());
  await shot('03-progsity-saved.png');

  // 3. Re-sync with a working source replaces the snapshot.
  const before = saved.savedAt;
  await page.getByRole('button', { name: 'Re-sync with Live' }).first().click();
  await page.getByText('The saved copy now matches the latest live standings.').first().waitFor({ timeout: 120_000 });
  state = await fixtureState();
  const after = state.standings.find(s => s.provider === 'progsity' && s.slug === SLUG);
  check('re-sync with a reachable source replaces the saved copy', after && after.savedAt !== before);
  check('re-sync confirm explains that a failed fetch keeps the saved copy',
    dialogs.some(m => m.includes('the saved copy is kept')), dialogs.at(-1));

  // 4. Re-sync failure keeps the snapshot.
  await page.goto(`${APP}/admin/contests/progsity/mcc-qa-missing-contest`, { waitUntil: 'domcontentloaded' });
  await page.getByText('QA Saved Progsity Snapshot').first().waitFor();
  await page.getByRole('button', { name: 'Re-sync with Live' }).first().click();
  const failure = page.getByRole('alert').filter({ hasText: 'The saved copy was kept.' });
  await failure.first().waitFor({ timeout: 120_000 });
  const failureText = await failure.first().innerText();
  state = await fixtureState();
  const kept = state.standings.find(s => s.slug === 'mcc-qa-missing-contest');
  check('failed re-sync shows the reason and keeps the saved copy',
    failureText.includes('Progsity could not find this contest.') && kept?.savedAt === '2026-12-01T00:00:00.000Z', failureText);
  await shot('04-resync-failure-keeps-snapshot.png');

  // 5. Unsaved import error is specific.
  await page.goto(`${APP}/admin/contests/progsity/mcc-qa-not-saved-anywhere`, { waitUntil: 'domcontentloaded' });
  check('an unknown Progsity contest shows the specific reason',
    await visible(page.getByText('Progsity could not find this contest.')));
  await shot('05-unknown-contest-error.png');

  // 6. Frozen snapshot notice and pending cell.
  await page.goto(`${APP}/admin/contests/progsity/mcc-qa-frozen-contest`, { waitUntil: 'domcontentloaded' });
  await page.getByText('QA Frozen Progsity Snapshot').first().waitFor();
  check('frozen snapshot shows the freeze notice',
    await page.getByText('This snapshot was saved while the contest was running and the standings were frozen.', { exact: false }).first().isVisible());
  check('pending cell shows ?', await page.locator('[title="Synthetic B (Pending)"]').first().isVisible());
  await shot('06-frozen-pending-notice.png');

  // 7. List, filter and publish.
  await page.goto(`${APP}/admin/contests`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.locator('select').filter({ hasText: 'All Platforms' }).selectOption('progsity');
  await page.waitForTimeout(500);
  const cards = page.locator(`a[href^="/admin/contests/"]`).filter({ hasText: 'PROGSITY' });
  const cardCount = await cards.count();
  const otherCards = await page.locator('a[href^="/admin/contests/baps/"], a[href^="/admin/contests/toph/"]').count();
  check('Progsity filter lists the saved Progsity contests only', cardCount >= 1 && otherCards === 0, `${cardCount} Progsity cards, ${otherCards} others`);
  const card = page.locator(`a[href="/admin/contests/progsity/${SLUG}"]`);
  await card.getByTitle('Publish Contest').click();
  await card.getByText('Published').waitFor({ timeout: 30_000 });
  state = await fixtureState();
  check('publishing a saved Progsity contest works', state.contests.find(c => c.slug === SLUG)?.published === true);
  await shot('07-admin-list-progsity-filter.png');

  // 8. Public page, public list and combined standings.
  await page.goto(`${APP}/contests`, { waitUntil: 'domcontentloaded' });
  check('public contest list shows the Progsity badge', await visible(page.getByText('PROGSITY', { exact: true })));
  check('public list keeps BAPS OJ and TOPH OJ badges',
    await visible(page.getByText('BAPS OJ', { exact: true })) && await visible(page.getByText('TOPH OJ', { exact: true })));
  await shot('08-public-list.png');
  await page.goto(`${APP}/contests/progsity/${SLUG}`, { waitUntil: 'domcontentloaded' });
  await visible(page.getByRole('link', { name: 'Progsity', exact: true }));
  check('public Progsity standings render with the source link',
    (await page.getByRole('link', { name: 'Progsity', exact: true }).getAttribute('href'))?.includes('progsity.io'));
  await page.goto(`${APP}/contests/combined`, { waitUntil: 'domcontentloaded' });
  await visible(page.getByText(top.identity.institution));
  const combinedText = await page.locator('body').innerText();
  check('combined standings include the Progsity column and its universities',
    combinedText.includes('PROGSITY') && combinedText.includes(top.identity.institution));
  await shot('09-combined-standings.png');

  // 9. BASPOJ and Toph pages are unchanged.
  await page.goto(`${APP}/admin/contests/baps/qa-baps-contest`, { waitUntil: 'domcontentloaded' });
  check('BAPS standings keep the BAPS OJ link',
    (await page.getByRole('link', { name: 'BAPS OJ', exact: true }).getAttribute('href')) === 'https://bapsoj.org/contests/qa-baps-contest');
  check('BAPS unsolved cell still shows -tries', (await page.locator('[title="Synthetic B (Attempted)"]').first().innerText()).includes('-1'));
  await page.goto(`${APP}/admin/contests/toph/qa-toph-contest`, { waitUntil: 'domcontentloaded' });
  check('Toph standings keep the Toph link and X cells',
    (await page.getByRole('link', { name: 'Toph', exact: true }).getAttribute('href')) === 'https://toph.co/c/qa-toph-contest/standings' &&
    (await page.locator('[title="Synthetic B (Attempted)"]').first().innerText()).includes('X'));
  await shot('10-toph-regression.png');
} catch (error) {
  check('browser flow completed', false, String(error?.stack || error));
  await shot('zz-failure.png').catch(() => {});
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed} passed / ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
