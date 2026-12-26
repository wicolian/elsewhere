import worklet from "./worklet.js?url";

const SERVICE = "wss://streaming.assemblyai.com/v3/ws";
const MODEL = "assemblyai-stt-3-7-realtime-agent";

export type Listening = { stop(): void };
type Options = {
  /** a token from our server that is good for one minute */
  token: string;
  /** everything said so far. Called again and again while somebody speaks */
  heard(text: string): void;
  /** they said something and stopped to breathe, so it may be all */
  paused?(): void;
  /** it is over: you stopped, the time was up, or the line dropped */
  ended(problem: string | null): void;
};

/** From the microphone straight to the speech service, and the words back. No sound passes through our server. */
export async function listen(
  microphone: MediaStream,
  { token, heard, paused, ended }: Options,
): Promise<Listening> {
  const audio = new AudioContext();
  const turns: string[] = [];
  let over = false;
  let line: WebSocket | undefined;
  const end = (problem: string | null) => {
    if (over) return;
    over = true;
    for (const track of microphone.getTracks()) track.stop();
    void audio.close();
    line?.close();
    ended(problem);
  };

  await audio.audioWorklet.addModule(worklet);
  const rate = audio.sampleRate / Math.max(1, Math.floor(audio.sampleRate / 16_000));
  const query = new URLSearchParams({ sample_rate: String(Math.round(rate)), speech_model: MODEL, token });
  line = new WebSocket(`${SERVICE}?${query}`);
  const tap = new AudioWorkletNode(audio, "microphone");
  tap.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    if (line?.readyState === WebSocket.OPEN) line.send(data);
  };
  audio.createMediaStreamSource(microphone).connect(tap);

  line.onmessage = ({ data }: MessageEvent<string>) => {
    const message = JSON.parse(data) as {
      type: string;
      turn_order?: number;
      transcript?: string;
      end_of_turn?: boolean;
    };
    if (message.type === "Turn") {
      // A turn is sent again whenever more of it is understood. The last one counts.
      turns[message.turn_order ?? 0] = message.transcript ?? "";
      heard(turns.filter(Boolean).join(" "));
      if (message.end_of_turn && message.transcript) paused?.();
    }
    if (message.type === "Termination") end(null);
  };
  line.onclose = ({ code }) =>
    end(code === 1000 || over ? null : "The microphone line dropped. Type the rest.");

  return {
    stop() {
      // Asking for the end first brings back the last words.
      if (line?.readyState === WebSocket.OPEN) line.send(JSON.stringify({ type: "Terminate" }));
      setTimeout(() => end(null), 1500);
    },
  };
}
