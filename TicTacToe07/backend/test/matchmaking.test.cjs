'use strict';

// Backend matchmaking tests for TicTacToe07.
// Exercises the real compiled MultiplayerStore so the online pairing logic that
// drives "Play Again" is verified without a live WebSocket server.
//
// Run with:  npm test   (inside backend/)

const test = require('node:test');
const assert = require('node:assert/strict');
const { MultiplayerStore } = require('../dist/features/multiplayer/matchStore.js');

const FORMAT = 'single';

function player(uid, name) {
  return { uid, name, avatarId: 'comet' };
}

// Play a completed Best-of-1 round where the X player (first joiner) wins.
function finish(storage, matchId, xUid, oUid) {
  const sequence = [
    [xUid, 0], [oUid, 3],
    [xUid, 1], [oUid, 4],
    [xUid, 2],
  ];
  let last;
  for (const [uid, index] of sequence) {
    last = storage.makeMove(matchId, uid, index);
    assert.equal(last.ok, true, `move ${index} by ${uid} should be accepted`);
  }
  assert.equal(last.match.series.completed, true, 'the round should be over');
  return last.match;
}

function pair(match) {
  return [match.series.playerA.id, match.series.playerB.id].sort().join(',');
}

test('first online match pairs two waiting humans', () => {
  const store = new MultiplayerStore(null, null);
  assert.equal(store.joinQueue(player('ua', 'Alice'), FORMAT).status, 'queued');
  const result = store.joinQueue(player('ub', 'Bob'), FORMAT);
  assert.equal(result.status, 'matched');
  assert.equal(pair(result.match), 'ua,ub');
  assert.equal(result.match.isBotMatch, false);
  store.dispose();
});

test('Play Again prioritises a different human opponent', () => {
  const store = new MultiplayerStore(null, null);
  store.joinQueue(player('ua', 'A'), FORMAT);
  const first = store.joinQueue(player('ub', 'B'), FORMAT).match;
  finish(store, first.matchId, 'ua', 'ub');

  // A third player is now waiting in the queue.
  assert.equal(store.joinQueue(player('uc', 'C'), FORMAT).status, 'queued');

  const rematch = store.requestRematch(first.matchId, 'ua');
  assert.equal(rematch.ok, true);
  assert.ok(rematch.newMatch, 'a fresh match should be created');
  assert.equal(pair(rematch.newMatch), 'ua,uc', 'A should face the new player, not B');
  store.dispose();
});

test('a returning player is paired with a new opponent, not the previous one', () => {
  const store = new MultiplayerStore(null, null);
  store.joinQueue(player('ua', 'A'), FORMAT);
  const first = store.joinQueue(player('ub', 'B'), FORMAT).match;
  finish(store, first.matchId, 'ua', 'ub');

  // A searches again while nobody else is waiting yet.
  assert.equal(store.joinQueue(player('ua', 'A'), FORMAT).status, 'queued');

  // A different human arrives: A must face C, never the previous opponent B.
  const fresh = store.joinQueue(player('uc', 'C'), FORMAT);
  assert.equal(fresh.status, 'matched');
  assert.equal(pair(fresh.match), 'ua,uc');
  store.dispose();
});

test('falls back to the only available opponent when there is no alternative', () => {
  const store = new MultiplayerStore(null, null);

  store.joinQueue(player('ua', 'A'), FORMAT);
  const first = store.joinQueue(player('ub', 'B'), FORMAT).match;
  finish(store, first.matchId, 'ua', 'ub');

  store.joinQueue(player('ua', 'A'), FORMAT);
  const second = store.joinQueue(player('uc', 'C'), FORMAT).match;
  finish(store, second.matchId, 'ua', 'uc');

  // Only B is waiting, so the fallback must pair A with the recent opponent
  // rather than leaving A in the queue indefinitely.
  assert.equal(store.joinQueue(player('ub', 'B'), FORMAT).status, 'queued');
  const rematch = store.requestRematch(second.matchId, 'ua');
  assert.ok(rematch.newMatch);
  assert.equal(pair(rematch.newMatch), 'ua,ub', 'fallback should reuse the only available player');
  store.dispose();
});

