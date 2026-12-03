if (document.body.dataset.tool === "dictaphone") {
  const status = document.querySelector("#dictaphone-status");
  const startButton = document.querySelector("#record-start");
  const cancelButton = document.querySelector("#record-cancel");
  const stopButton = document.querySelector("#record-stop");
  const selector = document.querySelector("#dictaphone-input");
  const result = document.querySelector("#recording-result");
  const playback = document.querySelector("#recording-playback");
  const download = document.querySelector("#recording-download");
  const maxDuration = 5 * 60 * 1000;
  let generation = 0;
  let stream = null;
  let recorder = null;
  let chunks = [];
  let objectUrl = "";
  let startedAt = 0;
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
    selector.disabled = next === "requesting" || next === "recording" || next === "stopping";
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
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = "";
    playback.removeAttribute("src");
    playback.load();
    result.hidden = true;
    document.querySelector("#recording-file-detail").textContent = "";
    document.querySelector("#recording-format").textContent = "Not recording";
    document.querySelector("#recording-duration").textContent = "00:00";
    chunks = [];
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
  function finishRecording(message, keepResult = true) {
    clearTimers();
    const current = recorder;
    if (current && current.state !== "inactive") {
      stopMessage = message || "";
      setState("stopping");
      if (message) say(message);
      try { current.stop(); } catch {
        stopMessage = "";
        finalizeRecording(keepResult, message);
      }
      return;
    }
    finalizeRecording(keepResult, message);
  }
  function finalizeRecording(keepResult = true, message = "") {
    clearTimers();
    releaseStream();
    recorder = null;
    const duration = startedAt ? Math.min(Date.now() - startedAt, maxDuration) : 0;
    startedAt = 0;
    if (keepResult && chunks.length) {
      const mimeType = chunks[0].type || "audio/webm";
      const blob = new Blob(chunks, { type: mimeType });
      discardRecording();
      objectUrl = URL.createObjectURL(blob);
      playback.src = objectUrl;
      const extension = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
      download.href = objectUrl;
      download.download = "hardware-lab-voice-note." + extension;
      result.hidden = false;
      document.querySelector("#recording-format").textContent = mimeType;
      document.querySelector("#recording-duration").textContent = formatDuration(duration);
      document.querySelector("#recording-file-detail").textContent = "Temporary in-page file · " + (blob.size / 1024).toFixed(1) + " KB · " + mimeType;
      setState("idle");
      say(message || "Recording ready. Play it here or download a copy; the temporary audio remains in this tab until discarded or you leave.");
    } else {
      chunks = [];
      setState("idle");
      say(message || "Recording stopped. No audio data was produced; try speaking and record again.");
    }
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
      recorder = mimeType ? new MediaRecorder(candidate, { mimeType }) : new MediaRecorder(candidate);
      chunks = [];
      recorder.addEventListener("dataavailable", (event) => { if (event.data?.size) chunks.push(event.data); });
      recorder.addEventListener("error", () => {
        if (requestId === generation) finishRecording("The browser stopped the recorder because of an error. Any complete audio is kept for playback.");
      }, { once: true });
      recorder.addEventListener("stop", () => {
        if (requestId !== generation) { releaseStream(); return; }
        finalizeRecording(true, stopMessage);
        stopMessage = "";
      }, { once: true });
      candidate.getAudioTracks().forEach((track) => track.addEventListener("ended", () => {
        if (requestId === generation && state === "recording") finishRecording("The microphone stream ended. The recording was stopped.");
      }, { once: true }));
      recorder.start(1000);
      startedAt = Date.now();
      setState("recording");
      document.querySelector("#recording-format").textContent = recorder.mimeType || "Browser-selected audio";
      say("Recording. Speak at a comfortable level; the microphone stays active only until you stop.");
      elapsedTimer = setInterval(() => {
        const elapsed = Date.now() - startedAt;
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
    } else if (state === "recording") finishRecording("Recording stopped because this tab was hidden.");
  });
  window.addEventListener("pagehide", () => {
    generation += 1;
    clearTimers();
    try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch {}
    releaseStream();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  });
  setState("idle");
}
