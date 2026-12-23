# QuizPulse

QuizPulse is a live, host-led multiple-choice quiz. Hosts build a question bank, create a room, and advance questions. Players join with a code, answer during a server-controlled ten-second window, and see scores and standings after each reveal.

## Requirements

- Node.js 20.19+ or 22.12+ and npm
- Two browser tabs or devices for a host and player

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite development server proxies API and Socket.IO traffic to Express on port 3001. Both ports must be available. The backend runs without a file watcher, so restart `npm run dev` after editing server files.

For a production-style local run

```bash
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001). Set `PORT` to change the production server port. The production server serves the built frontend and Socket.IO on the same origin.

## Play

1. On **Host studio**, use the sample quiz or edit its title and questions. Each question needs four distinct options and one correct answer.
2. Select **Create live room**. Share the code or copy the join link.
3. Open the join link in another tab or device. Enter a player name and join.
4. Select **Start quiz** on the host screen. Each question stays open for ten seconds. Players can submit once.
5. At the deadline, the answer and updated leaderboard appear. Select **Next question** to continue, then **Show results** after the last question.
6. Refresh a player or host tab to reconnect. The browser stores the session credentials locally. The server restores the current phase, answer and score while its process remains running.

For another device on the same network, open the host's LAN address on port 5173 in development or port 3001 in production. Copy the link from the host browser using that address. Firewalls must allow the relevant port. Localhost links only work on the device that opened them.

## Rules and implementation

- The server records the deadline and checks it on every answer. Client countdowns are display-only.
- Answers are bound to the active question and authenticated player session. Duplicate, invalid and late submissions are rejected.
- Correct answers earn `round(1000 × (0.5 + 0.5 × remainingMilliseconds / 10000))` points. Incorrect and missing answers earn zero. Points are committed at reveal, so correctness is not disclosed while a question is open.
- Standings sort by score, then username for deterministic ties. Public standings show the top 100. The host sees the room's player list.
- Socket.IO carries room state and events. Random host tokens authorize host controls. Players have a persistent random ID and a separate secret for reconnect.
- Rooms, answers and scores live in memory. A server restart loses them. Browser storage contains bearer credentials and should be treated as private. This MVP has no accounts, durable database, rate limiting or production abuse protection.

## Verification

```bash
npm test
npm run build
```

The tests cover validation, authorization, deadline boundaries, duplicate rejection, speed scoring, transitions, reconnect, and a real Socket.IO session with a ten-second question. The integration test opens a local ephemeral port. No 100,000-player load test has been performed.

## Project layout

- `client/src/` — React screens and responsive styling
- `server/game.js` — room state, validation, scoring and deadlines
- `server/index.js` — Express, Socket.IO and session handlers
- `server/sample.js` — editable sample quiz
- `tests/` — unit and socket integration tests

## Scaling design for 100,000 simultaneous players

The following is a proposed architecture. The in-memory MVP has not been validated at this scale.

1. **Connection tier.** Run multiple Socket.IO gateways behind a load balancer with WebSocket support. Configure sticky sessions when HTTP polling is enabled, and use a shared Socket.IO adapter for cross-node room broadcasts.
2. **Room ownership.** Partition rooms across game workers by room code. Route commands to the room owner so a single ordered authority decides phase transitions and deadlines. Use leases and fencing during failover.
3. **Atomic answers.** Store player sessions and answers in a shared durable service. Use an atomic insert keyed by room, question and player to reject duplicates, with server-side deadline checks and idempotent retries.
4. **Fan-out and rankings.** Broadcast one compact question or reveal event per room, batch answer counts, and maintain sorted standings in a shared ranking store. Send each player only their own result and a bounded leaderboard.
5. **Recovery and security.** Persist room transitions and score events, checkpoint state, and replay after worker failure. Add TLS, scoped expiring credentials, join and answer rate limits, input validation and monitoring.
6. **Capacity validation.** Model concurrent rooms, peak answer bursts and network egress. Run staged distributed load tests with realistic reconnects and slow clients. Monitor event-loop lag, p95/p99 answer latency, dropped connections and recovery time before setting capacity limits.
