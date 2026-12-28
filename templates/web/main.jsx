import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import OneCallScreen from './OneCallScreen.jsx';
import './styles.css';

// While testing, the name is the token. In a real app, pass your signed-in user's token instead.
const name = new URLSearchParams(location.search).get('name');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {name ? (
      <>
        <h1 className="mb-4 text-2xl font-bold">Hello {name}</h1>
        <OneCallScreen serverUrl="http://localhost:3001" authToken={name} />
      </>
    ) : (
      <form className="space-y-4">
        <h1 className="text-2xl font-bold">Who are you?</h1>
        <label className="block text-sm">Your name
          <input className="mt-1 block min-h-11 w-full rounded-lg border border-slate-500 px-3 text-base" name="name" required autoFocus />
        </label>
        <button className="min-h-11 cursor-pointer rounded-lg bg-emerald-700 px-4 font-semibold text-white">Continue</button>
        <p>Open this page in a second tab with another name, then call one from the other.</p>
      </form>
    )}
  </StrictMode>,
);
