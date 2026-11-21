/**
 * The common flows (L21 §7), run unchanged against the micro-frontends shell (project `mfe`) and
 * the control SPA (project `control`). Setup that is not under test goes through the API; the
 * action under test goes through the UI.
 */
import { expect, test } from '@playwright/test';
import { advance, api, checkA11y, handle, jamIn, ready, SEED_JAM, signIn, token } from './helpers';

test.describe('common flows @flow', () => {
  test('F01 the seeded jam is listed and opens', async ({ page }) => {
    await ready(page);
    await expect(page.getByRole('heading', { name: 'Jams' })).toBeVisible();
    await page.getByRole('link', { name: 'Open Tiny Worlds Jam 2027' }).click();
    await expect(page.getByRole('heading', { name: 'Tiny Worlds Jam 2027' })).toBeVisible();
    await expect(page.getByText('Small but alive')).toBeVisible();
  });

  test('F02 sign in and out as a participant', async ({ page }) => {
    await ready(page);
    const h = handle('ana');
    await signIn(page, 'participant', h);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('F03 an organizer creates a jam and its theme stays hidden', async ({ page }) => {
    await ready(page);
    await signIn(page, 'organizer', handle('org'));
    const slug = handle('jam').replace(/[^a-z0-9-]/g, '');
    await page.getByLabel('Title').fill('Night Jam');
    await page.getByLabel('Slug').fill(slug);
    await page.getByLabel('Theme (hidden until the jam runs)').fill('Echoes');
    await page.getByRole('button', { name: 'Create jam' }).click();
    await expect(page.getByRole('heading', { name: 'Night Jam' })).toBeVisible();
    // The owner reads the theme; everyone else sees it hidden until the jam runs (I2).
    await expect(page.getByText('Echoes')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.goto(`#/jams/${slug}`);
    await expect(page.getByText('Hidden until the jam is running')).toBeVisible();
  });

  test('F04 the organizer advances the phase', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('phase');
    await jamIn(page, org, slug, 'draft');
    await signIn(page, 'organizer', org.handle);
    await page.goto(`#/jams/${slug}`);
    await page.getByRole('button', { name: 'Advance to Registration' }).click();
    await expect(page.getByText('Phase advanced to Registration.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Advance to Running' })).toBeVisible();
  });

  test('F05 a participant forms a team and sees the invite code', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('teams');
    await jamIn(page, org, slug, 'registration');
    await signIn(page, 'participant', handle('cap'));
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Team name').fill('Lantern Crew');
    await page.getByRole('button', { name: 'Create team' }).click();
    await expect(page.getByRole('heading', { name: 'Lantern Crew' })).toBeVisible();
    await expect(page.getByText('Invite code:')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Members' })).toContainText('(captain)');
  });

  test('F06 a second participant joins with the invite code', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('join');
    await jamIn(page, org, slug, 'registration');
    const cap = await token(page, 'participant', handle('cap'));
    const team = await api<{ id: string }>(
      page,
      'POST',
      `/jams/${slug}/teams`,
      { name: 'Moths' },
      cap.token,
    );
    const h = handle('bea');
    await signIn(page, 'participant', h);
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Invite code').fill(team.data.id);
    await page.getByRole('button', { name: 'Join team' }).click();
    await expect(page.getByRole('list', { name: 'Members' })).toContainText(h);
  });

  test('F07 a full team rejects one more member (I3)', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('full');
    await jamIn(page, org, slug, 'registration');
    const cap = await token(page, 'participant', handle('cap'));
    const team = await api<{ id: string }>(
      page,
      'POST',
      `/jams/${slug}/teams`,
      { name: 'Pair' },
      cap.token,
    );
    const second = await token(page, 'participant', handle('two'));
    await api(
      page,
      'POST',
      `/teams/${team.data.id}/members`,
      { participantId: second.id },
      second.token,
    );
    await signIn(page, 'participant', handle('three'));
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Invite code').fill(team.data.id);
    await page.getByRole('button', { name: 'Join team' }).click();
    await expect(page.getByRole('alert')).toContainText(/maximum size/i);
  });

  test('F08 a member leaves the team', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('leave');
    await jamIn(page, org, slug, 'registration');
    await signIn(page, 'participant', handle('cap'));
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Team name').fill('Brief Team');
    await page.getByRole('button', { name: 'Create team' }).click();
    await page.getByRole('button', { name: 'Leave team' }).click();
    await expect(page.getByRole('heading', { name: 'Form a team' })).toBeVisible();
  });

  test('F09 the theme is revealed when the jam runs (I2)', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('theme');
    await jamIn(page, org, slug, 'running');
    await page.goto(`#/jams/${slug}`);
    await expect(page.getByText('Hidden lanterns')).toBeVisible();
  });

  test('F10 a team submits its game with an AI declaration', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('submit');
    await jamIn(page, org, slug, 'registration');
    await signIn(page, 'participant', handle('cap'));
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Team name').fill('Owls');
    await page.getByRole('button', { name: 'Create team' }).click();
    await expect(page.getByText('Invite code:')).toBeVisible();
    await advance(page, org, slug, 'running');
    await page.goto(`#/jams/${slug}/submission`);
    await page.getByLabel('Game title').fill('Moth Light');
    await page.getByLabel('Build URL').fill('https://example.test/build');
    await page.getByLabel('Source URL').fill('https://example.test/src');
    await page.getByLabel('We used AI tools').check();
    await page.getByLabel('Tools (comma separated)').fill('Claude');
    await page.getByRole('button', { name: 'Save submission' }).click();
    await expect(page.getByText('Saved version 1.')).toBeVisible();
  });

  test('F11 a second save creates version 2', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('version');
    await jamIn(page, org, slug, 'registration');
    await signIn(page, 'participant', handle('cap'));
    await page.goto(`#/jams/${slug}/team`);
    await page.getByLabel('Team name').fill('Twice');
    await page.getByRole('button', { name: 'Create team' }).click();
    await expect(page.getByText('Invite code:')).toBeVisible();
    await advance(page, org, slug, 'running');
    await page.goto(`#/jams/${slug}/submission`);
    await page.getByLabel('Game title').fill('Draft');
    await page.getByLabel('Build URL').fill('https://example.test/b');
    await page.getByLabel('Source URL').fill('https://example.test/s');
    await page.getByRole('button', { name: 'Save submission' }).click();
    await expect(page.getByText('Saved version 1.')).toBeVisible();
    await page.getByLabel('Game title').fill('Final');
    await page.getByRole('button', { name: 'Save submission' }).click();
    await expect(page.getByText('Saved version 2.')).toBeVisible();
  });

  test('F12 the submission page asks for a team first', async ({ page }) => {
    await ready(page);
    await signIn(page, 'participant', handle('solo'));
    await page.goto(`#/jams/${SEED_JAM}/submission`);
    await expect(page.getByText('Join a team first')).toBeVisible();
  });

  test('F13 a judge rates a seeded submission and the leaderboard counts it', async ({ page }) => {
    await ready(page);
    await signIn(page, 'judge', handle('judge'));
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    const first = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').first();
    const title = (await first.getByRole('heading').innerText()).trim();
    await first.getByRole('button', { name: `Rate ${title}` }).click();
    await first.getByRole('button', { name: 'Save rating' }).click();
    await expect(first.getByText(`Rating saved for ${title}.`)).toBeVisible();
    await page.goto(`#/jams/${SEED_JAM}/leaderboard`);
    await expect(page.getByRole('table')).toContainText('Provisional');
  });

  test('F14 a member cannot rate their own team (I6)', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('self');
    await jamIn(page, org, slug, 'registration');
    const cap = await token(page, 'participant', handle('cap'));
    const team = await api<{ id: string }>(
      page,
      'POST',
      `/jams/${slug}/teams`,
      { name: 'Selfies' },
      cap.token,
    );
    await advance(page, org, slug, 'running');
    await api(
      page,
      'PUT',
      `/jams/${slug}/teams/${team.data.id}/submission`,
      {
        title: 'Mirror',
        buildUrl: 'https://example.test/b',
        sourceUrl: 'https://example.test/s',
        aiDeclaration: { used: false, tools: [] },
      },
      cap.token,
    );
    await advance(page, org, slug, 'submissions_closed');
    await advance(page, org, slug, 'judging');
    await signIn(page, 'participant', cap.handle);
    await page.goto(`#/jams/${slug}/judging`);
    await page.getByRole('button', { name: 'Rate Mirror' }).click();
    await page.getByRole('button', { name: 'Save rating' }).click();
    await expect(page.getByRole('alert')).toContainText(/own submission/i);
  });

  test('F15 a declared conflict blocks the rating (I6)', async ({ page }) => {
    await ready(page);
    await signIn(page, 'judge', handle('judge'));
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    const item = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').nth(1);
    const title = (await item.getByRole('heading').innerText()).trim();
    await item.getByRole('button', { name: `Rate ${title}` }).click();
    await item.getByRole('button', { name: 'Declare conflict' }).click();
    await expect(item.getByText('Conflict of interest declared.')).toBeVisible();
    await item.getByRole('button', { name: 'Save rating' }).click();
    await expect(item.getByRole('alert')).toContainText(/conflict/i);
  });

  test('F16 a judge withdraws a rating', async ({ page }) => {
    await ready(page);
    await signIn(page, 'judge', handle('judge'));
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    const item = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').nth(2);
    const title = (await item.getByRole('heading').innerText()).trim();
    await item.getByRole('button', { name: `Rate ${title}` }).click();
    await item.getByRole('button', { name: 'Save rating' }).click();
    await expect(item.getByText(`Rating saved for ${title}.`)).toBeVisible();
    await item.getByRole('button', { name: 'Withdraw rating' }).click();
    await expect(item.getByText('Rating withdrawn.')).toBeVisible();
  });

  test('F17 published results show the final ranking (I7, I8)', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('results');
    await jamIn(page, org, slug, 'registration');
    const cap = await token(page, 'participant', handle('cap'));
    const team = await api<{ id: string }>(
      page,
      'POST',
      `/jams/${slug}/teams`,
      { name: 'Winners' },
      cap.token,
    );
    await advance(page, org, slug, 'running');
    const sub = await api<{ id: string }>(
      page,
      'PUT',
      `/jams/${slug}/teams/${team.data.id}/submission`,
      {
        title: 'Gold',
        buildUrl: 'https://example.test/b',
        sourceUrl: 'https://example.test/s',
        aiDeclaration: { used: false, tools: [] },
      },
      cap.token,
    );
    await advance(page, org, slug, 'submissions_closed');
    await advance(page, org, slug, 'judging');
    const judge = await token(page, 'judge', handle('judge'));
    const rated = await api(
      page,
      'PUT',
      `/submissions/${sub.data.id}/ratings/me`,
      { scores: { fun: 5, theme: 4 } },
      judge.token,
    );
    expect([200, 201]).toContain(rated.status);
    await advance(page, org, slug, 'results');
    await page.goto(`#/jams/${slug}/leaderboard`);
    await expect(page.getByRole('table')).toContainText('Final ranking');
    await expect(page.getByRole('row', { name: /Winners/ })).toContainText('1');
  });

  test('F18 the account page shows the profile', async ({ page }) => {
    await ready(page);
    const h = handle('profile');
    await signIn(page, 'participant', h);
    await page.goto('#/account');
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
    await expect(page.getByText('participant', { exact: true })).toBeVisible();
  });

  test('CS1 an AI usage criterion is rated only on submissions that used AI', async ({ page }) => {
    await ready(page);
    await signIn(page, 'organizer', handle('org'));
    const slug = handle('ai').replace(/[^a-z0-9-]/g, '');
    await page.getByLabel('Title').fill('AI Jam');
    await page.getByLabel('Slug').fill(slug);
    await page.getByLabel('Theme (hidden until the jam runs)').fill('Tools');
    await page.getByLabel(/Add an AI usage criterion/).check();
    await page.getByLabel('Weight of the AI usage criterion').fill('3');
    await page.getByRole('button', { name: 'Create jam' }).click();
    await expect(page.getByRole('heading', { name: 'AI Jam' })).toBeVisible();
    await expect(page.getByText(/AI usage ×3/)).toBeVisible();
    const org = await page.evaluate(
      () =>
        (JSON.parse(sessionStorage.getItem('katajam-session') ?? '{}') as { token: string }).token,
    );
    const owner = { token: org, id: '', handle: '' };
    await advance(page, owner, slug, 'registration');
    const teams: { name: string; used: boolean; token: string; id: string }[] = [];
    for (const [name, used] of [
      ['Robots', true],
      ['Hands', false],
    ] as const) {
      const cap = await token(page, 'participant', handle(name.toLowerCase()));
      const team = await api<{ id: string }>(
        page,
        'POST',
        `/jams/${slug}/teams`,
        { name },
        cap.token,
      );
      expect(team.status).toBe(201);
      teams.push({ name, used, token: cap.token, id: team.data.id });
    }
    await advance(page, owner, slug, 'running');
    for (const t of teams) {
      const r = await api(
        page,
        'PUT',
        `/jams/${slug}/teams/${t.id}/submission`,
        {
          title: `${t.name} game`,
          buildUrl: 'https://example.test/b',
          sourceUrl: 'https://example.test/s',
          aiDeclaration: { used: t.used, tools: t.used ? ['an assistant'] : [] },
        },
        t.token,
      );
      expect(r.status).toBe(201);
    }
    await advance(page, owner, slug, 'submissions_closed');
    await advance(page, owner, slug, 'judging');
    await signIn(page, 'judge', handle('judge'));
    await page.goto(`#/jams/${slug}/judging`);
    const items = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem');
    const ai = items.filter({ hasText: 'Robots game' });
    await ai.getByRole('button', { name: 'Rate Robots game' }).click();
    await expect(ai.getByText(/AI usage/).first()).toBeVisible();
    await ai.getByRole('button', { name: 'Save rating' }).click();
    await expect(ai.getByText('Rating saved for Robots game.')).toBeVisible();
    const plain = items.filter({ hasText: 'Hands game' });
    await plain.getByRole('button', { name: 'Rate Hands game' }).click();
    await expect(plain.getByText(/AI usage/)).toHaveCount(0);
    await plain.getByRole('button', { name: 'Save rating' }).click();
    await expect(plain.getByText('Rating saved for Hands game.')).toBeVisible();
  });

  test('CS2 a guest judge signs in and rates with the guest weight', async ({ page }) => {
    await ready(page);
    await page.goto('#/login');
    await page.getByLabel('Role').selectOption('judge');
    await page.getByLabel('Judge type').selectOption('guest');
    const me = handle('guest');
    await page.getByLabel('Handle').fill(me);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(`${me} (judge)`)).toBeVisible();
    await page.goto('#/account');
    await expect(page.getByText('guest', { exact: true })).toBeVisible();
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    const first = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').first();
    const title = (await first.getByRole('heading').innerText()).trim();
    await first.getByRole('button', { name: `Rate ${title}` }).click();
    await first.getByRole('button', { name: 'Save rating' }).click();
    await expect(first.getByText(`Rating saved for ${title}.`)).toBeVisible();
    const session = await page.evaluate(
      () => JSON.parse(sessionStorage.getItem('katajam-session') ?? '{}') as { token: string },
    );
    const subs = await api<{ data: { id: string; title: string }[] }>(
      page,
      'GET',
      `/jams/${SEED_JAM}/submissions?limit=100`,
      undefined,
      session.token,
    );
    const id = subs.data.data.find((x) => x.title === title)?.id ?? '';
    const mine = await api<{ weight: number }>(
      page,
      'GET',
      `/submissions/${id}/ratings/me`,
      undefined,
      session.token,
    );
    expect(mine.data.weight).toBe(3);
  });

  test('CS2 an organizer sets the judge weights of a new jam', async ({ page }) => {
    await ready(page);
    await signIn(page, 'organizer', handle('org'));
    const slug = handle('weights').replace(/[^a-z0-9-]/g, '');
    await page.getByLabel('Title').fill('Weighted Jam');
    await page.getByLabel('Slug').fill(slug);
    await page.getByLabel('Theme (hidden until the jam runs)').fill('Scales');
    await page.getByLabel('Weight of staff judges').fill('1');
    await page.getByLabel('Weight of guest judges').fill('4');
    await page.getByRole('button', { name: 'Create jam' }).click();
    await expect(page.getByRole('heading', { name: 'Weighted Jam' })).toBeVisible();
    await expect(page.getByText('Staff ×1, guest ×4')).toBeVisible();
  });

  test('CS4 the owner extends the deadline of a running jam', async ({ page }) => {
    await ready(page);
    const org = await token(page, 'organizer', handle('org'));
    const slug = handle('late');
    await jamIn(page, org, slug, 'running');
    await signIn(page, 'organizer', org.handle);
    await page.goto(`#/jams/${slug}`);
    await expect(page.getByText('3 Apr 2027, 21:00 UTC')).toBeVisible();
    await page.getByLabel('Extend the deadline by').fill('2');
    await page.getByLabel('Unit').selectOption('hours');
    await page.getByLabel('Reason').fill('Server outage');
    await page.getByRole('button', { name: 'Extend deadline' }).click();
    await expect(page.getByText('Deadline extended by 2 hours.')).toBeVisible();
    await expect(page.getByText('3 Apr 2027, 23:00 UTC')).toBeVisible();
    await expect(page.getByText('+2 hours: Server outage')).toBeVisible();
  });

  test('CS5 a participant deletes their account (I9)', async ({ page }) => {
    await ready(page);
    const me = handle('gone');
    await signIn(page, 'participant', me);
    const old = await page.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem('katajam-session') ?? '{}') as {
          token: string;
          user: { id: string };
        },
    );
    await page.goto('#/account');
    const remove = page.getByRole('button', { name: 'Delete my account' });
    await expect(remove).toBeDisabled();
    await page.getByLabel('I understand that this cannot be undone').check();
    await remove.click();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    // The old token is revoked; the profile now carries a pseudonym, not the handle.
    const revoked = await api(page, 'DELETE', `/participants/${old.user.id}`, undefined, old.token);
    expect(revoked.status).toBe(401);
    const other = await token(page, 'participant', handle('reader'));
    const profile = await api<{ handle: string }>(
      page,
      'GET',
      `/participants/${old.user.id}`,
      undefined,
      other.token,
    );
    expect(profile.status).toBe(200);
    expect(profile.data.handle).not.toBe(me);
    // The handle is free again: signing in with it gives a new account.
    const again = await token(page, 'participant', me);
    expect(again.id).not.toBe(old.user.id);
  });

  test('accessibility of the main views', async ({ page }) => {
    await ready(page);
    await checkA11y(page, 'jams');
    await page.goto(`#/jams/${SEED_JAM}`);
    await expect(page.getByRole('heading', { name: 'Tiny Worlds Jam 2027' })).toBeVisible();
    await checkA11y(page, 'jam');
    await signIn(page, 'judge', handle('judge'));
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    await expect(page.getByRole('list', { name: 'Submissions' })).toBeVisible();
    await checkA11y(page, 'judging');
    await page.goto(`#/jams/${SEED_JAM}/leaderboard`);
    await expect(page.getByRole('table')).toBeVisible();
    await checkA11y(page, 'leaderboard');
    await page.goto('#/login');
    await checkA11y(page, 'login');
  });
});
