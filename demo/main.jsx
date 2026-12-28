import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import OneCallScreen from '../templates/OneCallScreen.jsx';
import './styles.css';

const user = new URLSearchParams(location.search).get('user');
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <h1 className="text-2xl font-bold">onecall demo</h1>
    {user
      ? <><p className="my-4">You are {user}</p><OneCallScreen serverUrl={location.origin} authToken={user} /></>
      : <p>Open <a className="underline" href="?user=ada" target="_blank">Ada</a> and <a className="underline" href="?user=ben" target="_blank">Ben</a> in two tabs. Their ids are ada and ben.</p>}
  </StrictMode>,
);
