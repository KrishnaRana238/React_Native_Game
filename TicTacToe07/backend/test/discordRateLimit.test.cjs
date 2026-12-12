const test = require('node:test');
const assert = require('node:assert/strict');
const { discordRetrySeconds, sendDiscordLimit } = require('../dist/discordRateLimit.js');

test('Discord wait time respects Retry-After and rounds fractional seconds up', async () => {
  assert.equal(await discordRetrySeconds(Response.json({ retry_after: 1 }, { headers: { 'Retry-After': '30' } })), 30);
  assert.equal(await discordRetrySeconds(Response.json({ retry_after: 2.2 })), 3);
  assert.equal(await discordRetrySeconds(new Response('<html>error</html>')), undefined);
});

test('a Discord rate limit is distinct from a rejected authorization code', () => {
  const headers = {};
  const res = {
    setHeader(name, value) { headers[name] = value; },
    status(value) { assert.equal(value, 429); return this; },
    json(value) { return value; },
  };
  const body = sendDiscordLimit(res, 30);
  assert.equal(headers['Retry-After'], '30');
  assert.equal(body.error, 'temporarily_unavailable');
  assert.match(body.error_description, /30 seconds/);
});
