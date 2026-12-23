import { randomBytes, randomInt } from 'node:crypto';

export const QUESTION_MS = 10_000;
export const MAX_POINTS = 1000;

const token = () => randomBytes(24).toString('hex');
const fail = (message) => { throw new Error(message); };

export function validateQuiz(input) {
  if (!input || typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 100)
    fail('Enter a quiz title of 1–100 characters.');
  if (!Array.isArray(input.questions) || input.questions.length < 1 || input.questions.length > 100)
    fail('A quiz needs 1–100 questions.');
  const questions = input.questions.map((q) => {
    if (!q || typeof q.text !== 'string' || !q.text.trim() || q.text.trim().length > 300)
      fail('Each question needs 1–300 characters.');
    if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some(o => typeof o !== 'string' || !o.trim() || o.trim().length > 120))
      fail('Each question needs four options of 1–120 characters.');
    const options = q.options.map(o => o.trim());
    if (new Set(options.map(o => o.toLowerCase())).size !== 4) fail('Options must be distinct.');
    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) fail('Select a correct option.');
    return { text: q.text.trim(), options, correctIndex: q.correctIndex };
  });
  return { title: input.title.trim(), questions };
}

export class QuizStore {
  constructor({ now = Date.now, schedule = setTimeout, cancel = clearTimeout, onChange = () => {} } = {}) {
    this.rooms = new Map();
    this.now = now;
    this.schedule = schedule;
    this.cancel = cancel;
    this.onChange = onChange;
  }
  room(code) {
    const r = this.rooms.get(String(code || '').toUpperCase());
    if (!r) fail('Room not found.');
    return r;
  }
  create(quiz) {
    quiz = validateQuiz(quiz);
    if (this.rooms.size >= 10000) fail('Room capacity reached.');
    let code;
    do { code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join(''); }
    while (this.rooms.has(code));
    const r = { code, hostToken: token(), quiz, phase: 'lobby', index: -1, deadline: null, players: new Map(), timer: null, createdAt: this.now() };
    this.rooms.set(code, r);
    return r;
  }
  host(code, secret) {
    const r = this.room(code);
    if (!secret || r.hostToken !== secret) fail('Invalid host session.');
    return r;
  }
  join(code, username) {
    const r = this.room(code);
    if (r.phase === 'finished') fail('This quiz has ended.');
    if (typeof username !== 'string' || !/^[\p{L}\p{N}_ -]{2,24}$/u.test(username.trim()))
      fail('Use 2–24 letters, numbers, spaces, underscores or hyphens.');
    username = username.trim();
    if ([...r.players.values()].some(p => p.username.toLowerCase() === username.toLowerCase())) fail('That username is already in use.');
    if (r.players.size >= 10000) fail('Room is full.');
    const p = { id: token(), secret: token(), username, score: 0, answers: new Map(), connections: new Set() };
    r.players.set(p.id, p);
    return p;
  }
  player(code, id, secret) {
    const r = this.room(code);
    const p = r.players.get(id);
    if (!p || !secret || p.secret !== secret) fail('Invalid player session.');
    return p;
  }
  open(r) {
    if (r.phase !== 'lobby' && r.phase !== 'reveal') fail('Wait until the current question closes.');
    if (r.index + 1 >= r.quiz.questions.length) {
      r.phase = 'finished';
      this.onChange(r);
      return;
    }
    r.index++;
    r.phase = 'question';
    r.deadline = this.now() + QUESTION_MS;
    const index = r.index;
    r.timer = this.schedule(() => {
      if (r.phase === 'question' && r.index === index) this.close(r);
    }, QUESTION_MS);
    r.timer?.unref?.();
    this.onChange(r);
  }
  close(r) {
    if (r.phase !== 'question') return;
    if (r.timer) this.cancel(r.timer);
    r.timer = null;
    for (const p of r.players.values()) p.score += p.answers.get(r.index)?.points || 0;
    r.phase = 'reveal';
    r.deadline = null;
    this.onChange(r);
  }
  finish(r) {
    if (r.phase === 'question') this.close(r);
    if (r.timer) this.cancel(r.timer);
    r.timer = null;
    r.deadline = null;
    r.phase = 'finished';
    this.onChange(r);
  }
  answer(r, p, index, option) {
    const receivedAt = this.now();
    if (r.phase !== 'question' || index !== r.index || receivedAt >= r.deadline) fail('Answer deadline has passed.');
    if (p.answers.has(index)) fail('You have already answered this question.');
    if (!Number.isInteger(option) || option < 0 || option > 3) fail('Invalid answer.');
    const correct = option === r.quiz.questions[index].correctIndex;
    const remaining = Math.max(0, r.deadline - receivedAt);
    const points = correct ? Math.round(MAX_POINTS * (0.5 + 0.5 * remaining / QUESTION_MS)) : 0;
    p.answers.set(index, { option, correct, points });
    return { option };
  }
  leaderboard(r) {
    return [...r.players.values()].sort((a, b) => b.score - a.score || a.username.localeCompare(b.username))
      .map((p, i) => ({ id: p.id, username: p.username, score: p.score, rank: i + 1, online: p.connections.size > 0 }));
  }
  publicState(r) {
    const q = r.quiz.questions[r.index];
    const show = r.phase === 'question' || r.phase === 'reveal';
    const leaderboard = this.leaderboard(r);
    return {
      code: r.code, title: r.quiz.title, phase: r.phase, index: r.index,
      total: r.quiz.questions.length, deadline: r.deadline, serverNow: this.now(),
      question: show && q ? { text: q.text, options: q.options, ...(r.phase === 'reveal' ? { correctIndex: q.correctIndex } : {}) } : null,
      playerCount: r.players.size,
      answeredCount: r.index < 0 ? 0 : [...r.players.values()].filter(p => p.answers.has(r.index)).length,
      leaderboard: r.phase === 'question' || r.phase === 'lobby' ? [] : leaderboard.slice(0, 100)
    };
  }
  privateState(r, p, ranks) {
    const answer = p.answers.get(r.index);
    return { id: p.id, username: p.username, score: p.score,
      rank: ranks ? ranks.get(p.id) : this.leaderboard(r).find(x => x.id === p.id)?.rank,
      answer: answer ? { option: answer.option, ...(r.phase !== 'question' ? { correct: answer.correct, points: answer.points } : {}) } : null };
  }
  dispose() {
    for (const r of this.rooms.values()) if (r.timer) this.cancel(r.timer);
    this.rooms.clear();
  }
}