test('duplicate queue requests do not create duplicate matches', () => {
  const store = new MultiplayerStore(null, null);
  assert.equal(store.joinQueue(player('ua', 'A'), FORMAT).status, 'queued');
  assert.equal(store.joinQueue(player('ua', 'A'), FORMAT).status, 'queued', 'a repeat request stays queued');

  const match = store.joinQueue(player('ub', 'B'), FORMAT);
  assert.equal(match.status, 'matched');
  assert.equal(pair(match.match), 'ua,ub');
  assert.equal(store.getActiveStateForUser('ua').match.matchId, match.match.matchId);
  store.dispose();
});

test('leaving the queue removes the player from matchmaking', () => {
  const store = new MultiplayerStore(null, null);
  assert.equal(store.joinQueue(player('ua', 'A'), FORMAT).status, 'queued');
  assert.equal(store.leaveQueue('ua'), true);
  assert.equal(store.getQueueStatus('ua').status, 'idle');
  // With A gone, B must wait instead of instantly matching.
  assert.equal(store.joinQueue(player('ub', 'B'), FORMAT).status, 'queued');
  store.dispose();
});

test('a player who starts a friend match is removed from the online queue', () => {
  const store = new MultiplayerStore(null, null);

  // A starts searching for a random opponent.
  assert.equal(store.joinQueue(player('ua', 'A'), FORMAT).status, 'queued');

  // A is instead pulled into a friend room, which starts a live match.
  const room = store.createPrivateRoom(player('ub', 'B'), FORMAT);
  const joined = store.joinPrivateRoom(room.code, player('ua', 'A'));
  assert.equal(joined.ok, true);

  // The stale queue entry must be gone: leaving the friend match has to leave A
  // idle rather than immediately matching them into a second simultaneous game.
  store.leaveMatch(joined.match.matchId, 'ua');
  assert.equal(store.getQueueStatus('ua').status, 'idle');
  store.dispose();
});

test('reconnect restores match state and leaving notifies the opponent', () => {
  const store = new MultiplayerStore(null, null);
  const received = [];
  store.registerSocket({ uid: 'ub', send: (payload) => received.push(payload) });

  store.joinQueue(player('ua', 'A'), FORMAT);
  const match = store.joinQueue(player('ub', 'B'), FORMAT).match;

  // Simulate B reconnecting: an active match should be pushed back to them.
  received.length = 0;
  store.registerSocket({ uid: 'ub', send: (payload) => received.push(payload) });
  const restored = received.find((payload) => payload.type === 'match_state');
  assert.ok(restored, 'the reconnecting player should receive the match state');
  assert.equal(restored.match.matchId, match.matchId);

  received.length = 0;
  store.leaveMatch(match.matchId, 'ua');
  const left = received.find((payload) => payload.type === 'opponent_left');
  assert.ok(left, 'the opponent should be told the other player left');
  assert.equal(left.matchId, match.matchId);
  assert.equal(left.leftPlayerId, 'ua');
  store.dispose();
});

