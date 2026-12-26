// Words into sound, by ElevenLabs. Whoever calls this has checked already whose words they are.
import { refuse } from "../access";
import { env } from "../_generated/server";
import { report } from "../report";

const SPEECH = "https://api.elevenlabs.io/v1/text-to-speech";
const PATIENCE_MS = 10_000;

export const needsVoice = (): string =>
  env.ELEVENLABS_API_KEY ?? refuse("There is no voice here. The words are on the screen.");

export async function spoken(text: string, voice: string, where: string): Promise<ArrayBuffer> {
  const query = new URLSearchParams({ output_format: "mp3_44100_64", enable_logging: "false" });
  const answer = await fetch(`${SPEECH}/${voice}?${query}`, {
    method: "POST",
    headers: { "xi-api-key": needsVoice(), "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5", language_code: "en" }),
    signal: AbortSignal.timeout(PATIENCE_MS),
  }).catch(() => null);
  if (answer?.ok) return await answer.arrayBuffer();
  await report(where, answer ? `http_${answer.status}` : "no_answer");
  return refuse("The voice does not answer. The words are on the screen.");
}
