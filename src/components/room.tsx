'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  Copy,
  Eye,
  MoveHorizontal,
  Home,
  LoaderCircle,
  MessageCircle,
  QrCode,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '@/lib/api';
import type { RevealResult, RoomView } from '@/domain/types';
import { Avatar, Burst, LocalLabel, Logo } from './brand';

import { nearby, roundTalk } from '@/domain/round-talk';

export function Room({ id }: { id: string }) {
  const [prediction, setPrediction] = useState<{ room: string; round: number; yes: boolean } | null>(
    null,
  );
  const [view, setView] = useState<RoomView | null>(null),
    [error, setError] = useState(''),
    [loadError, setLoadError] = useState(''),
    [busy, setBusy] = useState(false),
    [text, setText] = useState(''),
    [value, setValue] = useState(50),
    [share, setShare] = useState(false),
    [copied, setCopied] = useState(false),
    [url, setUrl] = useState('');
  const refresh = useCallback(async () => {
    try {
      const data = await api<RoomView>(`/api/rooms/${id}`);
      setView((old) => (!old || old.room.version <= data.room.version ? data : old));
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [id]);
  const [hostAway, setHostAway] = useState(false);
  const backend = view?.backend;
  const realtime = backend === 'firebase' || backend === 'emulator';
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    const wake = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    const timer = setInterval(wake, realtime ? 30000 : backend ? 1000 : 5000);
    if (!realtime)
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', wake);
        window.removeEventListener('online', wake);
      };
    const events = new EventSource(`/api/rooms/${id}/events`);
    let lastSeen = Date.now();
    events.addEventListener('version', () => void refresh());
    events.addEventListener('heartbeat', (e) => {
      if (Number(e.data) > 0) lastSeen = Number(e.data);
      setHostAway(Date.now() - lastSeen > 45000);
    });
    events.addEventListener('ping', (e) => setHostAway(Number(e.data) - lastSeen > 45000));
    events.onerror = () => {
      if (events.readyState === EventSource.CLOSED) void refresh();
    };
    return () => {
      events.close();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [backend, realtime, id, refresh]);
  useEffect(() => {
    setUrl(`${window.location.origin}/join?code=${id}`);
  }, [id]);
  useEffect(() => {
    setText('');
    setValue(50);
    setError('');
  }, [view?.room.roundIndex]);
  async function action(name: string, body?: unknown) {
    if (!view) return;
    setBusy(true);
    setError('');
    try {
      const data = await api<RoomView>(
        `/api/rooms/${id}/${name}`,
        body ?? { expectedVersion: view.room.version },
      );
      setView((old) => (!old || old.room.version <= data.room.version ? data : old));
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('無法自動複製，請從分享視窗選取連結。');
    }
  }
  if (!view)
    return (
      <>
        <header className="nav">
          <Logo />
        </header>
        <main className="loading-page">
          {loadError ? (
            <>
              <h1>還沒找到你的座位。</h1>
              <p role="alert">{loadError}</p>
              <Link className="button button-orange" href={`/join?code=${id}`}>
                加入房間
                <ArrowRight size={18} />
              </Link>
              <Link href="/" className="back-link">
                回首頁
              </Link>
            </>
          ) : (
            <>
              <LoaderCircle className="spin" />
              <p>正在打開房間…</p>
            </>
          )}
        </main>
      </>
    );
  const { room, me } = view;
  const question = room.currentQuestion,
    index = room.roundIndex ?? 0;
  const talk =
    room.result && question ? roundTalk(question, room.result, room.players.length, room.source) : null;
  const guess = prediction?.room === id && prediction.round === index ? prediction.yes : null;
  const actual = room.result ? nearby(room.result, me.playerId) : null;
  const matches = view.history.filter(
    (h) => h.result.game === 'mind_match' && h.result.groups.some((g) => g.playerIds.length > 1),
  ).length;
  const current = ['lobby', 'preview', 'generating'].includes(room.phase) ? 0 : index + 1;
  const names = (ids: string[]) =>
    ids.map((id) => room.players.find((p) => p.id === id)?.nickname ?? '玩家').join('、');
  return (
    <>
      <header className="nav room-nav">
        <Logo />
        <div className="nav-right">
          {room.mode === 'demo' && <span className="mode-label">展示模式 · 含模擬玩家</span>}
          <span className="room-code-label">
            ROOM <strong>{id}</strong>
          </span>
          <button
            className="icon-button share-trigger"
            onClick={() => setShare(true)}
            aria-label="分享房間"
          >
            <QrCode size={22} />
          </button>
        </div>
      </header>
      <main className="room-shell">
        <aside className="room-sidebar">
          <div className="session-label">
            <span className="status-dot" />
            THE GOOD COMPANY CLUB
          </div>
          <h2>{room.phase === 'finished' ? '這一局的回憶。' : '你的破冰小客廳。'}</h2>
          <p className="muted sidebar-description">放輕鬆，每個答案都是話題的開始。</p>
          <div className="player-panel">
            <div className="panel-label">
              <span>在場玩家</span>
              <span>
                <Users size={15} />
                {room.players.length} / 10
              </span>
            </div>
            <ul className="player-list">
              {room.players.map((p, i) => (
                <li key={p.id}>
                  <Avatar name={p.nickname} index={i} />
                  <span>
                    {p.nickname}
                    {p.id === me.playerId && <small>（你）</small>}
                  </span>
                  {p.simulated ? (
                    <span className="player-tag">模擬</span>
                  ) : p.id === me.playerId && me.isHost ? (
                    <span className="player-tag host-tag">房主</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
          <div className="round-track">
            <div className="panel-label">
              這一局的旅程 <span>{current} / 6</span>
            </div>
            {['默契同步', '價值光譜'].map((name, g) => (
              <div className="track-section" key={name}>
                <span className={`track-icon ${g ? 'teal' : 'orange'}`}>
                  {g ? <MoveHorizontal size="1em" /> : <Burst />}
                </span>
                <div>
                  <strong>{name}</strong>
                  <div className="track-dots">
                    {[0, 1, 2].map((n) => (
                      <span
                        key={n}
                        className={
                          room.phase === 'finished' || current > g * 3 + n + 1
                            ? 'done'
                            : current === g * 3 + n + 1
                              ? 'active'
                              : ''
                        }
                      />
                    ))}
                  </div>
                </div>
                <span className="track-range">{g ? '04—06' : '01—03'}</span>
              </div>
            ))}
          </div>
          <div className="sidebar-bottom">
            <LocalLabel backend={backend} source={room.source} modelId={room.modelId} />
            <p>{realtime ? '房間有效 24 小時，請使用原瀏覽器回來。' : '本機房間重啟後清空。'}</p>
          </div>
        </aside>
        <section className="play-area">
          <div className="play-topline">
            <span>
              <span className="tiny-star">
                <Burst />
              </span>
              {room.phase === 'lobby'
                ? 'GATHER YOUR PEOPLE'
                : room.phase === 'preview'
                  ? 'A PEEK AT THE CONVERSATION'
                  : room.phase === 'finished'
                    ? 'A LITTLE CLOSER NOW'
                    : 'PLAY A LITTLE. TALK A LOT.'}
            </span>
            <span>
              {room.phase === 'lobby'
                ? '等待朋友入座'
                : room.phase === 'preview'
                  ? '題目準備好了'
                  : room.phase === 'finished'
                    ? '六回合完成'
                    : `ROUND ${String(current).padStart(2, '0')} / 06`}
            </span>
          </div>
          {hostAway && !me.isHost && room.phase !== 'finished' && (
            <div className="error-message" role="status">
              暫時收不到房主的連線訊號，請房主用原瀏覽器回到房間。
            </div>
          )}
          {loadError && (
            <div className="error-message" role="status">
              連線暫時中斷：{loadError}，正在重試。
            </div>
          )}
          {(error || room.generationError) && (
            <div className="error-message" role="alert">
              {error || room.generationError}
            </div>
          )}
          {room.phase === 'lobby' && (
            <div className="panel lobby-card">
              <span className="lobby-symbol">☻</span>
              <span className="eyebrow">GOOD COMPANY STARTS HERE.</span>
              <h1>{room.mode === 'demo' ? '暖身局，準備好了。' : '留個位置，等你朋友。'}</h1>
              <p>
                {room.mode === 'demo'
                  ? '三位模擬玩家已入座，接下來一起翻開話題。'
                  : '分享房號或 QR Code，讓同桌的朋友加入。'}
              </p>
              <div className="lobby-code">
                <span>房間代碼</span>
                <strong>{id}</strong>
                <button className="icon-button" aria-label="複製加入連結" onClick={copy}>
                  {copied ? <Check size={19} /> : <Copy size={19} />}
                </button>
              </div>
              {room.mode === 'live' && (
                <button className="button button-outline" onClick={() => setShare(true)}>
                  <QrCode size={18} />
                  顯示加入 QR Code
                </button>
              )}
              <div className="lobby-action">
                {me.isHost ? (
                  <>
                    <button
                      className="button button-orange button-lg"
                      disabled={busy || room.players.length < 2 || !view.generation?.available}
                      onClick={() =>
                        action('generate', { expectedVersion: room.version, source: 'gemini' })
                      }
                    >
                      {busy ? '準備中…' : '用 Gemini 準備話題'}
                      <ArrowRight size={19} />
                    </button>
                    <button
                      className="text-button fallback-button"
                      disabled={busy || room.players.length < 2}
                      onClick={() =>
                        action('generate', { expectedVersion: room.version, source: 'fallback' })
                      }
                    >
                      先用備用題庫
                      <ArrowRight size={15} />
                    </button>
                    <span className="muted">
                      {room.players.length < 2
                        ? '至少需要 2 人，建議 4～10 人一起玩。'
                        : view.generation?.available
                          ? '依聚會情境出六題。免費額度用完時，可選備用題庫。'
                          : '即時 AI 出題未開放，請選擇備用題庫。'}
                    </span>
                  </>
                ) : (
                  <p className="waiting-note">
                    <LoaderCircle size={17} className="spin" />
                    大家到齊後，等待房主準備題目。
                  </p>
                )}
              </div>
            </div>
          )}
          {room.phase === 'generating' && (
            <div className="panel lobby-card generation-card">
              <LoaderCircle size={46} className="spin" />
              <span className="eyebrow">GOOD QUESTIONS TAKE A MOMENT.</span>
              <h1>正在替你們找好話題。</h1>
              <p>
                Gemini 正依聚會情境準備六張卡片，通常需要幾秒至半分鐘。
                <br />
                不需要重複點擊，準備好後會自動顯示。
              </p>
              <span className="source-pill">生成中 · 尚未採用任何題目</span>
            </div>
          )}
          {room.phase === 'preview' && (
            <div className="panel preview-card">
              <span className="eyebrow">SIX CARDS. MANY CONVERSATIONS.</span>
              <h1>今天的話題，剛剛好。</h1>
              <p className="muted">{view.preview?.opening ?? '題目已經備妥，等待房主開始。'}</p>
              <span className="source-pill">
                <Sparkles size={14} />
                {room.source === 'gemini'
                  ? `Gemini 情境生成 · ${room.modelId}`
                  : '備用題庫 · 非即時 AI 生成'}
              </span>
              {view.preview && (
                <div className="preview-list">
                  {view.preview.questions.map((q, i) => (
                    <div key={q.id}>
                      <span className={`preview-number ${q.game === 'spectrum' ? 'teal-bg' : ''}`}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <div>
                        <small>{q.game === 'mind_match' ? '默契同步' : '價值光譜'}</small>
                        <p>{q.question}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {view.generationTrace && view.preview && (
                <details className="generation-trace">
                  <summary>
                    <Sparkles size={15} />
                    查看這次的 AI Prompt 與生成結果
                  </summary>
                  <div className="trace-meta">
                    <span>{room.modelId}</span>
                    <span>{view.generationTrace.promptVersion}</span>
                  </div>
                  <h3>送給模型的 Prompt</h3>
                  <pre>{view.generationTrace.prompt}</pre>
                  <h3>已驗證的生成結果</h3>
                  <pre>
                    {JSON.stringify(
                      { opening: view.preview.opening, questions: view.preview.questions },
                      null,
                      2,
                    )}
                  </pre>
                  <p>
                    題目由 Gemini
                    依情境生成；遊戲規則由程式固定。結構檢查無法保證每一道題目的適切性，房主可先預覽並更換。
                  </p>
                </details>
              )}
              {me.isHost ? (
                <>
                  <div className="preview-actions">
                    <button
                      className="button button-orange button-lg"
                      onClick={() => action('start')}
                      disabled={busy}
                    >
                      人到齊了，開始玩
                      <ArrowRight size={19} />
                    </button>
                    {view.generation?.available && (
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          action('generate', { expectedVersion: room.version, source: 'gemini' })
                        }
                      >
                        <RotateCcw size={15} />
                        換一組 AI 題目
                      </button>
                    )}
                  </div>
                  {room.source === 'gemini' && (
                    <button
                      className="text-button fallback-button"
                      disabled={busy}
                      onClick={() =>
                        action('generate', { expectedVersion: room.version, source: 'fallback' })
                      }
                    >
                      改用備用題庫
                    </button>
                  )}
                </>
              ) : (
                <p className="waiting-note">
                  <LoaderCircle size={17} className="spin" />
                  等待房主開始遊戲…
                </p>
              )}
            </div>
          )}
          {(room.phase === 'answering' || room.phase === 'revealed') && question && (
            <>
              <div className={`question-card ${question.game === 'spectrum' ? 'question-teal' : ''}`}>
                <div className="question-meta">
                  <span>
                    {question.game === 'mind_match' ? (
                      <MessageCircle size={18} />
                    ) : (
                      <MoveHorizontal size={18} />
                    )}
                    {question.game === 'mind_match' ? '默契同步' : '價值光譜'}
                  </span>
                  <span>{room.phase === 'revealed' ? 'THE REVEAL' : 'YOUR TURN'}</span>
                </div>
                <h1>{question.question}</h1>
                {room.phase === 'answering' && (
                  <p>
                    {question.game === 'mind_match'
                      ? '用一個短答案，看看誰和你想到一起。'
                      : '沒有標準答案，選一個最像你的位置。'}
                  </p>
                )}
                <span className="question-deco" aria-hidden="true">
                  {question.game === 'mind_match' ? <Burst /> : <MoveHorizontal size="1em" />}
                </span>
              </div>
              {room.phase === 'answering' && (
                <div className="panel answer-panel">
                  {me.answer ? (
                    <div className="submitted-state">
                      <span className="submitted-check">
                        <CheckCheck size={28} />
                      </span>
                      <h2>你的答案，已經入座。</h2>
                      <p>
                        {me.answer.game === 'mind_match'
                          ? `「${me.answer.text}」`
                          : `你的位置：${me.answer.value}`}
                      </p>
                      <div className="guess-box">
                        <small>揭曉前猜猜看 · 可跳過</small>
                        <h3>
                          {question.game === 'mind_match'
                            ? '有人會跟你寫一樣嗎？'
                            : '有人跟你相差 10 格以內嗎？'}
                        </h3>
                        <div>
                          {[true, false].map((yes) => (
                            <button
                              key={String(yes)}
                              type="button"
                              aria-pressed={guess === yes}
                              onClick={() => setPrediction({ room: id, round: index, yes })}
                            >
                              {yes ? '我猜有' : '我猜沒有'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        action('answers', {
                          roundIndex: room.roundIndex,
                          answer:
                            question.game === 'mind_match'
                              ? { game: 'mind_match', text }
                              : { game: 'spectrum', value },
                        });
                      }}
                    >
                      {question.game === 'mind_match' ? (
                        <>
                          <label className="answer-label" htmlFor="answer">
                            你第一個想到的是？
                          </label>
                          <div className="answer-input-wrap">
                            <input
                              id="answer"
                              className="answer-input"
                              value={text}
                              onChange={(e) => setText(e.target.value)}
                              maxLength={20}
                              required
                              autoComplete="off"
                            />
                            <span>{[...text].length} / 20</span>
                          </div>
                        </>
                      ) : (
                        <div className="spectrum-input">
                          <div className="spectrum-value">
                            {value}
                            <span>/ 100</span>
                          </div>
                          <label className="sr-only" htmlFor="spectrum-answer">
                            你在光譜上的位置
                          </label>
                          <input
                            id="spectrum-answer"
                            type="range"
                            min={0}
                            max={100}
                            value={value}
                            onChange={(e) => setValue(Number(e.target.value))}
                          />
                          <div className="spectrum-endpoints">
                            <span>{question.leftLabel}</span>
                            <span>{question.rightLabel}</span>
                          </div>
                        </div>
                      )}
                      <button
                        className="button button-dark full-width"
                        type="submit"
                        disabled={busy || (question.game === 'mind_match' && !text.trim())}
                      >
                        {busy ? '送出中…' : '鎖定我的答案'}
                        <Check size={18} />
                      </button>
                      <p className="answer-hint">答案揭曉前，只有你自己看得到。</p>
                    </form>
                  )}
                  <div className="submission-progress">
                    <div>
                      <span>
                        {room.submittedCount} / {room.players.length} 人已回答
                      </span>
                      <span>
                        {room.submittedCount === room.players.length
                          ? '全部到齊，準備翻牌！'
                          : '每個人都有自己的節奏。'}
                      </span>
                    </div>
                    <div className="progress-bar">
                      <span style={{ width: `${(room.submittedCount / room.players.length) * 100}%` }} />
                    </div>
                  </div>
                </div>
              )}
              {room.phase === 'revealed' && room.result && (
                <div className="panel result-panel">
                  <div className="result-heading">
                    <span className="eyebrow">
                      {room.submittedCount} / {room.players.length} 人作答
                    </span>
                    <h2>{talk?.headline}</h2>
                    {guess !== null && (
                      <div className="guess-result">
                        {actual === null
                          ? '只有一份回答，這次先不算。'
                          : actual === guess
                            ? '猜中了！'
                            : '跟你猜的不一樣！'}
                        {actual !== null &&
                          (question.game === 'mind_match'
                            ? actual
                              ? ' 有人跟你寫了一樣的答案。'
                              : ' 只有你寫了這個答案。'
                            : actual
                              ? ' 有人跟你相差 10 格以內。'
                              : ' 其他人跟你都差超過 10 格。')}
                      </div>
                    )}
                  </div>
                  <Results result={room.result} view={view} />
                  <div className="follow-up">
                    <MessageCircle size={18} />
                    <div>
                      <small>聊聊看 · 自由分享</small>
                      <p>{talk?.prompt}</p>
                    </div>
                  </div>
                </div>
              )}
              <div className="host-controls">
                {me.isHost ? (
                  room.phase === 'answering' ? (
                    <>
                      <span>
                        {room.submittedCount < room.players.length
                          ? '房主可先揭曉已提交的答案。'
                          : '每個答案都準備好了。'}
                      </span>
                      <button
                        className="button button-orange"
                        disabled={busy || room.submittedCount === 0}
                        onClick={() => action('reveal')}
                      >
                        <Eye size={18} />
                        一起揭曉
                      </button>
                    </>
                  ) : (
                    <>
                      <span>想聊就停一下，也可以直接繼續。</span>
                      <button
                        className="button button-orange"
                        disabled={busy}
                        onClick={() => action('next')}
                      >
                        {index === 5 ? '看看這一局' : '下一張話題'}
                        <ArrowRight size={18} />
                      </button>
                    </>
                  )
                ) : (
                  <p className="waiting-note">
                    <LoaderCircle className="spin" size={16} />
                    {room.phase === 'answering' ? '等待房主揭曉答案。' : '等待房主進入下一回合。'}
                  </p>
                )}
              </div>
            </>
          )}
          {room.phase === 'finished' && (
            <div className="panel finish-card">
              <span className="finish-star">
                <Burst />
              </span>
              <span className="eyebrow">SAME ROOM. A LITTLE CLOSER.</span>
              <h1>
                破冰結束，
                <br />
                聊天才剛開始。
              </h1>
              <p className="muted">哪個答案讓你最意外？挑一題再聊聊。</p>
              <div className="finish-stats">
                <div>
                  <strong>6</strong>
                  <span>個話題</span>
                </div>
                <div>
                  <strong>{room.players.length}</strong>
                  <span>{room.mode === 'demo' ? '位玩家（含模擬）' : '位參與者'}</span>
                </div>
                <div>
                  <strong>{matches}</strong>
                  <span>題有人同答</span>
                </div>
              </div>
              <div className="finish-recap">
                {view.history.map((h, i) => (
                  <details key={i}>
                    <summary>
                      <span>{String(i + 1).padStart(2, '0')}</span>
                      {h.question.question}
                    </summary>
                    <div>
                      {h.result.game === 'mind_match'
                        ? h.result.groups.map((g) => (
                            <p key={g.label}>
                              <strong>{g.label}</strong> · {names(g.playerIds)}
                            </p>
                          ))
                        : h.result.positions.map((p) => (
                            <p key={p.playerId}>
                              {names([p.playerId])} · <strong>{p.value}</strong>
                            </p>
                          ))}
                    </div>
                  </details>
                ))}
              </div>
              <Link className="button button-orange button-lg" href="/">
                <RotateCcw size={18} />
                再開一場好話題
              </Link>
              {room.mode === 'demo' && (
                <p className="source-note">本場為展示模式，包含三位程式模擬玩家。</p>
              )}
            </div>
          )}
          <div className="play-source">
            <LocalLabel backend={backend} source={room.source} modelId={room.modelId} />
          </div>
          <div className="play-footer">
            <span>
              <Burst /> 沒有標準答案，只有你的答案。
            </span>
            <Link href="/">
              <Home size={14} />
              首頁
            </Link>
          </div>
        </section>
      </main>
      {share && (
        <div className="modal-backdrop" onClick={() => setShare(false)}>
          <section
            className="share-panel panel"
            role="dialog"
            aria-modal="true"
            aria-label="分享房間"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon-button close-share"
              onClick={() => setShare(false)}
              aria-label="關閉分享"
            >
              <X />
            </button>
            <span className="eyebrow">COME ON IN.</span>
            <h2>
              把這張入場券，
              <br />
              交給你的朋友。
            </h2>
            <div className="qr-wrap">{url && <QRCodeSVG value={url} size={180} marginSize={2} />}</div>
            <strong className="share-code">{id}</strong>
            <p className="muted small-text">
              {backend === 'firebase'
                ? '請朋友掃描 QR Code 或開啟連結加入。'
                : '本機測試，localhost 連結僅供這台電腦使用。'}
            </p>
            <input
              aria-label="加入連結"
              className="field-input share-url"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button className="button button-dark full-width" onClick={copy}>
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? '連結已複製' : '複製加入連結'}
            </button>
          </section>
        </div>
      )}
    </>
  );
}
function Results({ result, view }: { result: RevealResult; view: RoomView }) {
  const players = view.room.players;
  if (result.game === 'mind_match')
    return (
      <div className="match-groups">
        {result.groups.map((g, i) => (
          <div key={i} className={`match-group ${g.playerIds.length > 1 ? 'matched' : ''}`}>
            <div className="match-title">
              <h3>{g.label}</h3>
              <span>{g.playerIds.length > 1 ? `${g.playerIds.length} 人默契同步` : '獨特的靈感'}</span>
            </div>
            <div className="match-people">
              {g.playerIds.map((id) => {
                const index = players.findIndex((p) => p.id === id);
                const p = players[index];
                return (
                  <span key={id}>
                    <Avatar name={p?.nickname ?? '?'} index={index} small />
                    {p?.nickname}
                    {p?.simulated && <small>模擬</small>}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <div className="spectrum-results">
      <div className="spectrum-ruler" />
      <div className="spectrum-endpoints">
        <span>
          {view.room.currentQuestion?.game === 'spectrum' && view.room.currentQuestion.leftLabel}
        </span>
        <span>
          {view.room.currentQuestion?.game === 'spectrum' && view.room.currentQuestion.rightLabel}
        </span>
      </div>
      <div className="spectrum-player-rows">
        {result.positions.map((p) => {
          const index = players.findIndex((player) => player.id === p.playerId);
          const player = players[index];
          return (
            <div className="spectrum-player-row" key={p.playerId}>
              <span>
                <Avatar name={player?.nickname ?? '?'} index={index} small />
                {player?.nickname}
                {player?.simulated && <small>模擬</small>}
              </span>
              <div className="position-track">
                <span style={{ left: `${p.value}%` }} className={`position-dot avatar-${index % 5}`} />
              </div>
              <strong>{p.value}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}
