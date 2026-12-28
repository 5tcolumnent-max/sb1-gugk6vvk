// Luna Hub — open mic ⇄ speech yield controller (Dec 28, 2026).
//
// THE BUG THIS FIXES (Flip's phone report, Dec 28, 2026, 2:46 PM ET:
// "why you not speaking when you open mic… I need you to speak when I
// have you on Open Mic I need you to answer back").
// With Open Mic ON, crew replies posted to the panel as text but were
// never heard. With Open Mic OFF, the same replies spoke fine.
//
// Root cause, in the merged panel code: the open-mic echo guard only
// ever DEFERRED recognition restarts (scheduleOpenMicRestart re-checks
// every ~350 ms while the panel is speaking) and dropped recognition
// results that landed mid-speech. Nothing ever stopped a recognition
// session that was ALREADY RUNNING when a reply began to speak — and
// continuous sessions run long, so at the moment a reply arrived the
// recognizer was almost always mid-session, holding the microphone.
// On Android Chrome a speechSynthesis utterance issued while a
// webkitSpeechRecognition session holds the audio path never starts
// sounding. The panel's own speak watchdog then made the failure
// invisible: after 5 s with synth.speaking still false it judged the
// line jammed, cancelled the unheard utterance, and drained the next
// arrival — which never started either. Replies were silently
// discarded one by one while their text sat on screen. No capture
// session exists with open mic off, so utterances start normally —
// exactly the asymmetry Flip reported.
//
// THE FIX: yield the microphone to the speaker. When any panel speech
// starts while open mic is on, the recognizer RESTS (stopped, restart
// timer cleared). It stays rested until speech has fully ended — the
// whole arrival queue, not just one line — and then continuous
// listening resumes on its own. Echo protection is strengthened, not
// traded away: the recognizer is physically off while the crew
// speaks, and the panel's existing mid-speech result drop stays in
// place for anything that still lands.
//
// This class is the pure, testable model of that yield (same pattern
// as hubVoiceRelay.ts and rexFace.ts): the component injects the real
// stop/start/timer actions; the state machine here decides when they
// fire. With open mic off the controller is inert — speechStarted /
// speechEnded then change nothing observable, so the push-to-talk
// experience is exactly what it was before this file existed.

export interface OpenMicYieldHooks {
  // Rest the recognizer NOW: clear any pending restart timer and stop
  // the live recognition session.
  stopRecognition: () => void;
  // Resume continuous listening (the component's startListening(true)).
  startRecognition: () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
}

// How long after speech fully ends before the mic comes back. Long
// enough for the speech engine's tail (and a chained next line's
// start) to settle; short enough that Flip can answer back naturally.
// Tightened 400 → 150 ms (Dec 28, 2026, Flip: "tighten up the
// response time and on open mic"). Safe at 150: a chained line's
// speechStarted() cancels any pending resume outright (epoch bump +
// cancelResume), so this delay never gates the next spoken line —
// it only covers the TTS tail after the LAST line, and Android's
// recognition start adds its own latency before the mic is live.
export const OPEN_MIC_RESUME_DELAY_MS = 150;

export class OpenMicYield {
  private hooks: OpenMicYieldHooks;
  private openMicOn = false;
  private rested = false;
  // Bumped at every panel-speech start. A resume check scheduled by an
  // earlier line's end only fires if no newer speech has begun since.
  private epoch = 0;
  private resumeTimer: unknown = null;

  constructor(hooks: OpenMicYieldHooks) {
    this.hooks = hooks;
  }

  isRested(): boolean {
    return this.rested;
  }

  isOpenMicOn(): boolean {
    return this.openMicOn;
  }

  // The Open Mic toggle turned on. Any rest left over from a previous
  // session is cleared; the component starts listening itself.
  openMicStarted(): void {
    this.openMicOn = true;
    this.rested = false;
    this.cancelResume();
  }

  // The Open Mic toggle turned off (or the panel closed). No resume
  // may fire after this, whatever was pending.
  openMicStopped(): void {
    this.openMicOn = false;
    this.rested = false;
    this.cancelResume();
  }

  // Any panel speech is starting (arrival queue, tap-to-speak, lane
  // intro — every line goes through the panel's speakTracked). With
  // open mic on, rest the recognizer before the utterance is issued.
  speechStarted(): void {
    this.epoch += 1;
    this.cancelResume();
    if (this.openMicOn && !this.rested) {
      this.rested = true;
      this.hooks.stopRecognition();
    }
  }

  // A spoken line ended. `queueSpeaking` is true while the arrival
  // queue still has lines to drain: then the mic stays rested and the
  // resume decision belongs to queueDrained() when the drain empties.
  speechEnded(queueSpeaking: boolean): void {
    if (!this.openMicOn) return;
    if (queueSpeaking) return;
    this.scheduleResumeCheck();
  }

  // The arrival queue has fully drained (including the watchdog path,
  // where a jammed line's end event may never fire). Re-ask the
  // resume question from here so the mic can never be stranded in
  // the rested state.
  queueDrained(): void {
    if (!this.openMicOn) return;
    this.scheduleResumeCheck();
  }

  private scheduleResumeCheck(): void {
    this.cancelResume();
    const epochAtCheck = this.epoch;
    this.resumeTimer = this.hooks.setTimer(() => {
      this.resumeTimer = null;
      if (!this.openMicOn) return;
      if (this.epoch !== epochAtCheck) return; // newer speech began
      if (!this.rested) return;
      this.rested = false;
      this.hooks.startRecognition();
    }, OPEN_MIC_RESUME_DELAY_MS);
  }

  private cancelResume(): void {
    if (this.resumeTimer !== null) {
      this.hooks.clearTimer(this.resumeTimer);
      this.resumeTimer = null;
    }
  }
}
