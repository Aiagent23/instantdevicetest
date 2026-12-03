const mediaKind = document.body.dataset.tool;
if (mediaKind === "microphone" || mediaKind === "webcam") {
  const isMic = mediaKind === "microphone";
  const status = document.querySelector("#media-status");
  const startButton = document.querySelector("#media-start");
  const cancelButton = document.querySelector("#media-cancel");
  const stopButton = document.querySelector("#media-stop");
  const selector = document.querySelector(isMic ? "#mic-input" : "#camera-input");
  let generation = 0;
  let stream = null;
  let frameId = 0;
  let audioContext = null;
  let analyser = null;
  let audioSource = null;
  let sampleBuffer = null;
  let peakDb = -80;
  let waveformPaused = false;
  let videoFrameId = 0;
  let videoFrameGeneration = null;
  let audioResumePromise = Promise.resolve();

  function say(message) { status.textContent = message; }
  function stopTracks(candidate) {
    if (candidate) candidate.getTracks().forEach((track) => track.stop());
  }
  function setButtons(state) {
    startButton.disabled = state === "requesting" || state === "active";
    cancelButton.disabled = state !== "requesting";
    stopButton.disabled = state !== "active";
  }
  function releaseResources() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    const video = document.querySelector("#camera-preview");
    if (video) {
      if (videoFrameId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(videoFrameId);
      videoFrameId = 0;
      video.pause();
      video.srcObject = null;
      video.classList.remove("is-mirrored");
      video.closest(".camera-frame").classList.remove("has-stream");
    }
    videoFrameGeneration = null;
    if (audioSource) {
      try { audioSource.disconnect(); } catch {}
      audioSource = null;
    }
    if (analyser) {
      try { analyser.disconnect(); } catch {}
      analyser = null;
    }
    if (audioContext && audioContext.state !== "closed") audioContext.close().catch(() => {});
    audioContext = null;
    sampleBuffer = null;
    stopTracks(stream);
    stream = null;
  }
  function stop(message, state) {
    generation += 1;
    releaseResources();
    setButtons(state || "stopped");
    if (isMic) {
      document.querySelector("#mic-level").textContent = "—";
      document.querySelector("#mic-peak").textContent = "—";
      document.querySelector("#mic-signal").textContent = "No active signal";
      drawFlatWaveform();
    } else {
      document.querySelector("#camera-dimensions").textContent = "Unavailable";
      document.querySelector("#camera-aspect").textContent = "Unavailable";
      document.querySelector("#camera-fps").textContent = "Unavailable";
      document.querySelector("#camera-fps-method").textContent = "No active stream";
    }
    say(message || "Stopped. The device stream has been released.");
  }
  function explainError(error) {
    if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) return "Permission was denied. Allow this site's " + (isMic ? "microphone" : "camera") + " in browser site settings, then try again.";
    if (error && (error.name === "NotFoundError" || error.name === "DevicesNotFoundError")) return "No matching " + (isMic ? "microphone" : "camera") + " was found. Connect one or choose another device.";
    if (error && (error.name === "NotReadableError" || error.name === "TrackStartError")) return "The device may be busy in another app. Close that app and retry.";
    if (error && error.name === "OverconstrainedError") return "The selected device or requested setting is unavailable. Choose another input and retry.";
    if (error && (error.name === "SecurityError" || error.name === "TypeError")) return "Device access needs a secure context. Use HTTPS or localhost, then retry.";
    return "The browser could not start the device. Check its connection and site permission, then retry.";
  }
  async function refreshDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    const requestId = generation;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (requestId !== generation) return;
      const wanted = isMic ? "audioinput" : "videoinput";
      const available = devices.filter((device) => device.kind === wanted);
      const current = selector.value;
      selector.replaceChildren();
      const defaultOption = document.createElement("option");
      defaultOption.value = "";
      defaultOption.textContent = "System default";
      selector.append(defaultOption);
      available.forEach((device, index) => {
        const option = document.createElement("option");
        option.value = device.deviceId;
        option.textContent = device.label || ((isMic ? "Microphone " : "Camera ") + (index + 1));
        selector.append(option);
      });
      selector.disabled = available.length === 0;
      if ([...selector.options].some((option) => option.value === current)) selector.value = current;
      if (available.length === 0 && stream) say("The stream is active, but the browser did not return a selectable device list.");
    } catch {
      if (requestId === generation) selector.disabled = true;
    }
  }
  function drawFlatWaveform() {
    const canvas = document.querySelector("#mic-waveform");
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.scale(ratio, ratio);
    context.clearRect(0, 0, width, height);
    context.strokeStyle = "#82966f";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, height / 2);
    context.lineTo(width, height / 2);
    context.stroke();
  }
  function drawMic() {
    if (!analyser || !sampleBuffer) return;
    analyser.getFloatTimeDomainData(sampleBuffer);
    let sumSquares = 0;
    for (let index = 0; index < sampleBuffer.length; index += 1) sumSquares += sampleBuffer[index] * sampleBuffer[index];
    const rms = Math.sqrt(sumSquares / sampleBuffer.length);
    const db = rms > 0 ? Math.max(-80, 20 * Math.log10(rms)) : -80;
    peakDb = Math.max(peakDb, db);
    document.querySelector("#mic-level").textContent = db.toFixed(1) + " dBFS";
    document.querySelector("#mic-peak").textContent = peakDb.toFixed(1) + " dBFS";
    document.querySelector("#mic-signal").textContent = rms > 0.000316 ? "Signal detected" : "No clear signal yet";
    if (!waveformPaused) {
      const canvas = document.querySelector("#mic-waveform");
      const context = canvas.getContext("2d");
      if (context) {
        const ratio = window.devicePixelRatio || 1;
        const width = Math.max(1, canvas.clientWidth);
        const height = Math.max(1, canvas.clientHeight);
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
          canvas.width = Math.round(width * ratio);
          canvas.height = Math.round(height * ratio);
        }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.strokeStyle = "#74935e";
        context.lineWidth = 2;
        context.beginPath();
        const step = width / sampleBuffer.length;
        for (let index = 0; index < sampleBuffer.length; index += 1) {
          const x = index * step;
          const y = (0.5 - sampleBuffer[index] * 0.42) * height;
          if (index === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
      }
    }
    frameId = requestAnimationFrame(drawMic);
  }
  async function startMic(requestId) {
    const deviceId = selector.value;
    const audio = deviceId ? { deviceId: { exact: deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: false };
    try {
      const candidate = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      if (requestId !== generation || document.hidden) { stopTracks(candidate); return; }
      stream = candidate;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Audio analysis is not supported in this browser.");
      const context = audioContext || new AudioContextClass();
      audioContext = context;
      await audioResumePromise;
      if (requestId !== generation) return;
      if (context.state === "suspended") await context.resume();
      if (requestId !== generation) return;
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      audioSource = context.createMediaStreamSource(candidate);
      audioSource.connect(analyser);
      sampleBuffer = new Float32Array(analyser.fftSize);
      peakDb = -80;
      candidate.getAudioTracks().forEach((track) => track.addEventListener("ended", () => {
        if (requestId === generation) stop("The microphone stream ended. Start again if you want another check.");
      }, { once: true }));
      setButtons("active");
      say("Microphone active. Speak normally; the level is an uncalibrated digital reading and audio stays in this page.");
      await refreshDevices();
      if (requestId === generation) frameId = requestAnimationFrame(drawMic);
    } catch (error) {
      if (requestId !== generation) return;
      releaseResources();
      setButtons("error");
      say(explainError(error));
    }
  }
  function cameraFrameLoop(requestId, track) {
    const video = document.querySelector("#camera-preview");
    if (videoFrameGeneration === requestId) return;
    videoFrameGeneration = requestId;
    const showTrackRate = () => {
      const settings = track.getSettings ? track.getSettings() : {};
      document.querySelector("#camera-fps").textContent = Number.isFinite(settings.frameRate) ? settings.frameRate.toFixed(1) + " fps" : "Unavailable";
      document.querySelector("#camera-fps-method").textContent = Number.isFinite(settings.frameRate) ? "Browser-reported track rate" : "No usable frame-rate reading";
    };
    if (!video.requestVideoFrameCallback) {
      showTrackRate();
      return;
    }
    let firstAt = null;
    let firstPresented = null;
    const tick = (now, metadata) => {
      if (requestId !== generation || !stream || document.hidden) return;
      if (!Number.isFinite(metadata.presentedFrames) || !Number.isFinite(now)) {
        showTrackRate();
        videoFrameId = 0;
        return;
      }
      if (firstAt === null) {
        firstAt = now;
        firstPresented = metadata.presentedFrames;
      } else if (now - firstAt >= 1000) {
        const count = metadata.presentedFrames - firstPresented;
        document.querySelector("#camera-fps").textContent = (count * 1000 / (now - firstAt)).toFixed(1) + " fps";
        document.querySelector("#camera-fps-method").textContent = "Measured preview frames over " + ((now - firstAt) / 1000).toFixed(1) + " s";
        firstAt = now;
        firstPresented = metadata.presentedFrames;
      }
      videoFrameId = video.requestVideoFrameCallback(tick);
    };
    try { videoFrameId = video.requestVideoFrameCallback(tick); } catch { showTrackRate(); }
  }
  async function startCamera(requestId) {
    const deviceId = selector.value;
    const videoConstraint = deviceId ? { deviceId: { exact: deviceId } } : true;
    try {
      const candidate = await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraint });
      if (requestId !== generation || document.hidden) { stopTracks(candidate); return; }
      stream = candidate;
      const video = document.querySelector("#camera-preview");
      const track = candidate.getVideoTracks()[0];
      const handleEnded = () => {
        if (requestId === generation) stop("The camera stream ended. Reconnect the camera or check whether another app stopped it.");
      };
      if (!track || track.readyState === "ended") { handleEnded(); return; }
      track.addEventListener("ended", handleEnded, { once: true });
      const showSettings = () => {
        if (requestId !== generation || stream !== candidate) return;
        const width = video.videoWidth || (track.getSettings && track.getSettings().width);
        const height = video.videoHeight || (track.getSettings && track.getSettings().height);
        if (!width || !height) return;
        document.querySelector("#camera-dimensions").textContent = width + " × " + height + " px";
        document.querySelector("#camera-aspect").textContent = (width / height).toFixed(3) + " : 1" + (width / height === 16 / 9 ? " (16:9)" : "");
        cameraFrameLoop(requestId, track);
      };
      video.addEventListener("loadedmetadata", showSettings, { once: true });
      video.srcObject = candidate;
      video.closest(".camera-frame").classList.add("has-stream");
      video.classList.toggle("is-mirrored", document.querySelector("#mirror-toggle").checked);
      const announcePlaying = () => {
        if (requestId === generation) say("Camera preview active. The image stays in this page and is not recorded or uploaded.");
      };
      video.addEventListener("playing", announcePlaying, { once: true });
      setButtons("active");
      say("Camera connected. Starting the local preview…");
      void refreshDevices();
      try {
        await video.play();
        if (requestId === generation && video.readyState >= HTMLMediaElement.HAVE_METADATA) showSettings();
      } catch {
        if (requestId === generation) say("Camera connected. Use the video Play control to start the local preview.");
      }
    } catch (error) {
      if (requestId !== generation) return;
      releaseResources();
      setButtons("error");
      say(explainError(error));
    }
  }
  async function requestMedia() {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setButtons("error");
      say(!window.isSecureContext ? "Device access is unavailable on this connection. Open the site using HTTPS or localhost." : "This browser does not support local device access. Try a current desktop browser.");
      return;
    }
    generation += 1;
    releaseResources();
    const requestId = generation;
    setButtons("requesting");
    say("Waiting for permission. You can cancel this request if the browser prompt stays open.");
    if (isMic) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        generation += 1;
        setButtons("error");
        say("This browser can request microphone access but does not support the local waveform and level analysis. Try a current desktop browser.");
        return;
      }
      try {
        audioContext = new AudioContextClass();
        audioResumePromise = audioContext.resume().catch(() => {});
      } catch {
        generation += 1;
        setButtons("error");
        say("Audio analysis could not start in this browser. Check its audio setting or try another current browser.");
        releaseResources();
        return;
      }
    }
    if (isMic) await startMic(requestId);
    else await startCamera(requestId);
  }

  startButton.addEventListener("click", requestMedia);
  cancelButton.addEventListener("click", () => stop("Request cancelled. If a permission prompt is still visible, dismiss it in the browser; a late stream will be stopped automatically."));
  stopButton.addEventListener("click", () => stop("Stopped. The device tracks and live analysis have been released."));
  selector.addEventListener("change", () => {
    if (stream) requestMedia();
  });
  if (isMic) {
    document.querySelector("#mic-peak-reset").addEventListener("click", () => { peakDb = -80; document.querySelector("#mic-peak").textContent = "−80 dBFS"; });
    document.querySelector("#waveform-pause").addEventListener("click", (event) => {
      waveformPaused = !waveformPaused;
      event.currentTarget.textContent = waveformPaused ? "Resume waveform" : "Pause waveform";
      say(waveformPaused ? "Waveform drawing paused. The input level meter continues updating." : "Waveform drawing resumed.");
      if (!waveformPaused) drawFlatWaveform();
    });
    drawFlatWaveform();
  } else {
    document.querySelector("#mirror-toggle").addEventListener("change", (event) => {
      document.querySelector("#camera-preview").classList.toggle("is-mirrored", event.target.checked);
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (stream || document.querySelector("#media-cancel").disabled === false)) stop("Device access stopped because this tab was hidden. Start again when ready.");
  });
  window.addEventListener("pagehide", () => {
    stop("Device access stopped when you left this page. Start again when ready.");
  });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
  setButtons("stopped");
}
