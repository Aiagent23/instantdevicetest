if (document.body.dataset.tool === "mirror") {
  const video = document.querySelector("#mirror-preview");
  const selector = document.querySelector("#mirror-camera");
  const startButton = document.querySelector("#mirror-start");
  const cancelButton = document.querySelector("#mirror-cancel");
  const stopButton = document.querySelector("#mirror-stop");
  const status = document.querySelector("#mirror-status");
  let generation = 0;
  let stream = null;
  let active = false;

  function say(message) { status.textContent = message; }
  function stopTracks(candidate) { candidate?.getTracks().forEach((track) => track.stop()); }
  function setButtons(state) {
    active = state === "active";
    startButton.disabled = state === "requesting" || active;
    cancelButton.disabled = state !== "requesting";
    stopButton.disabled = !active;
    selector.disabled = state !== "active";
    document.querySelector("#mirror-fullscreen").disabled = !active || !document.fullscreenEnabled;
  }
  function clearPreview() {
    const current = stream;
    stream = null;
    stopTracks(current);
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    video.classList.remove("is-mirrored");
    video.closest(".camera-frame").classList.remove("has-stream");
    document.querySelector("#mirror-size").textContent = "Unavailable";
    document.querySelector("#mirror-aspect").textContent = "Unavailable";
    document.querySelector("#mirror-rate").textContent = "Unavailable";
  }
  function explain(error) {
    if (["NotAllowedError", "PermissionDeniedError"].includes(error?.name)) return "Camera permission was denied. Allow access in this site's browser settings, then try again.";
    if (["NotFoundError", "DevicesNotFoundError"].includes(error?.name)) return "No camera was found. Connect one or choose another device.";
    if (["NotReadableError", "TrackStartError"].includes(error?.name)) return "The camera may be busy in another app. Close that app and retry.";
    if (error?.name === "OverconstrainedError") return "That camera is not available. Choose another camera or System default.";
    if (error?.name === "SecurityError" || error?.name === "TypeError") return "Camera access requires HTTPS or localhost and a supported browser.";
    return "The browser could not start the camera. Check its permission and device settings, then retry.";
  }
  async function refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const current = selector.value;
      selector.replaceChildren(new Option("System default", ""));
      const cameras = devices.filter((device) => device.kind === "videoinput");
      cameras.forEach((device, index) => selector.add(new Option(device.label || ("Camera " + (index + 1)), device.deviceId)));
      selector.disabled = !active || cameras.length === 0;
      if ([...selector.options].some((option) => option.value === current)) selector.value = current;
    } catch { selector.disabled = true; }
  }
  async function requestCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setButtons("error");
      say(!window.isSecureContext ? "Camera access needs HTTPS or localhost. Open this site over a secure connection and retry." : "This browser does not support camera access. Try a current browser on a secure connection.");
      return;
    }
    generation += 1;
    const requestId = generation;
    clearPreview();
    setButtons("requesting");
    say("Waiting for camera permission. You can cancel while the browser prompt is open.");
    let candidate;
    try {
      const videoConstraint = selector.value ? { deviceId: { exact: selector.value } } : true;
      candidate = await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraint });
      if (requestId !== generation || document.hidden) { stopTracks(candidate); return; }
      stream = candidate;
      video.srcObject = candidate;
      video.hidden = false;
      video.classList.toggle("is-mirrored", document.querySelector("#mirror-flip").checked);
      video.closest(".camera-frame").classList.add("has-stream");
      const track = candidate.getVideoTracks()[0];
      const updateReadings = () => {
        if (requestId !== generation || stream !== candidate) return;
        const width = video.videoWidth || track.getSettings?.().width;
        const height = video.videoHeight || track.getSettings?.().height;
        if (width && height) {
          document.querySelector("#mirror-size").textContent = width + " × " + height + " px";
          document.querySelector("#mirror-aspect").textContent = (width / height).toFixed(3) + " : 1";
        }
        const rate = track.getSettings?.().frameRate;
        document.querySelector("#mirror-rate").textContent = Number.isFinite(rate) ? rate.toFixed(1) + " fps (browser reported)" : "Unavailable";
      };
      video.addEventListener("loadedmetadata", updateReadings, { once: true });
      track.addEventListener("ended", () => {
        if (requestId === generation) stopCamera("The camera stream ended. Reconnect it or check whether another app stopped it.");
      }, { once: true });
      let played = true;
      try { await video.play(); } catch { played = false; }
      if (requestId !== generation) { stopTracks(candidate); return; }
      setButtons("active");
      updateReadings();
      await refreshDevices();
      if (requestId === generation) say(played ? "Camera preview active. The live image stays in this page and is not recorded or uploaded." : "Camera connected, but playback was blocked. Use the video Play control to view it.");
    } catch (error) {
      if (candidate && stream !== candidate) stopTracks(candidate);
      if (requestId !== generation) return;
      clearPreview();
      setButtons("error");
      say(explain(error));
    }
  }
  function stopCamera(message) {
    generation += 1;
    clearPreview();
    setButtons("stopped");
    say(message || "Camera stopped. Its video track has been released.");
  }

  startButton.addEventListener("click", requestCamera);
  cancelButton.addEventListener("click", () => stopCamera("Camera request cancelled. If its permission prompt is still open, dismiss it; a late stream will be stopped automatically."));
  stopButton.addEventListener("click", () => stopCamera());
  document.querySelector("#mirror-flip").addEventListener("change", (event) => video.classList.toggle("is-mirrored", event.target.checked));
  selector.addEventListener("change", () => { if (active) requestCamera(); });
  document.querySelector("#mirror-fullscreen").addEventListener("click", async () => {
    try { await video.closest(".camera-frame").requestFullscreen(); }
    catch { say("Full screen is unavailable. The regular preview is still active."); }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (stream || stateIsRequesting())) stopCamera("Camera stopped because this tab was hidden. Start again when ready.");
  });
  window.addEventListener("pagehide", () => stopCamera("Camera stopped when you left this page."));
  if (navigator.mediaDevices?.addEventListener) navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
  function stateIsRequesting() { return !cancelButton.disabled; }
  setButtons("stopped");
}