test('private room joins once, reconnects the host and synchronizes moves through completion', () => {
  const store = new MultiplayerStore(null, null);
  const hostEvents = [], guestEvents = [];
  const host = { uid: 'host', send: event => hostEvents.push(event) };
  const guest = { uid: 'guest', send: event => guestEvents.push(event) };
  try {
    const room = store.createPrivateRoom(player('host', 'Host'), FORMAT);
    store.registerSocket(host);
    assert.equal(hostEvents.at(-1).type, 'room_updated');
    store.registerSocket(guest);
    const joined = store.joinPrivateRoom(room.code, player('guest', 'Guest'));
    assert.ok(joined.ok);
    const id = joined.match.matchId;
    for (const events of [hostEvents, guestEvents]) {
      assert.equal(events.find(e=>e.type==='room_matched').match.matchId,id);
    }
    assert.equal(store.joinPrivateRoom(room.code,player('guest','Guest')).match.matchId,id);
    store.unregisterSocket(host);
    store.registerSocket(host);
    assert.equal(hostEvents.at(-1).type, 'match_state');
    assert.equal(hostEvents.at(-1).match.matchId,id);
    assert.equal(store.getActiveStateForUser('host').match.roomCode,room.code);
    finish(store,id,'host','guest');
    assert.equal(store.getMatch(id,'guest').series.winnerId,'host');
    assert.deepEqual(store.getMatch(id,'guest').board,store.getMatch(id,'host').board);
  } finally { store.dispose(); }
});

test('inline Android thumbnail survives a room join and local paths stay private', () => {
  const { sanitizeUserIdentity } = require('../dist/features/multiplayer/matchStore.js');
  const photoUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const store = new MultiplayerStore(null, null);
  try {
    const room = store.createPrivateRoom(sanitizeUserIdentity('a', {photoUrl}), 'single');
    const result = store.joinPrivateRoom(room.code, sanitizeUserIdentity('b', {photoUrl:'file:///photo.jpg'}));
    assert.equal(result.match.series.playerA.photoUrl, photoUrl);
    assert.equal(result.match.series.playerB.photoUrl, undefined);
    assert.equal(sanitizeUserIdentity('c', {photoUrl:photoUrl.repeat(200)}).photoUrl,undefined);
  } finally { store.dispose(); }
});

test('120 distinct identities have legal moves across styles and positions', () => {
  const { OPPONENT_PERSONAS: players, choosePersonaMove } = require('../dist/features/multiplayer/gameEngine.js');
  assert.equal(players.length, 120);
  for (const key of [p => p.username.toLowerCase(), p => p.avatarEmoji + p.avatarColor, p => p.strategy.skillRating]) {
    assert.equal(new Set(players.map(key)).size, players.length);
  }
  assert.equal(new Set(players.map(p => p.temperament)).size, 5);
  for (const p of players) {
    for (let i = 0; i < 9; i++) {
      const board = Array(9).fill(null);
      board[i] = 'X';
      const move = choosePersonaMove(board, 'O', p);
      assert.equal(board[move], null);
    }
  }
});

test('changing formats clears only the old search and matches the selected series', () => {
  const store = new MultiplayerStore(null, null);
  try {
    const a = player('ua','A');
    store.joinQueue(a, 'single');
    store.joinQueue(a, 'bestOf5');
    assert.equal(store.joinQueue(player('ub','B'), 'single').status, 'queued');
    const result = store.joinQueue(player('uc','C'), 'bestOf5');
    assert.equal(result.match.format, 'bestOf5');
    assert.equal(pair(result.match), 'ua,uc');
    assert.equal(store.getQueueStatus('ub').status,'queued');
  } finally { store.dispose(); }
});

test('independent rematches cannot return another player’s game or clear it on a late exit', () => {
  const store = new MultiplayerStore(null, null);
  try {
    store.joinQueue(player('ua','A'), FORMAT);
    const first = store.joinQueue(player('ub','B'), FORMAT).match;
    finish(store, first.matchId, 'ua','ub');
    store.joinQueue(player('uc','C'), FORMAT);
    const second = store.requestRematch(first.matchId, 'ua').newMatch;
    assert.equal(pair(second), 'ua,uc');
    assert.equal(store.requestRematch(first.matchId, 'ub').newMatch, undefined);
    store.leaveMatch(first.matchId,'ua');
    assert.equal(store.getQueueStatus('ua').match.matchId, second.matchId);
    assert.equal(store.getQueueStatus('ub').status, 'queued');
  } finally { store.dispose(); }
});
