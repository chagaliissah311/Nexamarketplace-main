import { test, expect } from '@playwright/test';

test('education catalogue is publicly readable', async ({ request }) => {
  const response = await request.get('/api/education/institutions');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  expect(Array.isArray(payload.institutions)).toBe(true);
});

test('published entertainment events expose ticket tiers', async ({ request }) => {
  const response = await request.get('/api/events?status=PUBLISHED&limit=5');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  expect(Array.isArray(payload.events)).toBe(true);
  for (const event of payload.events) {
    expect(Array.isArray(event.ticketTiers)).toBe(true);
    expect(event).toHaveProperty('_count.tickets');
  }
});

test('voting polls and leaderboard are publicly readable', async ({ request }) => {
  const [pollsResponse, leaderboardResponse] = await Promise.all([
    request.get('/api/votes/polls?limit=5'),
    request.get('/api/votes/leaderboard?limit=5'),
  ]);
  expect(pollsResponse.ok()).toBeTruthy();
  expect(leaderboardResponse.ok()).toBeTruthy();
  const polls = await pollsResponse.json();
  const leaderboard = await leaderboardResponse.json();
  expect(polls.success).toBe(true);
  expect(Array.isArray(polls.polls)).toBe(true);
  expect(leaderboard.success).toBe(true);
  expect(Array.isArray(leaderboard.data)).toBe(true);
});

test('ticket check-in requires authentication', async ({ request }) => {
  const response = await request.post('/api/events/check-in', { data: { ticketCode: 'E2E-NOT-A-REAL-TICKET' } });
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({ error: 'Unauthorized' });
});

test('active subscription plans are publicly readable', async ({ request }) => {
  const response = await request.get('/api/subscribe/plans');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  expect(Array.isArray(payload.plans)).toBe(true);
});
