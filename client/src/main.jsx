import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import { Activity, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle2, ChevronRight, ClipboardList, Copy, Crown, Edit3, Gamepad2, Layers3, LayoutDashboard, ListChecks, LogIn, Play, Plus, Radio, RefreshCw, Sparkles, Timer, Trash2, Trophy, Users, X, Zap } from 'lucide-react';
import './style.css';

const socket = io({ autoConnect: false });
const HOST_KEY = 'quizpulse.host.v1';
const PLAYER_KEY = 'quizpulse.player.v1';
const isPlayer = window.location.pathname.startsWith('/play');
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, value) => { try { value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key); } catch {} };
const request = (event, data = {}) => new Promise((resolve, reject) => {
  if (!socket.connected) return reject(new Error('Connection unavailable. Please try again.'));
  socket.timeout(8000).emit(event, data, (err, result) => {
    if (err) reject(new Error('The server did not respond. Please try again.'));
    else if (!result?.ok) reject(new Error(result?.error || 'Request failed.'));
    else resolve(result);
  });
});

function Brand() {
  return <div className="brand"><span className="brand-icon"><Activity size={24} strokeWidth={2.8}/></span><span>Quiz<span className="brand-accent">Pulse</span></span></div>;
}
function HeroArt() {
  return <svg className="hero-art" viewBox="0 0 340 220" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="tile" x1="100" y1="20" x2="240" y2="200" gradientUnits="userSpaceOnUse"><stop stopColor="#a98cff"/><stop offset=".52" stopColor="#7155ea"/><stop offset="1" stopColor="#4033aa"/></linearGradient>
      <linearGradient id="edge" x1="90" y1="10" x2="240" y2="210"><stop stopColor="#dbcfff"/><stop offset="1" stopColor="#7762e7"/></linearGradient>
      <radialGradient id="glow"><stop stopColor="#7658ff" stopOpacity=".45"/><stop offset="1" stopColor="#7658ff" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="180" cy="112" rx="160" ry="105" fill="url(#glow)"/>
    <g stroke="#a896ff" strokeOpacity=".23" strokeWidth="1"><ellipse cx="175" cy="115" rx="145" ry="65" transform="rotate(-19 175 115)"/><ellipse cx="175" cy="115" rx="118" ry="49" transform="rotate(-19 175 115)"/><path d="M35 151L302 63M82 31L265 193" strokeDasharray="3 6"/></g>
    <g transform="translate(104 38) rotate(-9 71 69)">
      <rect x="5" y="9" width="139" height="137" rx="26" fill="#302475"/>
      <rect width="139" height="137" rx="26" fill="url(#tile)" stroke="url(#edge)" strokeWidth="1.5"/>
      <path d="M26 76H45L55 49L69 97L83 60L94 76H114" stroke="#f2edff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <g transform="translate(244 30) rotate(12)"><rect width="53" height="45" rx="12" fill="#423495" stroke="#9a86ff"/><path d="M15 23l7 7 15-16" stroke="#c9baff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/></g>
    <g transform="translate(48 126) rotate(-12)"><rect width="55" height="40" rx="11" fill="#29235d" stroke="#7967dc"/><path d="M14 25h6v-7h-6zm11 0h6V12h-6zm11 0h6V8h-6z" fill="#a995ff"/></g>
    <circle cx="65" cy="66" r="4" fill="#a692ff"/><circle cx="278" cy="151" r="4" fill="#8a77ff"/><path d="M228 185v10m-5-5h10M89 38v8m-4-4h8" stroke="#a692ff" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}
