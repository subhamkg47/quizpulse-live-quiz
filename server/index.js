import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { QuizStore } from './game.js';
import { sampleQuiz } from './sample.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createQuizServer() {
  const app = express();
  const server = createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 1e6 });
  const store = new QuizStore();

  function publish(r) {
    const state = store.publicState(r);
    io.to('room:' + r.code).emit('state', state);
    io.to('host:' + r.code).emit('host:stats', {
      players: store.leaderboard(r), answeredCount: state.answeredCount
    });
    if (r.phase === 'reveal' || r.phase === 'finished') {
      const ranks = new Map(store.leaderboard(r).map(p => [p.id, p.rank]));
      for (const p of r.players.values()) {
        if (p.connections.size) io.to([...p.connections]).emit('player:state', store.privateState(r, p, ranks));
      }
    }
  }
  store.onChange = publish;

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/sample', (_req, res) => res.json(sampleQuiz));
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(root, 'dist')));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(root, 'dist/index.html')));
  }

  io.on('connection', socket => {
    const handle = (name, fn) => socket.on(name, (data, ack) => {
      if (typeof ack !== 'function') return;
      try { ack({ ok: true, ...fn(data || {}) }); }
      catch (e) { ack({ ok: false, error: e.message || 'Request failed.' }); }
    });
    function leave() {
      if (socket.data.player) {
        const p = socket.data.player;
        p.connections.delete(socket.id);
        socket.data.player = null;
      }
      if (socket.data.code) {
        socket.leave('room:' + socket.data.code);
        socket.leave('host:' + socket.data.code);
      }
      socket.data.code = null;
      socket.data.host = false;
    }
    function attachHost(r) {
      leave();
      socket.data.code = r.code;
      socket.data.host = true;
      socket.join('room:' + r.code);
      socket.join('host:' + r.code);
      return { code: r.code, hostToken: r.hostToken, state: store.publicState(r),
        stats: { players: store.leaderboard(r), answeredCount: store.publicState(r).answeredCount } };
    }
    function attachPlayer(r, p) {
      leave();
      socket.data.code = r.code;
      socket.data.player = p;
      p.connections.add(socket.id);
      socket.join('room:' + r.code);
      publish(r);
      return { credentials: { code: r.code, id: p.id, secret: p.secret },
        state: store.publicState(r), player: store.privateState(r, p) };
    }
    function currentHost() {
      if (!socket.data.host) throw new Error('Host access required.');
      return store.room(socket.data.code);
    }
    handle('host:create', data => attachHost(store.create(data.quiz)));
    handle('host:resume', data => attachHost(store.host(data.code, data.hostToken)));
    handle('host:next', () => { store.open(currentHost()); return {}; });
    handle('host:finish', () => { store.finish(currentHost()); return {}; });
    handle('player:join', data => {
      const r = store.room(data.code);
      return attachPlayer(r, store.join(r.code, data.username));
    });
    handle('player:resume', data => {
      const r = store.room(data.code);
      return attachPlayer(r, store.player(r.code, data.id, data.secret));
    });
    handle('player:answer', data => {
      if (!socket.data.player) throw new Error('Join a room first.');
      const r = store.room(socket.data.code);
      const answer = store.answer(r, socket.data.player, data.index, data.option);
      publish(r);
      return { answer };
    });
    socket.on('disconnect', () => {
      const code = socket.data.code;
      socket.data.player?.connections.delete(socket.id);
      if (code && store.rooms.has(code)) publish(store.room(code));
    });
  });

  return { app, server, io, store, close: async () => {
    store.dispose();
    await new Promise(resolve => io.close(resolve));
  } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server } = createQuizServer();
  const port = Number(process.env.PORT || 3001);
  server.listen(port, '0.0.0.0', () => console.log('QuizPulse server listening on ' + port));
}
