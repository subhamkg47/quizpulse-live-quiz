import test from 'node:test';
import assert from 'node:assert/strict';
import { QuizStore, QUESTION_MS, validateQuiz } from '../server/game.js';
import { sampleQuiz } from '../server/sample.js';

function fixture() {
  let time = 1000;
  let callback;
  const changes = [];
  const store = new QuizStore({
    now: () => time,
    schedule: fn => { callback = fn; return 1; },
    cancel: () => {},
    onChange: r => changes.push(r.phase)
  });
  const room = store.create(sampleQuiz);
  return { store, room, changes, advance: ms => { time += ms; }, fire: () => callback() };
}

test('validates quiz and protects host and player sessions', () => {
  const {store, room} = fixture();
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  assert.throws(() => validateQuiz({title:'Bad', questions:[]}));
  assert.throws(() => validateQuiz({...sampleQuiz, questions:[{text:'Q', options:['A','A','B','C'], correctIndex:0}]}));
  assert.throws(() => store.host(room.code, 'wrong'));
  assert.equal(store.host(room.code, room.hostToken), room);
  const p = store.join(room.code.toLowerCase(), 'Alice');
  assert.throws(() => store.join(room.code, 'alice'));
  assert.throws(() => store.player(room.code, p.id, 'wrong'));
  assert.equal(store.player(room.code, p.id, p.secret), p);
});

test('authoritative timing, single answer, scoring, reveal and reconnect', () => {
  const {store, room, advance, fire, changes} = fixture();
  const fast = store.join(room.code, 'Fast');
  const slow = store.join(room.code, 'Slow');
  const late = store.join(room.code, 'Late');
  const wrong = store.join(room.code, 'Wrong');
  assert.throws(() => store.answer(room, fast, 0, 1));
  store.open(room);
  assert.equal(room.deadline, 11000);
  assert.equal(store.publicState(room).question.correctIndex, undefined);
  assert.deepEqual(store.answer(room, fast, 0, 1), {option:1});
  assert.throws(() => store.answer(room, fast, 0, 1), /already/);
  assert.throws(() => store.answer(room, slow, 0, 9), /Invalid/);
  advance(5000);
  store.answer(room, slow, 0, 1);
  store.answer(room, wrong, 0, 0);
  assert.equal(store.privateState(room, fast).score, 0);
  assert.equal(store.privateState(room, fast).answer.correct, undefined);
  assert.throws(() => store.open(room), /Wait/);
  advance(5000);
  assert.throws(() => store.answer(room, late, 0, 1), /deadline/);
  fire();
  assert.equal(room.phase, 'reveal');
  assert.equal(fast.score, 1000);
  assert.equal(slow.score, 750);
  assert.equal(wrong.score, 0);
  assert.equal(store.publicState(room).question.correctIndex, 1);
  assert.equal(store.publicState(room).leaderboard[0].username, 'Fast');
  assert.equal(store.privateState(room, store.player(room.code, fast.id, fast.secret)).score, 1000);
  assert.throws(() => store.answer(room, late, 0, 1));
  store.open(room);
  assert.equal(store.privateState(room, fast).answer, null);
  assert.throws(() => store.answer(room, fast, 0, 1));
  store.finish(room);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(changes, ['question','reveal','question','reveal','finished']);
  assert.throws(() => store.join(room.code, 'New player'));
  assert.equal(QUESTION_MS, 10000);
});

test('all questions advance to final results', () => {
  const {store, room, fire} = fixture();
  for (let i = 0; i < sampleQuiz.questions.length; i++) {
    store.open(room);
    assert.equal(room.index, i);
    fire();
  }
  store.open(room);
  assert.equal(room.phase, 'finished');
  assert.throws(() => store.open(room));
});