function Shell({ children, connected, active, hasHost }) {
  const links = [
    { href: '/', icon: LayoutDashboard, label: 'Host studio', id: 'host' },
    { href: '/play', icon: Gamepad2, label: 'Join a game', id: 'player' }
  ];
  return <div className="app-shell">
    <aside className="sidebar">
      <a href="/" className="brand-link"><Brand/></a>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav">{links.map(({href, icon: Icon, label, id}) =>
        <a key={id} className={active === id ? 'nav-link active' : 'nav-link'} href={href}><Icon size={19}/><span>{label}</span>{active === id && <span className="nav-dot"/>}</a>)}</nav>
      <div className="side-bottom"><div className="side-card"><div className="side-card-icon"><Radio size={18}/></div><div><strong>Live environment</strong><small>QuizPulse studio</small></div></div></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="mobile-brand"><Brand/></div><div className="crumb"><span>Workspace</span><ChevronRight size={15}/><strong>{active === 'host' ? 'Host studio' : 'Join a game'}</strong></div>
        <div className="top-right"><span className={'connection ' + (connected ? '' : 'offline')}><i/>{connected ? 'Server connected' : 'Connecting'}</span><span className="avatar">{active === 'host' ? 'H' : 'P'}</span></div>
      </header>
      <main className="content">{children}</main>
    </div>
    <div className="mobile-nav"><a href="/" className={active === 'host' ? 'selected' : ''}><LayoutDashboard size={19}/>Host</a><a href="/play" className={active === 'player' ? 'selected' : ''}><Gamepad2 size={19}/>Join</a></div>
  </div>;
}
function Modal({ children, close, title }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return <div className="overlay" onMouseDown={close}><section role="dialog" aria-modal="true" aria-label={title} className="modal" onMouseDown={e => e.stopPropagation()}>
    <div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Close"><X size={19}/></button></div>{children}
  </section></div>;
}
const emptyQuestion = () => ({ text: '', options: ['', '', '', ''], correctIndex: 0 });
function QuestionEditor({ question, onSave, onClose }) {
  const [draft, setDraft] = useState(() => structuredClone(question || emptyQuestion()));
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    if (!draft.text.trim() || draft.options.some(o => !o.trim()) || new Set(draft.options.map(o => o.trim().toLowerCase())).size !== 4) {
      setError('Enter a question and four distinct answers.'); return;
    }
    onSave({ ...draft, text: draft.text.trim(), options: draft.options.map(o => o.trim()) });
  }
  return <Modal title={question ? 'Edit question' : 'Add question'} close={onClose}><form onSubmit={submit} className="form-stack">
    <label>Question<input autoFocus maxLength={300} value={draft.text} onChange={e => setDraft({...draft, text: e.target.value})} placeholder="Enter your question" required/></label>
    <div className="field-label">Answers <span>Choose the correct option</span></div>
    {draft.options.map((o, i) => <div className="edit-option" key={i}><input type="radio" name="correct" aria-label={'Correct answer ' + (i+1)} checked={draft.correctIndex === i} onChange={() => setDraft({...draft, correctIndex: i})}/><input maxLength={120} required value={o} placeholder={'Answer ' + (i+1)} onChange={e => setDraft({...draft, options: draft.options.map((x,j) => j === i ? e.target.value : x)})}/></div>)}
    {error && <p className="error">{error}</p>}<button className="primary" type="submit"><Check size={17}/>Save question</button>
  </form></Modal>;
}
function Studio({ quiz, setQuiz, create, busy }) {
  const [editing, setEditing] = useState(null);
  const [titleEdit, setTitleEdit] = useState(false);
  const listRef = useRef(null);
  function saveQuestion(q) {
    setQuiz(prev => ({...prev, questions: editing === 'new' ? [...prev.questions, q] : prev.questions.map((x,i) => i === editing ? q : x)}));
    setEditing(null);
  }
  return <>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> LIVE QUIZ STUDIO</div>
        <h1>Bring your quiz to life.</h1><p>Host a real-time quiz, invite your players, and watch the leaderboard come alive.</p>
        <div className="hero-actions"><button className="primary" onClick={create} disabled={busy || !quiz?.questions.length}><Play size={17} fill="currentColor"/>Create live room</button>
        <button className="secondary" onClick={() => listRef.current?.scrollIntoView({behavior:'smooth'})}><ListChecks size={17}/>View questions</button></div>
      </div><HeroArt/>
    </section>
    <div className="metric-grid">
      <Metric icon={ClipboardList} tone="violet" label="Questions" value={quiz?.questions.length ?? '—'} detail="In your quiz"/>
      <Metric icon={Timer} tone="blue" label="Time limit" value="10 sec" detail="Per question"/>
      <Metric icon={Zap} tone="amber" label="Max points" value="1,000" detail="Per correct answer"/>
    </div>
    <section className="panel question-panel" ref={listRef}>
      <div className="panel-heading"><div className="heading-icon"><Layers3 size={21}/></div><div className="heading-text"><div className="overline">QUIZ CONTENT</div><h2>Question bank</h2></div>
        <button className="secondary small" onClick={() => setEditing('new')} disabled={!quiz || quiz.questions.length >= 100}><Plus size={16}/>Add question</button></div>
      {quiz ? <>
        <div className="quiz-title"><div><span className="muted">Current quiz</span>{titleEdit ? <input autoFocus maxLength={100} value={quiz.title} onChange={e => setQuiz({...quiz, title:e.target.value})} onBlur={() => setTitleEdit(false)} onKeyDown={e => e.key === 'Enter' && setTitleEdit(false)}/> : <strong>{quiz.title}</strong>}</div>
          <button className="icon-button" aria-label="Edit quiz title" onClick={() => setTitleEdit(!titleEdit)}><Edit3 size={16}/></button></div>
        <div className="question-list">{quiz.questions.map((q, i) => <div className="question-row" key={i}>
          <span className="number">{String(i+1).padStart(2,'0')}</span><div className="question-info"><strong>{q.text}</strong><small>Multiple choice <span>·</span> 4 options</small></div>
          <button className="icon-button" aria-label={'Edit question ' + (i+1)} onClick={() => setEditing(i)}><Edit3 size={16}/></button>
          <button className="icon-button delete" disabled={quiz.questions.length === 1} aria-label={'Delete question ' + (i+1)} onClick={() => setQuiz({...quiz, questions:quiz.questions.filter((_,j) => j !== i)})}><Trash2 size={16}/></button>
        </div>)}</div>
      </> : <p className="muted">Loading sample quiz…</p>}
    </section>
    {editing !== null && <QuestionEditor question={editing === 'new' ? null : quiz.questions[editing]} onSave={saveQuestion} onClose={() => setEditing(null)}/>}
  </>;
}
function Metric({icon: Icon, tone, label, value, detail}) {
  return <div className="metric"><div className={'metric-icon ' + tone}><Icon size={21}/></div><div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></div>;
}
function Countdown({ deadline, serverNow }) {
  const offset = useRef(0);
  const [remaining, setRemaining] = useState(10);
  useEffect(() => { offset.current = serverNow - Date.now(); }, [serverNow]);
  useEffect(() => {
    const tick = () => setRemaining(deadline ? Math.max(0, Math.min(10, (deadline - Date.now() - offset.current) / 1000)) : 0);
    tick(); const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [deadline, serverNow]);
  return <div className="countdown"><div className="count-label"><Timer size={17}/><strong>{Math.ceil(remaining)}s</strong></div><div className="track"><div style={{width: remaining * 10 + '%'}}/></div></div>;
}
function Leaderboard({ players = [], title = 'Leaderboard' }) {
  return <section className="panel leaderboard"><div className="panel-heading"><div className="heading-icon gold"><Trophy size={21}/></div><div className="heading-text"><div className="overline">STANDINGS</div><h2>{title}</h2></div></div>
    {players.length ? <div className="ranking">{players.map(p => <div className="rank-row" key={p.id}>
      <span className={'rank rank-' + p.rank}>{p.rank <= 3 ? <Crown size={16}/> : '#' + p.rank}</span><strong>{p.username}</strong><span className="score">{p.score.toLocaleString()} <small>pts</small></span>
    </div>)}</div> : <div className="empty"><Users size={24}/><p>No scores yet.</p></div>}
  </section>;
}
function QuestionCard({ state, player, answer, host }) {
  const q = state.question;
  if (!q) return null;
  const reveal = state.phase === 'reveal';
  return <section className="panel live-question">
    <div className="live-meta"><span className="pill"><Radio size={14}/>{reveal ? 'Answer revealed' : 'Question live'}</span><span className="muted">Question {state.index + 1} of {state.total}</span></div>
    {!reveal && <Countdown deadline={state.deadline} serverNow={state.serverNow}/>}
    <h2>{q.text}</h2>
    <div className="answer-grid">{q.options.map((o,i) => {
      const chosen = player?.answer?.option === i;
      const correct = reveal && q.correctIndex === i;
      return <button key={i} className={'answer-option ' + (correct ? 'correct ' : '') + (chosen ? 'chosen ' : '') + (reveal && chosen && !correct ? 'incorrect' : '')}
        disabled={host || reveal || !!player?.answer} onClick={() => answer?.(i)}>
        <span className="letter">{'ABCD'[i]}</span><span>{o}</span>{correct && <CheckCircle2 size={18}/>}
      </button>;
    })}</div>
    {!host && player?.answer && <p className="answer-note"><CheckCircle2 size={17}/>{reveal ? (player.answer.correct ? 'Correct! +' + player.answer.points + ' points' : 'That answer was incorrect.') : 'Answer locked in. Results appear when time ends.'}</p>}
    {!host && reveal && !player?.answer && <p className="muted">Time is up for this question.</p>}
  </section>;
}
function RoomScreen({ state, player, stats, host, action, answer, reset, busy }) {
  const [copyStatus, setCopyStatus] = useState('');
  const joinUrl = new URL('/play', window.location.origin);
  joinUrl.searchParams.set('code', state.code);
  async function copy() {
    const url = joinUrl.href;
    setCopyStatus('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(url);
      setCopyStatus('copied');
      return;
    } catch {
      // Clipboard API may be unavailable on HTTP network addresses.
    }
    const previousFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    try {
      field.select();
      field.setSelectionRange(0, field.value.length);
      if (document.execCommand('copy')) {
        setCopyStatus('copied');
      } else {
        setCopyStatus('manual');
      }
    } catch {
      setCopyStatus('manual');
    } finally {
      field.remove();
      previousFocus?.focus();
    }
  }
  const finished = state.phase === 'finished';
  return <>
    <div className="page-heading"><div><div className="eyebrow"><Radio size={14}/> {finished ? 'QUIZ COMPLETE' : host ? 'HOST CONTROL' : 'PLAYER SESSION'}</div>
      <h1>{finished ? 'Final results' : state.phase === 'lobby' ? 'Game lobby' : 'Live quiz'}</h1><p>{state.title}</p></div>
      {finished && <button className="secondary" onClick={reset}><RefreshCw size={16}/> {host ? 'Back to studio' : 'Leave game'}</button>}
    </div>
    {finished ? <>
      <div className="result-banner"><div className="result-icon"><Trophy size={30}/></div><div><div className="overline">QUIZ COMPLETE</div><h2>{host ? (state.leaderboard[0]?.username || 'No players') : (player?.username || 'Player')}</h2><p>{host ? 'Top of the leaderboard' : 'Your score · ' + (player?.score || 0).toLocaleString() + ' points'}</p></div></div>
      <Leaderboard players={state.leaderboard} title="Final leaderboard"/>
    </> : state.phase === 'lobby' ? <div className="lobby-layout">
      <section className="panel lobby-card"><div className="heading-icon"><LogIn size={21}/></div><div className="overline">ROOM CODE</div><div className="room-code">{state.code}</div>
        <p>{host ? 'Share this code with your players to get started.' : 'You’re in! Waiting for the host to start the quiz.'}</p>
        {host && <><button className="secondary" onClick={copy}><Copy size={16}/>{copyStatus === 'copied' ? 'Link copied' : 'Copy join link'}</button>
          <div role="status" aria-live="polite">
            {copyStatus === 'copied' && <p className="answer-note"><CheckCircle2 size={17}/>Player join link copied to clipboard.</p>}
            {copyStatus === 'manual' && <><p>Could not copy automatically. Select and copy this join link.</p>
              <input aria-label="Player join link" readOnly value={joinUrl.href} onFocus={e => e.target.select()}/></>}
          </div>
          <button className="primary" disabled={busy || !state.playerCount} onClick={() => action('host:next')}><Play size={16} fill="currentColor"/>Start quiz</button></>}
      </section>
      <section className="panel"><div className="panel-heading"><div className="heading-icon"><Users size={20}/></div><div className="heading-text"><div className="overline">LOBBY</div><h2>Players ({state.playerCount})</h2></div></div>
        {host ? (stats?.players?.length ? stats.players.map(p => <div className="rank-row" key={p.id}><span className={'presence ' + (p.online ? 'online' : '')}/><strong>{p.username}</strong><span className="muted">{p.online ? 'Connected' : 'Offline'}</span></div>) : <div className="empty"><Users size={25}/><p>Waiting for players to join.</p></div>) :
          <div className="empty"><CheckCircle2 size={25}/><p>Joined as {player?.username}.</p></div>}
      </section>
    </div> : <>
      <QuestionCard state={state} player={player} host={host} answer={answer}/>
      {host && <div className="control-bar"><span className="muted">{stats?.answeredCount ?? state.answeredCount} / {state.playerCount} answered</span>
        <div className="button-row"><button className="secondary" disabled={busy} onClick={() => { if (window.confirm('End the quiz now?')) action('host:finish'); }}>End quiz</button>
          <button className="primary" disabled={busy || state.phase !== 'reveal'} onClick={() => action('host:next')}>{state.index + 1 === state.total ? 'Show results' : 'Next question'}<ArrowRight size={17}/></button></div></div>}
      {state.phase === 'reveal' && <Leaderboard players={state.leaderboard}/>}
    </>}
  </>;
}
function JoinForm({ join, busy }) {
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code')?.toUpperCase() || '');
  const [name, setName] = useState('');
  return <><div className="page-heading"><div><div className="eyebrow"><Gamepad2 size={14}/> PLAYER PORTAL</div><h1>Join a game</h1><p>Enter your room code and choose a player name.</p></div></div>
    <section className="panel join-panel"><div className="heading-icon"><LogIn size={22}/></div>
      <form className="form-stack" onSubmit={e => {e.preventDefault(); join(code, name);}}>
        <label>Room code<input className="code-input" required minLength={6} maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} placeholder="ABC123"/></label>
        <label>Player name<input required minLength={2} maxLength={24} value={name} onChange={e => setName(e.target.value)} placeholder="Your name"/></label>
        <button className="primary" disabled={busy} type="submit">Join room <ArrowRight size={17}/></button>
      </form>
    </section></>;
}
function App() {
  const [connected, setConnected] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [state, setState] = useState(null);
  const [player, setPlayer] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stateRef = useRef(null);
  const mode = useRef(isPlayer ? 'player' : 'host');
  function applyState(next) {
    const previous = stateRef.current;
    if (previous && (previous.code !== next.code || previous.index !== next.index)) {
      setPlayer(p => p ? {...p, answer:null} : p);
    }
    stateRef.current = next;
    setState(next);
  }
  function applyReply(reply) {
    if (reply.state) applyState(reply.state);
    if (reply.player) setPlayer(reply.player);
    if (reply.stats) setStats(reply.stats);
  }
  useEffect(() => {
    if (!isPlayer) fetch('/api/sample').then(r => {if (!r.ok) throw Error(); return r.json();}).then(setQuiz).catch(() => setError('Could not load the sample quiz. Refresh to retry.'));
    async function connect() {
      setConnected(true);
      const credentials = read(isPlayer ? PLAYER_KEY : HOST_KEY);
      if (!credentials) return;
      try { applyReply(await request(isPlayer ? 'player:resume' : 'host:resume', credentials)); }
      catch (e) { save(isPlayer ? PLAYER_KEY : HOST_KEY, null); setError(e.message); }
    }
    const disconnect = () => setConnected(false);
    const onState = next => { if (stateRef.current?.code === next.code) applyState(next); };
    const onPlayer = next => setPlayer(next);
    const onStats = next => setStats(next);
    socket.on('connect', connect);
    socket.on('disconnect', disconnect);
    socket.on('state', onState);
    socket.on('player:state', onPlayer);
    socket.on('host:stats', onStats);
    socket.connect();
    return () => {
      socket.off('connect', connect); socket.off('disconnect', disconnect); socket.off('state', onState);
      socket.off('player:state', onPlayer); socket.off('host:stats', onStats); socket.disconnect();
    };
  }, []);
  async function run(fn) {
    setBusy(true); setError('');
    try { await fn(); } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  function create() { run(async () => {
    const reply = await request('host:create', {quiz});
    save(HOST_KEY, {code: reply.code, hostToken: reply.hostToken}); applyReply(reply);
  }); }
  function join(code, username) { run(async () => {
    const reply = await request('player:join', {code, username});
    save(PLAYER_KEY, reply.credentials); applyReply(reply);
  }); }
  function action(event) { run(async () => { await request(event); }); }
  function answer(option) { if (busy) return; run(async () => {
    const reply = await request('player:answer', {index: stateRef.current.index, option});
    setPlayer(p => p ? {...p, answer:reply.answer} : p);
  }); }
  function reset() {
    save(isPlayer ? PLAYER_KEY : HOST_KEY, null);
    window.location.href = isPlayer ? '/play' : '/';
  }
  return <Shell connected={connected} active={mode.current}>
    {error && <div className="alert" role="alert">{error}<button className="icon-button" onClick={() => setError('')} aria-label="Dismiss"><X size={16}/></button></div>}
    {state ? <RoomScreen state={state} player={player} stats={stats} host={!isPlayer} action={action} answer={answer} reset={reset} busy={busy}/> :
      isPlayer ? <JoinForm join={join} busy={busy || !connected}/> : <Studio quiz={quiz} setQuiz={setQuiz} create={create} busy={busy || !connected}/>}
    {state && !(!isPlayer && state.phase === 'finished') && <div className="leave-row"><button className="text-button" onClick={reset}><ArrowLeft size={15}/>{isPlayer ? 'Leave session' : 'Return to studio'}</button></div>}
  </Shell>;
}

createRoot(document.getElementById('root')).render(<App/>);
