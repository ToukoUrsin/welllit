// WellLitVoice.ts
// Owns: the hands-free "done" by voice -- a tiny VoiceSource interface (start/stop/listening), the real source on
// Spectacles' ASR Module (require("LensStudio:AsrModule")), and the command match.
// WellLitMain decides when to listen (running phase only) and what a command does (the Done path).
// A LEAF test swaps in its own VoiceSource to feed transcripts; nothing here fakes speech.
// Must NOT: touch the scene or the protocol state.

/** Delivers transcripts while started. isFinal=false are live partials, isFinal=true a finished phrase. */
export interface VoiceSource {
  start(onTranscript: (text: string, isFinal: boolean) => void): void;
  stop(): void;
  isListening(): boolean;
}

/** True only for a transcript that is just "done" or "next" (case, punctuation and outer spaces ignored). */
export function isDoneCommand(text: string): boolean {
  return doneCommandWord(text) !== null;
}

/** "done" / "next" when the transcript is just that word (case, punctuation, outer spaces ignored), else null. */
export function doneCommandWord(text: string): string | null {
  const w = voiceCommandWord(text);
  return w === "done" || w === "next" ? w : null;
}

/** "undo" / "back" when the transcript is just that word, else null. */
export function undoCommandWord(text: string): string | null {
  const w = voiceCommandWord(text);
  return w === "undo" || w === "back" ? w : null;
}

/** The transcript as one bare command word (done / next / undo / back), or null for anything else. */
function voiceCommandWord(text: string): string | null {
  if (!text) return null;
  const t = text
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, " ") // punctuation -> space ("Done." "DONE!" "done?")
    .replace(/\s+/g, " ")
    .trim();
  return t === "done" || t === "next" || t === "undo" || t === "back" ? t : null;
}

const STATUS_NAMES: { [code: number]: string } = {};

/** Spectacles ASR Module (Lens Studio 5.9+, Snap OS 5.61+; needs internet). Logs every status verbatim. */
export class AsrVoiceSource implements VoiceSource {
  private asr: AsrModule | null = null;
  private listening = false;

  start(onTranscript: (text: string, isFinal: boolean) => void): void {
    if (this.listening) return;
    try {
      if (!this.asr) this.asr = require("LensStudio:AsrModule") as AsrModule;
      if (STATUS_NAMES[AsrModule.AsrStatusCode.Success] === undefined) {
        STATUS_NAMES[AsrModule.AsrStatusCode.Success] = "Success";
        STATUS_NAMES[AsrModule.AsrStatusCode.InternalError] = "InternalError";
        STATUS_NAMES[AsrModule.AsrStatusCode.Unauthenticated] = "Unauthenticated";
        STATUS_NAMES[AsrModule.AsrStatusCode.NoInternet] = "NoInternet";
      }
      const options = AsrModule.AsrTranscriptionOptions.create();
      options.mode = AsrModule.AsrMode.Balanced; // short commands: a little faster than HighAccuracy
      options.silenceUntilTerminationMs = 600; // a one-word command ends quickly
      options.language = "en";
      options.onTranscriptionUpdateEvent.add((e: AsrModule.TranscriptionUpdateEvent) => {
        if (this.listening) onTranscript(e.text, e.isFinal);
      });
      options.onTranscriptionErrorEvent.add((code: AsrModule.AsrStatusCode) => {
        const name = STATUS_NAMES[code] !== undefined ? STATUS_NAMES[code] : "code " + code;
        print("WellLitVoice: ASR error " + name + " (" + code + ")");
        // The session is over after an error (e.g. Unauthenticated when Lens Studio is not signed in); report it as
        // not listening rather than pretend. The Done pinch still works.
        if (code !== AsrModule.AsrStatusCode.Success) this.listening = false;
      });
      this.asr.startTranscribing(options);
      this.listening = true;
      print("WellLitVoice: ASR listening (say \"done\" or \"next\")");
    } catch (e) {
      this.listening = false;
      print("WellLitVoice: ASR could not start: " + e);
    }
  }

  stop(): void {
    if (!this.listening) return;
    this.listening = false;
    try {
      if (this.asr) {
        this.asr.stopTranscribing().then(
          () => print("WellLitVoice: ASR stopped"),
          (err: any) => print("WellLitVoice: ASR stop error: " + err)
        );
      }
    } catch (e) {
      print("WellLitVoice: ASR stop threw: " + e);
    }
  }

  isListening(): boolean {
    return this.listening;
  }
}
