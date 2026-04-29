/*
 * WHY: Browser source is split so every file stays below the DroidFleet line budget.
 * WHAT: Frontend bundle fragment 11 for the UML Canvas runtime.
 */

/*
 * WHAT: Implements `toggleVoiceRecording`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function toggleVoiceRecording(conversation) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (recordingConversationId === conversation.id && voiceRecorder) {
    voiceRecorder.stop();
    return;
  }
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (voiceRecorder) voiceRecorder.stop();
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    stateNotice = "Voice recording unavailable in this browser";
    render();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    voiceChunks = [];
    voiceRecorder = new MediaRecorder(stream);
    recordingConversationId = conversation.id;
    startRecordingTelemetry(stream);
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    voiceRecorder.addEventListener("dataavailable", (event) => {
      /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
      if (event.data.size > 0) voiceChunks.push(event.data);
    });
    /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
    voiceRecorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      stopRecordingTelemetry();
      transcribeVoiceChunks(conversation, voiceChunks);
      voiceRecorder = null;
      recordingConversationId = "";
      render();
    });
    voiceRecorder.start();
    stateNotice = "Recording voice note";
    render();
  } catch (err) {
    stateNotice = `Voice recording failed: ${err.message}`;
    render();
  }
}

/*
 * WHAT: Implements `startRecordingTelemetry`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function startRecordingTelemetry(stream) {
  recordingStartedAt = Date.now();
  recordingDurationSec = 0;
  recordingLevel = 0;
  clearInterval(recordingTimer);
  /* WHAT: Handles the callback body below. WHY: Keeps inline function intent visible. */
  recordingTimer = setInterval(() => {
    recordingDurationSec = Math.max(0, Math.floor((Date.now() - recordingStartedAt) / 1000));
    updateRecordingTelemetryDom();
  }, 100);
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    recordingAudioContext = new AudioContextCtor();
    recordingAnalyser = recordingAudioContext.createAnalyser();
    recordingAnalyser.fftSize = 256;
    recordingAudioContext.createMediaStreamSource(stream).connect(recordingAnalyser);
    updateRecordingLevel();
  } catch (err) {
    recordingLevel = 0;
  }
}

/*
 * WHAT: Implements `updateRecordingLevel`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function updateRecordingLevel() {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!recordingAnalyser) return;
  const samples = new Uint8Array(recordingAnalyser.frequencyBinCount);
  recordingAnalyser.getByteTimeDomainData(samples);
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample - 128)), 0);
  recordingLevel = clamp(peak / 48, 0, 1);
  recordingAnimation = requestAnimationFrame(updateRecordingLevel);
}

/*
 * WHAT: Implements `updateRecordingTelemetryDom`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function updateRecordingTelemetryDom() {
  const meter = document.querySelector(`.voice-meter[data-recording-id="${recordingConversationId}"]`);
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!meter) return;
  meter.style.setProperty("--voice-level", String(recordingLevel));
  const duration = meter.querySelector(".voice-duration");
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (duration) duration.textContent = formatDuration(recordingDurationSec);
}

/*
 * WHAT: Implements `stopRecordingTelemetry`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
function stopRecordingTelemetry() {
  clearInterval(recordingTimer);
  recordingTimer = null;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (recordingAnimation) cancelAnimationFrame(recordingAnimation);
  recordingAnimation = null;
  recordingAnalyser = null;
  recordingAudioContext?.close?.();
  recordingAudioContext = null;
}

/*
 * WHAT: Implements `transcribeVoiceChunks`.
 * WHY: Keeps this canvas behavior explicit at the function boundary.
 */
async function transcribeVoiceChunks(conversation, chunks) {
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!chunks.length) return;
  try {
    const audio = new Blob(chunks, { type: chunks[0].type || "audio/webm" });
    const form = new FormData();
    form.append("audio", audio, "conversation-note.webm");
    const response = await fetch(transcribeEndpoint, { method: "POST", body: form });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : { error: await response.text() };
    /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
    if (!response.ok || payload.error) throw new Error(payload.error || "Transcription failed");
    const previous = conversationDrafts[conversation.id] || "";
    conversationDrafts = {
      ...conversationDrafts,
      [conversation.id]: [previous.trim(), payload.text.trim()].filter(Boolean).join("\n\n"),
    };
    activeConversationId = conversation.id;
    stateNotice = "Voice note transcribed";
    render();
  } catch (err) {
    stateNotice = `Voice transcription failed: ${err.message}`;
    render();
  }
}
