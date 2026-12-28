/**
 * One WebRTC audio call. The caller makes every offer, so the two sides never collide.
 * This file also runs inside the React Native WebView, so it must not import anything.
 */
export function openAudio({ iceServers, caller, muted, send, onConnected, onReconnecting, onClosed }) {
  const GIVE_UP = 20_000;
  const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
  const speaker = new Audio();
  speaker.autoplay = true;
  let mic;
  let sender;
  let closed = false;
  let offers = 0;
  let work = Promise.resolve(); // signals are handled one at a time, in order
  let giveUpTimer = setTimeout(lost, GIVE_UP);
  let restartTimer;

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(giveUpTimer);
    clearTimeout(restartTimer);
    mic?.stop();
    pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null;
    pc.close();
    speaker.pause();
    speaker.srcObject = null;
  }
  function fail(error) {
    if (closed) return;
    close();
    onClosed(error);
  }
  function lost() {
    fail(Object.assign(new Error('Could not connect the audio.'), { code: 'audio_connection_failed' }));
  }
  function enqueue(task) {
    work = work.then(() => { if (!closed) return task(); }).catch(fail);
  }
  function checkConnected() {
    if (!closed && mic && pc.connectionState === 'connected') onConnected();
  }

  function offer(iceRestart) {
    enqueue(async () => {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
      send({ offer: pc.localDescription.sdp, n: ++offers });
    });
  }
  function restart() {
    if (closed) return;
    if (caller) offer(true);
    else send({ restart: true });
  }
  async function useMic() {
    await sender?.replaceTrack(mic ?? null);
  }

  pc.onicecandidate = ({ candidate }) => { if (candidate) send({ candidate: candidate.toJSON() }); };
  pc.ontrack = ({ track }) => {
    speaker.srcObject = new MediaStream([track]);
    speaker.play().catch(() => {}); // autoplay covers browsers that refuse this
  };
  pc.onconnectionstatechange = () => {
    const state = pc.connectionState;
    clearTimeout(restartTimer);
    if (state === 'connected') {
      clearTimeout(giveUpTimer);
      giveUpTimer = null;
      checkConnected();
    } else if (state === 'disconnected' || state === 'failed') {
      onReconnecting();
      giveUpTimer ??= setTimeout(lost, GIVE_UP);
      // 'disconnected' often heals by itself within a moment.
      restartTimer = setTimeout(restart, state === 'failed' ? 0 : 2000);
    }
  };

  // Negotiate without waiting for the microphone, so the call connects sooner.
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  }).then(async (stream) => {
    [mic] = stream.getAudioTracks();
    if (closed) return mic.stop(); // the call ended while the browser was asking
    mic.enabled = !muted;
    mic.onended = () => fail(Object.assign(new Error('The microphone stopped.'), { code: 'microphone_lost' }));
    await useMic();
    checkConnected();
  }).catch(fail);

  if (caller) {
    ({ sender } = pc.addTransceiver('audio', { direction: 'sendrecv' }));
    offer(false);
  }

  return {
    close,
    restart,
    setMuted(value) {
      muted = value;
      if (mic) mic.enabled = !value;
    },
    signal(data) {
      if (data.restart) { if (caller) restart(); return; }
      enqueue(async () => {
        if (data.offer && !caller) {
          await pc.setRemoteDescription({ type: 'offer', sdp: data.offer });
          const [transceiver] = pc.getTransceivers();
          transceiver.direction = 'sendrecv';
          ({ sender } = transceiver);
          await useMic();
          await pc.setLocalDescription(await pc.createAnswer());
          send({ answer: pc.localDescription.sdp, n: data.n });
        } else if (data.answer && caller && data.n === offers && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: data.answer });
        } else if (data.candidate) {
          await pc.addIceCandidate(data.candidate).catch(() => {}); // left over from before a restart
        }
      });
    },
  };
}
