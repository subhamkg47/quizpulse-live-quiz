import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createQuizServer } from '../server/index.js';
import { sampleQuiz } from '../server/sample.js';

const emit = (socket, event, data = {}) => new Promise((resolve, reject) => {
  socket.timeout(4000).emit(event, data, (error, result) => error ? reject(error) : resolve(result));
});
const waitEvent = (socket, event, predicate) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { socket.off(event, listener); reject(Error('Event timed out')); }, 13000);
  function listener(data) {
    if (!predicate(data)) return;
    clearTimeout(timer); socket.off(event, listener); resolve(data);
  }
  socket.on(event, listener);
});

test('live Socket.IO room, deadline, reconnect and final results', {timeout: 22000}, async () => {
  const app = createQuizServer();
  await new Promise((resolve, reject) => { app.server.once('error', reject); app.server.listen(0, '127.0.0.1', resolve); });
  const url = 'http://127.0.0.1:' + app.server.address().port;
  const sockets = [];
  async function client() {
    const s = connect(url, {forceNew:true, transports:['websocket'], reconnection:false});
    sockets.push(s);
    await new Promise((resolve, reject) => {s.once('connect', resolve); s.once('connect_error', reject);});
    return s;
  }
  try {
    const host = await client();
    const player = await client();
    const stranger = await client();
    assert.equal((await emit(stranger, 'host:next')).ok, false);
    const room = await emit(host, 'host:create', {quiz:sampleQuiz});
    assert.equal(room.ok, true);
    assert.equal((await emit(stranger, 'host:resume', {code:room.code, hostToken:'bad'})).ok, false);
    const joined = await emit(player, 'player:join', {code:room.code, username:'Alice'});
    assert.equal(joined.ok, true);
    assert.equal((await emit(stranger, 'player:join', {code:room.code, username:'Alice'})).ok, false);
    const reveal = waitEvent(host, 'state', s => s.phase === 'reveal');
    assert.equal((await emit(host, 'host:next')).ok, true);
    const answer = await emit(player, 'player:answer', {index:0, option:1});
    assert.equal(answer.ok, true);
    assert.equal((await emit(player, 'player:answer', {index:0, option:1})).ok, false);
    player.disconnect();
    const restored = await client();
    const resumed = await emit(restored, 'player:resume', joined.credentials);
    assert.equal(resumed.player.id, joined.credentials.id);
    assert.equal(resumed.player.answer.option, 1);
    const revealed = await reveal;
    assert.equal(revealed.leaderboard[0].username, 'Alice');
    assert.ok(revealed.leaderboard[0].score >= 500);
    assert.equal((await emit(restored, 'player:answer', {index:0, option:1})).ok, false);
    const hostAgain = await client();
    assert.equal((await emit(hostAgain, 'host:resume', {code:room.code, hostToken:room.hostToken})).ok, true);
    assert.equal((await emit(hostAgain, 'host:finish')).ok, true);
    const final = await emit(restored, 'player:resume', joined.credentials);
    assert.equal(final.state.phase, 'finished');
    assert.equal(final.player.score, revealed.leaderboard[0].score);
  } finally {
    for (const s of sockets) s.disconnect();
    await app.close();
  }
});
