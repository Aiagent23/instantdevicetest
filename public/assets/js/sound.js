const speakerPage = document.querySelector("#speaker-page");
if (speakerPage) {
  let context = null;
  let activeNodes = [];
  let stopTimer = 0;
  let requestId = 0;
  const status = document.querySelector("#speaker-status");

  function say(message) { status.textContent = message; }
  function stopTone(announce) {
    requestId += 1;
    window.clearTimeout(stopTimer);
    stopTimer = 0;
    const now = context ? context.currentTime : 0;
    activeNodes.forEach((node) => {
      try { node.gain.gain.cancelScheduledValues(now); node.gain.gain.setTargetAtTime(0, now, 0.015); } catch {}
      try { node.oscillator.stop(now + 0.08); } catch {}
    });
    activeNodes = [];
    document.querySelectorAll("[data-channel]").forEach((button) => button.classList.remove("is-selected"));
    if (announce) say("Playback stopped.");
  }
  async function play(channel) {
    stopTone(false);
    const currentRequest = requestId;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      say("Web Audio is unavailable in this browser. Try a current browser or check the device using its built-in audio settings.");
      return;
    }
    try {
      context = context || new AudioContextClass();
      await context.resume();
      if (currentRequest !== requestId || document.hidden) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const merger = context.createChannelMerger(2);
      const left = context.createGain();
      const right = context.createGain();
      const volume = Number(document.querySelector("#speaker-volume").value) / 100;
      const now = context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.value = 440;
      gain.gain.value = 1;
      left.gain.value = channel === "right" ? 0 : volume;
      right.gain.value = channel === "left" ? 0 : volume;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + 0.025);
      gain.gain.setValueAtTime(1, now + 0.35);
      gain.gain.linearRampToValueAtTime(0, now + 0.48);
      oscillator.connect(gain);
      gain.connect(left);
      gain.connect(right);
      left.connect(merger, 0, 0);
      right.connect(merger, 0, 1);
      merger.connect(context.destination);
      oscillator.onended = () => {
        for (const node of [oscillator, gain, left, right, merger]) node.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + 0.5);
      activeNodes = [{ oscillator, gain, left, right, channel }];
      document.querySelector('[data-channel="' + channel + '"]').classList.add("is-selected");
      say((channel === "both" ? "Both channels" : "The " + channel + " channel") + " tone is playing briefly. Listen at a comfortable volume.");
      stopTimer = window.setTimeout(() => {
        activeNodes = [];
        document.querySelectorAll("[data-channel]").forEach((button) => button.classList.remove("is-selected"));
        say("Tone finished. Choose what you heard to record a temporary observation.");
      }, 550);
    } catch {
      if (currentRequest !== requestId) return;
      say("Audio could not start. Check the browser's site sound setting and try again.");
      stopTone(false);
    }
  }

  document.querySelectorAll("[data-channel]").forEach((button) => button.addEventListener("click", () => play(button.dataset.channel)));
  document.querySelector("#speaker-stop").addEventListener("click", () => stopTone(true));
  document.querySelector("#speaker-volume").addEventListener("input", (event) => {
    document.querySelector("#speaker-volume-value").textContent = event.target.value + "%";
    for (const node of activeNodes) {
      const volume = Number(event.target.value) / 100;
      node.left.gain.setTargetAtTime(node.channel === "right" ? 0 : volume, context.currentTime, 0.01);
      node.right.gain.setTargetAtTime(node.channel === "left" ? 0 : volume, context.currentTime, 0.01);
    }
  });
  document.querySelectorAll("[data-heard]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-heard]").forEach((choice) => choice.classList.toggle("is-selected", choice === button));
    document.querySelector("#heard-result").textContent = "Your observation: " + button.dataset.heard + ". This is listener-reported, not automatically verified by the page.";
  }));
  window.addEventListener("pagehide", () => {
    stopTone(false);
    if (context && context.state !== "closed") context.close().catch(() => {});
    context = null;
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopTone(true); });
}
