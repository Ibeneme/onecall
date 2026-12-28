/**
 * The sound and picture of one call, over WebRTC. The caller makes every offer, so the two sides never collide.
 * This file also runs inside the React Native WebView, so it must not import anything.
 */
export function openMedia({ iceServers, caller, muted, video, send, onConnected, onReconnecting, onClosed, onCamera, onPeerCamera, onLocalStream, onRemoteStream }) {
  const GIVE_UP = 20_000;
  const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const VIDEO = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };
  const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
  const speaker = new Audio();
  speaker.autoplay = true;
  let mic;
  let camera;
  let wantCamera = Boolean(video);
  let audioSender;
  let videoSender;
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
    camera?.stop();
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
    fail(Object.assign(new Error('Could not connect the call.'), { code: 'media_connection_failed' }));
  }
  function enqueue(task) {
    work = work.then(() => { if (!closed) return task(); }).catch(fail);
  }
  function checkConnected() {
    if (!closed && mic && pc.connectionState === 'connected') onConnected();
  }

  // Every offer and answer says whether our camera is on, in case an earlier signal was lost.
  function offer(iceRestart) {
    enqueue(async () => {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
      send({ offer: pc.localDescription.sdp, n: ++offers, camera: Boolean(camera) });
    });
  }
  function restart() {
    if (closed) return;
    if (caller) offer(true);
    else send({ restart: true });
  }
  const useMic = () => audioSender?.replaceTrack(mic ?? null);
  const useCamera = () => videoSender?.replaceTrack(camera ?? null);

  async function capture(constraints) {
    if (!navigator.mediaDevices) {
      throw Object.assign(new Error('The microphone needs an https:// page.'), { code: 'insecure_page' });
    }
    return navigator.mediaDevices.getUserMedia(constraints);
  }
  async function cameraReady(track) {
    if (closed || !wantCamera || camera) return track.stop();
    camera = track;
    track.onended = () => { if (camera === track) cameraOff(); };
    onLocalStream(new MediaStream([track]));
    onCamera({ on: true });
    await useCamera();
    send({ camera: true });
  }
  // Stops the camera completely, so its light goes off too.
  function cameraOff(error) {
    wantCamera = false;
    camera?.stop();
    camera = null;
    if (closed) return;
    useCamera()?.catch(fail);
    onLocalStream(null);
    onCamera({ on: false, error });
    send({ camera: false });
  }

  pc.onicecandidate = ({ candidate }) => { if (candidate) send({ candidate: candidate.toJSON() }); };
  pc.ontrack = ({ track }) => {
    const stream = new MediaStream([track]);
    if (track.kind === 'video') return onRemoteStream(stream);
    speaker.srcObject = stream;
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
  async function start() {
    const stream = await capture({ audio: AUDIO, video: wantCamera && VIDEO }).catch((error) => {
      if (!wantCamera) throw error;
      cameraOff(error); // no camera: carry on with sound only
      return capture({ audio: AUDIO });
    });
    if (closed) return stream.getTracks().forEach((track) => track.stop()); // ended while the browser was asking
    [mic] = stream.getAudioTracks();
    mic.enabled = !muted;
    mic.onended = () => fail(Object.assign(new Error('The microphone stopped.'), { code: 'microphone_lost' }));
    await useMic();
    checkConnected();
    const [track] = stream.getVideoTracks();
    if (track) await cameraReady(track);
  }

  // Video is always negotiated, even in a voice call, so a camera can be turned on at any time.
  if (caller) {
    audioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
    offer(false);
  }
  start().catch(fail);

  return {
    close,
    restart,
    setMuted(value) {
      muted = value;
      if (mic) mic.enabled = !value;
    },
    async setCamera(on) {
      if (closed || on === wantCamera) return;
      if (!on) return cameraOff();
      wantCamera = true;
      try {
        await cameraReady((await capture({ video: VIDEO })).getVideoTracks()[0]);
      } catch (error) {
        cameraOff(error);
      }
    },
    signal(data) {
      if (data.restart) { if (caller) restart(); return; }
      enqueue(async () => {
        if (typeof data.camera === 'boolean') onPeerCamera(data.camera);
        if (data.offer && !caller) {
          await pc.setRemoteDescription({ type: 'offer', sdp: data.offer });
          for (const transceiver of pc.getTransceivers()) {
            transceiver.direction = 'sendrecv';
            if (transceiver.receiver.track.kind === 'audio') audioSender = transceiver.sender;
            else videoSender = transceiver.sender;
          }
          await useMic();
          await useCamera();
          await pc.setLocalDescription(await pc.createAnswer());
          send({ answer: pc.localDescription.sdp, n: data.n, camera: Boolean(camera) });
        } else if (data.answer && caller && data.n === offers && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: data.answer });
        } else if (data.candidate) {
          await pc.addIceCandidate(data.candidate).catch(() => {}); // left over from before a restart
        }
      });
    },
  };
}

/** Plays a ringing sound until the returned function is called. Made from tones, so there is no file to load. */
export function ring(incoming) {
  const context = new AudioContext();
  const tone = (at, length, frequencies) => {
    for (const frequency of frequencies) {
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(0, at);
      volume.gain.linearRampToValueAtTime(incoming ? 0.15 : 0.05, at + 0.03);
      volume.gain.setValueAtTime(incoming ? 0.15 : 0.05, at + length - 0.05);
      volume.gain.linearRampToValueAtTime(0, at + length);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + length);
    }
  };
  let busyUntil = 0;
  const play = () => {
    // Browsers stay silent until the user has clicked something on the page.
    if (context.state !== 'running') return void context.resume().catch(() => {});
    if (context.currentTime < busyUntil) return;
    const now = context.currentTime + 0.05;
    if (incoming) [0, 0.25, 0.5, 0.75].forEach((delay, i) => tone(now + delay, 0.22, [i % 2 ? 880 : 660]));
    else tone(now, 1.2, [440, 480]);
    busyUntil = now + (incoming ? 2.5 : 3.8);
  };
  const timer = setInterval(play, 200);
  play();
  return () => { clearInterval(timer); context.close().catch(() => {}); };
}
