import { useSpeech } from "../live/speech/useSpeech";
import { Microphone } from "./Microphone";

type Props = {
  /** what they say, again and again, while they say it */
  heard(text: string): void;
  tell(problem: string): void;
  /** the whole sentence, when saying it is enough. Without it the words only stand in the field */
  said?(text: string): void;
  /** in the tap that starts it */
  begin?(): void;
  disabled?: boolean;
};
/** The microphone in a field. Only where there is somebody to listen. */
export function Mic({ heard, tell, said, begin, disabled }: Props) {
  const speech = useSpeech(heard, tell, said);
  return (
    <button
      type="button"
      className="mic"
      aria-pressed={speech.on}
      aria-label={speech.on ? "Stop listening" : "Say it"}
      disabled={disabled}
      onClick={() => {
        if (speech.on) return speech.stop();
        begin?.();
        void speech.start();
      }}
    >
      <Microphone />
    </button>
  );
}
