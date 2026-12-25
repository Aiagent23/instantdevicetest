if (document.body.dataset.tool === "dictaphone") {
  const status = document.querySelector("#dictaphone-status");
  const startButton = document.querySelector("#record-start");
  const cancelButton = document.querySelector("#record-cancel");
  const stopButton = document.querySelector("#record-stop");
  const selector = document.querySelector("#dictaphone-input");
  const result = document.querySelector("#recording-result");
  const playback = document.querySelector("#recording-playback");
  const download = document.querySelector("#recording-download");
  const prepareMp3Button = document.querySelector("#recording-prepare-mp3");
  const downloadMp3 = document.querySelector("#recording-download-mp3");
  const exportStatus = document.querySelector("#recording-export-status");
  const maxDuration = 5 * 60 * 1000;
  let generation = 0;
  let stream = null;
  let recorder = null;
  let chunks = [];
  let recording = null;
  let objectUrl = "";
  let exportJob = null;
  let mp3Url = "";
  let startedAt = null;
  let endedAt = null;
  let elapsedTimer = 0;
  let limitTimer = 0;
  let state = "idle";
  let stopMessage = "";

  function say(message) { status.textContent = message; }
  function setState(next) {
    state = next;
    startButton.disabled = next === "requesting" || next === "recording" || next === "stopping";
    cancelButton.disabled = next !== "requesting";
    stopButton.disabled = next !== "recording";
    selector.disabled = startButton.disabled || selector.options.length < 2;
    document.querySelector("#recording-state").textContent = ({ requesting: "Waiting for permission", recording: "Recording", stopping: "Finishing", error: "Unavailable" })[next] || "Ready";
  }
  function stopTracks(candidate) {
    candidate?.getTracks().forEach((track) => track.stop());
  }
  function clearTimers() {
    clearInterval(elapsedTimer);
    clearTimeout(limitTimer);
    elapsedTimer = 0;
    limitTimer = 0;
  }
  function formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  }
  function discardRecording() {
    exportJob?.worker?.terminate();
    exportJob = null;
    recording = null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (mp3Url) URL.revokeObjectURL(mp3Url);
    objectUrl = "";
    mp3Url = "";
    download.removeAttribute("href");
    downloadMp3.removeAttribute("href");
    downloadMp3.hidden = true;
    prepareMp3Button.hidden = false;
    prepareMp3Button.removeAttribute("aria-disabled");
    prepareMp3Button.textContent = "Prepare MP3";
    exportStatus.textContent = "";
    playback.removeAttribute("src");
    playback.load();
    result.hidden = true;
    document.querySelector("#recording-file-detail").textContent = "";
    document.querySelector("#recording-format").textContent = "Not recording";
    document.querySelector("#recording-duration").textContent = "00:00";
  }
  function releaseStream() {
    const active = stream;
    stream = null;
    stopTracks(active);
  }
  function explain(error) {
    if (["NotAllowedError", "PermissionDeniedError"].includes(error?.name)) return "Microphone permission was denied. Allow access in this site's browser settings, then try again.";
    if (["NotFoundError", "DevicesNotFoundError"].includes(error?.name)) return "No microphone was found. Connect one or choose another input.";
    if (["NotReadableError", "TrackStartError"].includes(error?.name)) return "The microphone may be busy in another app. Close that app and retry.";
    if (error?.name === "OverconstrainedError") return "That microphone is not available. Choose another input or use System default.";
    if (error?.name === "SecurityError" || error?.name === "TypeError") return "Microphone access requires HTTPS or localhost and a supported browser.";
    return "The browser could not start recording. Check its permission and microphone settings, then retry.";
  }
  async function refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const current = selector.value;
      selector.replaceChildren(new Option("System default", ""));
      const inputs = devices.filter((device) => device.kind === "audioinput");
      inputs.forEach((device, index) => selector.add(new Option(device.label || ("Microphone " + (index + 1)), device.deviceId)));
      selector.disabled = state === "requesting" || state === "recording" || state === "stopping" || inputs.length === 0;
      if ([...selector.options].some((option) => option.value === current)) selector.value = current;
    } catch { selector.disabled = true; }
  }
  function finishRecording(message) {
    if (!recorder) return;
    clearTimers();
    const current = recorder;
    endedAt ??= performance.now();
    stopMessage = message || stopMessage;
    setState("stopping");
    say("Finishing your recording…");
    // An inactive recorder may still have its final data and stop events queued.
    if (current.state !== "inactive") {
      try { current.stop(); } catch {
        if (current.state !== "inactive") void finalizeRecording(current, generation);
      }
    }
  }

  async function finalizeRecording(current, requestId) {
    if (requestId !== generation || current !== recorder) return;
    setState("stopping");
    clearTimers();
    releaseStream();
    recorder = null;
    const duration = startedAt === null ? 0 : (endedAt ?? performance.now()) - startedAt;
    const message = stopMessage;
    startedAt = null;
    endedAt = null;
    stopMessage = "";
    const mimeType = chunks.find((chunk) => chunk.type)?.type || current.mimeType;
    let blob = new Blob(chunks, { type: mimeType });
    chunks = [];
    if (blob.size === 0) {
      setState("idle");
      document.querySelector("#recording-format").textContent = "Not recording";
      document.querySelector("#recording-duration").textContent = "00:00";
      say("No audio data was produced. Try speaking and record again.");
      return;
    }
    if (blob.type.includes("webm") && duration > 0) {
      try {
        // Chrome can omit WebM duration. Add it without re-encoding the audio.
        await import("../vendor/fix-webm-duration-1.0.6.js");
        if (requestId !== generation) return;
        blob = await window.ysFixWebmDuration(blob, duration, { logger: false });
      } catch { /* Playback or export can still use the browser's original file. */ }
    }
    if (requestId !== generation) return;

    recording = blob;
    objectUrl = URL.createObjectURL(blob);
    playback.src = objectUrl;
    const types = { "audio/mp4": "m4a", "video/mp4": "m4a", "audio/ogg": "ogg", "audio/webm": "webm", "video/webm": "webm", "audio/mpeg": "mp3", "audio/wav": "wav" };
    const extension = types[blob.type.split(";")[0]];
    download.href = objectUrl;
    download.download = "instant-device-test-voice-note" + (extension ? "." + extension : "");
    download.textContent = extension ? "Download original (" + extension.toUpperCase() + ")" : "Download original";
    result.hidden = false;
    document.querySelector("#recording-format").textContent = mimeType || "Browser-selected audio";
    document.querySelector("#recording-duration").textContent = formatDuration(duration);
    document.querySelector("#recording-file-detail").textContent = (blob.size / 1024).toFixed(1) + " KB · " + (mimeType || "Browser-selected audio");
    setState("idle");
    say((message ? message + " " : "Recording ready. ") + "Play it here, download the original, or prepare an MP3.");
  }

  async function prepareMp3() {
    if (!recording || exportJob || mp3Url) return;
    const job = { worker: null };
    exportJob = job;
    prepareMp3Button.setAttribute("aria-disabled", "true");
    prepareMp3Button.textContent = "Preparing MP3…";
    exportStatus.textContent = "Preparing your MP3 on this device. This can take a moment.";

    function fail() {
      if (exportJob !== job) return;
      job.worker?.terminate();
      exportJob = null;
      prepareMp3Button.removeAttribute("aria-disabled");
      prepareMp3Button.textContent = "Retry MP3";
      exportStatus.textContent = "This recording could not be converted to MP3. You can still download the original file.";
    }

    try {
      const AudioContextClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const bytes = await recording.arrayBuffer();
      if (exportJob !== job) return;
      const decoder = new AudioContextClass(1, 1, 32000);
      const audio = await decoder.decodeAudioData(bytes);
      if (exportJob !== job) return;
      if (!audio.length || !audio.numberOfChannels) throw new Error("Empty audio");
      const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index).slice());
      const worker = new Worker(new URL("./mp3-worker.js", import.meta.url));
      job.worker = worker;
      worker.onerror = (event) => { event.preventDefault(); fail(); };
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (exportJob !== job) return;
        if (!data.blob?.size) { fail(); return; }
        worker.terminate();
        exportJob = null;
        mp3Url = URL.createObjectURL(data.blob);
        downloadMp3.href = mp3Url;
        downloadMp3.hidden = false;
        if (document.activeElement === prepareMp3Button) downloadMp3.focus();
        prepareMp3Button.hidden = true;
        exportStatus.textContent = "MP3 ready. Select Download MP3 to save it.";
      };
      worker.postMessage({ channels, sampleRate: audio.sampleRate }, channels.map((channel) => channel.buffer));
    } catch { fail(); }
  }
  async function requestRecording() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setState("error");
      say(!window.isSecureContext ? "Microphone access needs HTTPS or localhost. Open this site over a secure connection and retry." : "This browser does not support microphone access. Try a current browser on a secure connection.");
      return;
    }
    if (!("MediaRecorder" in window)) {
      setState("error");
      say("This browser can access a microphone but does not support recording here. Try a current browser with MediaRecorder support.");
      return;
    }
    generation += 1;
    const requestId = generation;
    stopMessage = "";
    discardRecording();
    setState("requesting");
    say("Waiting for microphone permission. You can cancel while the browser prompt is open.");
    let candidate;
    try {
      const audio = selector.value ? { deviceId: { exact: selector.value } } : true;
      candidate = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      if (requestId !== generation || document.hidden) { stopTracks(candidate); return; }
      stream = candidate;
      const supportedTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
      const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported?.(type));
      const current = mimeType ? new MediaRecorder(candidate, { mimeType }) : new MediaRecorder(candidate);
      recorder = current;
      chunks = [];
      current.addEventListener("dataavailable", (event) => {
        if (requestId === generation && current === recorder && event.data?.size) chunks.push(event.data);
      });
      current.addEventListener("error", () => {
        if (requestId === generation && current === recorder) finishRecording("The browser stopped the recorder because of an error.");
      }, { once: true });
      current.addEventListener("stop", () => { void finalizeRecording(current, requestId); }, { once: true });
      candidate.getAudioTracks().forEach((track) => track.addEventListener("ended", () => {
        if (requestId === generation && state === "recording") finishRecording("The microphone stream ended. The recording was stopped.");
      }, { once: true }));
      current.start(1000);
      startedAt = performance.now();
      setState("recording");
      document.querySelector("#recording-format").textContent = recorder.mimeType || "Browser-selected audio";
      say("Recording. Speak at a comfortable level; the microphone stays active only until you stop.");
      elapsedTimer = setInterval(() => {
        const elapsed = performance.now() - startedAt;
        document.querySelector("#recording-duration").textContent = formatDuration(elapsed);
      }, 250);
      limitTimer = setTimeout(() => finishRecording("The five-minute limit was reached. Your recording is ready to review."), maxDuration);
      await refreshDevices();
    } catch (error) {
      if (candidate && stream !== candidate) stopTracks(candidate);
      if (requestId !== generation) return;
      releaseStream();
      recorder = null;
      setState("error");
      say(explain(error));
    }
  }

  startButton.addEventListener("click", requestRecording);
  cancelButton.addEventListener("click", () => {
    generation += 1;
    clearTimers();
    releaseStream();
    recorder = null;
    chunks = [];
    setState("idle");
    say("Microphone request cancelled. If its prompt is still open, dismiss it in the browser; a late stream will be stopped automatically.");
  });
  stopButton.addEventListener("click", () => finishRecording());
  prepareMp3Button.addEventListener("click", prepareMp3);
  document.querySelector("#recording-discard").addEventListener("click", () => {
    discardRecording();
    say("The temporary recording was discarded from this page.");
  });
  selector.addEventListener("change", () => refreshDevices());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    if (state === "requesting") {
      generation += 1;
      releaseStream();
      setState("idle");
      say("Microphone request cancelled when this tab was hidden. Record again when ready.");
    } else if (state === "recording") finishRecording("Recording stopped because this tab was hidden.");
  });
  window.addEventListener("pagehide", () => {
    generation += 1;
    clearTimers();
    const current = recorder;
    recorder = null;
    try { if (current && current.state !== "inactive") current.stop(); } catch {}
    releaseStream();
    chunks = [];
    startedAt = null;
    endedAt = null;
    discardRecording();
    setState("idle");
    say("Choose Record to request microphone access and begin a local recording.");
  });
  setState("idle");
}
