/*
 * WHY: Voice notes are optional and should stay isolated from core canvas serving.
 * WHAT: Sends uploaded audio to OpenAI transcription when a runtime API key exists.
 */

const { defaultTranscribeModel } = require("./config");

/*
 * WHAT: Implements `transcribeAudioFile`.
 * WHY: Keeps this server behavior explicit at the function boundary.
 */
async function transcribeAudioFile(audio) {
  /*
   * WHAT: Convert an uploaded audio file into text.
   * WHY: Conversation notes can be dictated while keeping API credentials runtime-only.
   */
  const mockText = process.env.OPENAI_TRANSCRIBE_MOCK_TEXT;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (mockText) {
    /*
     * WHAT: Return deterministic mock text when configured.
     * WHY: Local validation should not require a network call or secret.
     */
    return mockText;
  }
  const apiKey = process.env.OPENAI_API_KEY;
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!apiKey) {
    /*
     * WHAT: Reject transcription without a runtime key.
     * WHY: The repository must not contain or invent API credentials.
     */
    throw new Error("missing_openai_key");
  }
  const form = new FormData();
  form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || defaultTranscribeModel);
  form.append("file", new Blob([new Uint8Array(audio.buffer)], { type: audio.mime }), audio.filename || "audio.webm");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  /* WHAT: Evaluates the conditional path below. WHY: Keeps branch intent visible. */
  if (!response.ok) {
    /*
     * WHAT: Preserve the upstream status in the error.
     * WHY: Operators need enough detail to diagnose provider failures.
     */
    throw new Error(`transcribe_failed:${response.status}`);
  }
  const payload = await response.json();
  return typeof payload.text === "string" ? payload.text : "";
}

module.exports = { transcribeAudioFile };
