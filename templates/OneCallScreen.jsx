'use client';
import { useEffect, useState } from 'react';
import { useOneCall } from 'onecall-kit/react';

const button = 'min-h-11 rounded-lg border px-4 font-semibold cursor-pointer disabled:cursor-default disabled:opacity-50 '
  + 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-500';
const plain = `${button} border-slate-300 dark:border-slate-600 aria-pressed:bg-slate-300 dark:aria-pressed:bg-slate-600`;
const green = `${button} border-emerald-700 bg-emerald-700 text-white`;
const red = `${button} border-red-700 bg-red-700 text-white`;
const label = 'grow basis-40 text-sm';
const input = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-500 px-3 text-base '
  + 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

const errors = {
  offline: 'That user is offline.',
  busy: 'That user is on another call.',
  in_call: 'You are already in a call.',
  not_allowed: 'You cannot contact that user.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  unauthorized: 'Your sign-in was refused.',
  connection_failed: 'Could not reach the server.',
  connection_lost: 'The connection dropped. Try again once you are back online.',
  audio_connection_failed: 'The call could not connect. A firewall may be blocking it.',
  microphone_lost: 'The microphone stopped working.',
};
const explain = (error) => errors[error.code]
  ?? (error.name === 'NotAllowedError' ? 'Allow microphone access to make calls.' : error.message);

function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span aria-hidden="true"> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>;
}

// Styled with Tailwind CSS 4.
// Example: <OneCallScreen serverUrl="http://localhost:3001" authToken={token} />
export default function OneCallScreen({ serverUrl, authToken }) {
  const { status, userId, call, messages, error, startCall, accept, end, toggleMute, sendMessage, loadMessages } =
    useOneCall({ serverUrl, authToken });
  const [peer, setPeer] = useState('');
  const [text, setText] = useState('');
  const ringingMe = call?.incoming && call.state === 'ringing';

  const submit = async (event) => {
    event.preventDefault();
    if (await sendMessage(peer, text)) setText('');
  };

  return (
    <section
      aria-label="Calls and messages"
      className="max-w-md divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white text-slate-900 *:p-4 dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <p className="font-semibold tabular-nums" role="status">
        {call ? `${call.incoming ? 'Call from' : 'Calling'} ${call.peer}: ${call.state}` : `Status: ${status}`}
        {(call?.state === 'connected' || call?.state === 'reconnecting') && <Timer />}
      </p>
      {error && <p className="text-red-700 dark:text-red-300" role="alert">{explain(error)}</p>}

      <div className="flex flex-wrap items-end gap-2">
        {call ? (
          <>
            {ringingMe && <button className={green} onClick={accept}>Accept</button>}
            {!ringingMe && <button className={plain} onClick={toggleMute} aria-pressed={call.muted}>Mute</button>}
            <button className={red} onClick={end}>{ringingMe ? 'Reject' : 'Hang up'}</button>
          </>
        ) : (
          <>
            <label className={label}>User<input className={input} value={peer} onChange={(e) => setPeer(e.target.value)} autoCapitalize="none" /></label>
            <button className={green} disabled={!peer || status !== 'online'} onClick={() => startCall(peer)}>Call</button>
          </>
        )}
      </div>

      <ul className="flex max-h-80 min-h-32 flex-col gap-3 overflow-y-auto" aria-label="Messages" aria-live="polite">
        {messages.length === 0 && <li className="text-sm text-slate-600 dark:text-slate-400">No messages yet. Enter a user to call or message them.</li>}
        {messages.map((m) => {
          const mine = m.from === userId;
          return (
            <li key={m.id} className={`max-w-[85%] whitespace-pre-wrap wrap-anywhere ${mine ? 'self-end text-right' : 'self-start'}`}>
              <small className="block text-slate-600 dark:text-slate-400">{mine ? `To ${m.to}` : m.from}</small>{m.text}
            </li>
          );
        })}
      </ul>
      {peer && status === 'online' && <p><button className={plain} onClick={() => loadMessages(peer, { before: messages[0]?.at })}>Load earlier messages</button></p>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
        <label className={label}>Message<input className={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} /></label>
        <button className={plain} disabled={!peer || !text.trim() || status !== 'online'}>Send</button>
      </form>
    </section>
  );
}
