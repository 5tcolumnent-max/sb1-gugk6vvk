/* eslint-disable @typescript-eslint/no-explicit-any -- Browser speech recognition is not consistently present in TypeScript's DOM types. */
// One speech-input controller for Talk and Open mic. Interim words are
// displayed only; completed fragments are joined across short pauses.
export type VoiceMode = 'off' | 'talk' | 'open';

export interface VoiceSnapshot {
  mode: VoiceMode;
  listening: boolean;
  paused: boolean;
  finishing: boolean;
  heard: string;
  phase: 'idle' | 'starting' | 'listening' | 'restarting' | 'paused' | 'busy' | 'finishing';
  detail: string;
}

interface VoiceHooks {
  enabled: () => boolean;
  lane: () => string;
  send: (text: string, lane: string) => void;
  change: (state: VoiceSnapshot) => void;
  notice: (error: string) => void;
}

interface Session {
  owner: RexVoice;
  rec: any;
  done: boolean;
  discarded: boolean;
  finalizing: boolean;
  handled: Set<number>;
  interim: Map<number, string>;
  error: string;
  started: number;
  stopTimer: number | null;
}

const occupied = new Set<Session>();
const releaseWaiters = new Set<() => void>();
const audioReleasers = new Set<() => boolean>();
let currentController: RexVoice | null = null;
let permissionBusy = false;

export const VOICE_SEND_DELAY_MS = 1800;
export const VOICE_INCOMPLETE_DELAY_MS = 3600;
const RESUME_AFTER_SPEECH_MS = 450;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const words = (s: string) => clean(s.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ')).split(' ').filter(Boolean);

export function registerVoiceAudioRelease(release: () => boolean): () => void {
  audioReleasers.add(release);
  return () => { audioReleasers.delete(release); };
}

function releaseAudioMonitors(): boolean {
  let released = false;
  for (const release of audioReleasers) {
    try { if (release()) released = true; } catch { /* release the remaining streams */ }
  }
  return released;
}

function recognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

function notifyRelease() {
  if (occupied.size === 0) {
    for (const resolve of [...releaseWaiters]) resolve();
  }
}

export async function requestRexMicrophonePermission(): Promise<void> {
  if (permissionBusy) return;
  permissionBusy = true;
  try {
    currentController?.permissionChanged(true);
    if (occupied.size) {
      await new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(timer);
          releaseWaiters.delete(done);
          resolve();
        };
        const timer = window.setTimeout(done, 1200);
        releaseWaiters.add(done);
        notifyRelease();
      });
    }
    releaseAudioMonitors();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      stream.getTracks().forEach((track) => track.stop());
    } finally {
      stream.getAudioTracks().forEach((track) => track.stop());
    }
  } finally {
    permissionBusy = false;
    currentController?.permissionChanged(false);
  }
}

const INCOMPLETE = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'to', 'of', 'for', 'with', 'from',
  'on', 'in', 'into', 'at', 'by', 'as', 'if', 'that', 'because', 'so',
  'can', 'could', 'would', 'will', 'you', 'your', 'my', 'is', 'are',
  'please', 'i', 'we', 'what', 'how', 'when', 'where', 'have', 'seen', 'all',
]);

export class RexVoice {
  hooks: VoiceHooks;
  mode: VoiceMode = 'off';
  private session: Session | null = null;
  private listening = false;
  private finishing = false;
  private buffer = '';
  private bufferLane = '';
  private lastHeard = '';
  private detail = '';
  private sendTimer: number | null = null;
  private restartTimer: number | null = null;
  private resumeTimer: number | null = null;
  private cooldown = false;
  private monitor: number | null = null;
  private outputs = new Map<number, { text: string; at: number }>();
  private nextOutput = 0;
  private recentSpeech: { text: string; ended: number }[] = [];
  private idleOutputSince = 0;
  private failures = 0;
  private captureFailures = 0;
  private busy = false;
  private disposed = false;
  private used = false;

  constructor(hooks: VoiceHooks) {
    this.hooks = hooks;
  }

  mount() {
    this.disposed = false;
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get supported() { return !!recognitionCtor(); }

  private interimText(): string {
    const s = this.session;
    if (!s || s.done || s.discarded) return '';
    return clean([...s.interim.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]).join(' '));
  }

  private combined(): string {
    return clean([this.buffer, this.interimText()].filter(Boolean).join(' '));
  }

  private emit() {
    if (this.disposed) return;
    const paused = this.outputBlocked();
    let phase: VoiceSnapshot['phase'] = 'idle';
    if (this.finishing) phase = 'finishing';
    else if (this.mode !== 'off') {
      if (this.busy || permissionBusy) phase = 'busy';
      else if (paused) phase = 'paused';
      else if (this.listening) phase = 'listening';
      else if (this.session) phase = 'starting';
      else phase = 'restarting';
    }
    this.hooks.change({
      mode: this.mode,
      listening: this.listening && !paused,
      paused: paused && this.mode !== 'off',
      finishing: this.finishing,
      heard: this.combined() || this.lastHeard,
      phase,
      detail: this.detail,
    });
  }

  private clear(name: 'sendTimer' | 'restartTimer' | 'resumeTimer') {
    const id = this[name];
    if (id !== null) window.clearTimeout(id);
    this[name] = null;
  }

  private outputBlocked() {
    if (this.outputs.size || this.cooldown) return true;
    try {
      const synth = window.speechSynthesis;
      // Only block on browser playback while this controller is aware of
      // speech; unrelated stuck synthesis must not disable the microphone.
      if (synth && this.synthObserved && (synth.speaking || synth.pending)) return true;
    } catch { /* speech output unavailable */ }
    return false;
  }
  private synthObserved = false;

  private ensureMonitor() {
    if (this.monitor !== null || this.disposed) return;
    if (this.mode === 'off' && !this.outputs.size && !this.cooldown && !this.synthObserved) return;
    this.monitor = window.setInterval(() => this.checkOutput(), 300);
  }

  private checkOutput() {
    const now = Date.now();
    let active = false;
    try {
      active = !!(window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending));
    } catch { /* unavailable */ }
    if (this.outputs.size) {
      const newest = Math.max(...[...this.outputs.values()].map((o) => o.at));
      if (!active && now - newest > 1500) {
        if (!this.idleOutputSince) this.idleOutputSince = now;
        if (now - this.idleOutputSince > 1800) {
          // Android occasionally never delivers the final speech event.
          for (const id of [...this.outputs.keys()]) this.endSpeech(id);
        }
      } else {
        this.idleOutputSince = 0;
      }
    }
    if (this.synthObserved && !active && !this.outputs.size) {
      this.synthObserved = false;
      this.startCooldown();
    }
    if (this.mode !== 'off' && !this.session && !this.finishing && !this.outputBlocked() && !permissionBusy && this.restartTimer === null) {
      this.begin(300);
    }
    if (this.mode === 'off' && !this.outputs.size && !this.cooldown && !this.synthObserved && this.monitor !== null) {
      window.clearInterval(this.monitor);
      this.monitor = null;
    }
  }

  beginSpeech(text: string, interrupt: boolean): number {
    if (interrupt) {
      for (const [id, out] of this.outputs) {
        this.rememberSpeech(out.text);
        this.outputs.delete(id);
      }
    }
    const id = ++this.nextOutput;
    this.outputs.set(id, { text, at: Date.now() });
    this.idleOutputSince = 0;
    this.synthObserved = true;
    this.clear('resumeTimer');
    this.cooldown = false;
    this.clear('restartTimer');
    this.clear('sendTimer');
    this.preserveInterim();
    if (this.session) this.discardSession(this.session);
    this.listening = false;
    if (this.finishing) {
      // The user already asked to finish; deliver what was captured.
      this.finishNow();
    }
    this.ensureMonitor();
    this.emit();
    return id;
  }

  private rememberSpeech(text: string) {
    const now = Date.now();
    this.recentSpeech = this.recentSpeech.filter((s) => now - s.ended < 3000);
    this.recentSpeech.push({ text, ended: now });
  }

  endSpeech(id: number) {
    const out = this.outputs.get(id);
    if (!out) return;
    this.outputs.delete(id);
    this.rememberSpeech(out.text);
    if (!this.outputs.size) this.startCooldown();
    this.emit();
  }

  cancelSpeech() {
    for (const out of this.outputs.values()) this.rememberSpeech(out.text);
    this.outputs.clear();
    this.synthObserved = false;
    this.startCooldown();
    this.emit();
  }

  private startCooldown() {
    this.clear('resumeTimer');
    this.cooldown = true;
    this.resumeTimer = window.setTimeout(() => {
      this.resumeTimer = null;
      this.cooldown = false;
      let active = false;
      try {
        active = !!(window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending));
      } catch { /* unavailable */ }
      if (!active) this.synthObserved = false;
      else if (this.synthObserved && !this.outputs.size) {
        // Avoid remaining paused forever if Android reports stale playback.
        this.cooldown = true;
        this.resumeTimer = window.setTimeout(() => {
          this.resumeTimer = null;
          this.cooldown = false;
          this.synthObserved = false;
          this.resumeInput();
        }, 1500);
        this.emit();
        return;
      }
      this.resumeInput();
    }, RESUME_AFTER_SPEECH_MS);
    this.ensureMonitor();
  }

  private resumeInput() {
    if (this.disposed) return;
    if (this.mode !== 'off' && this.buffer) this.scheduleSend();
    this.begin();
    this.emit();
  }

  permissionChanged(busy: boolean) {
    if (this.disposed) return;
    if (busy) {
      this.clear('restartTimer');
      this.clear('sendTimer');
      this.preserveInterim();
      if (this.session) this.discardSession(this.session);
      this.listening = false;
      if (this.finishing) this.finishNow();
      this.emit();
    } else {
      this.begin(250);
      if (this.mode !== 'off' && this.buffer && !this.outputBlocked()) this.scheduleSend();
      this.emit();
    }
  }

  private onVisibility = () => {
    if (document.visibilityState === 'visible') {
      this.checkOutput();
      this.begin();
    }
  };

  start(mode: Exclude<VoiceMode, 'off'>) {
    if (!recognitionCtor()) { this.hooks.notice('unsupported'); return; }
    if (!this.hooks.enabled()) { this.hooks.notice('disabled'); return; }
    if (this.mode !== 'off') return;
    if (currentController && currentController !== this) currentController.stop(false);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    currentController = this;
    this.disposed = false;
    this.used = true;
    this.mode = mode;
    this.finishing = false;
    this.failures = 0;
    this.captureFailures = 0;
    this.busy = false;
    this.detail = '';
    this.lastHeard = '';
    this.buffer = '';
    const released = releaseAudioMonitors();
    this.ensureMonitor();
    this.begin(released ? 200 : 0);
    this.emit();
  }

  // Switching from a single Talk turn to Open mic keeps any words already heard.
  switchToOpen() {
    if (this.mode === 'open') return;
    if (this.mode === 'off') { this.start('open'); return; }
    if (!this.hooks.enabled()) { this.hooks.notice('disabled'); return; }
    if (this.finishing) {
      this.finishNow();
      this.start('open');
      return;
    }
    this.preserveInterim();
    if (this.session) this.discardSession(this.session);
    this.listening = false;
    this.mode = 'open';
    if (this.buffer && !this.outputBlocked()) this.scheduleSend();
    this.begin(100);
    this.emit();
  }

  // Graceful stop: let the browser deliver its final result before sending.
  stop(deliver = true) {
    if (this.mode === 'off') return;
    if (!deliver) {
      this.clear('sendTimer');
      this.clear('restartTimer');
      if (this.session) this.discardSession(this.session);
      this.buffer = '';
      this.mode = 'off';
      this.listening = false;
      this.finishing = false;
      this.busy = false;
      this.emit();
      return;
    }
    this.clear('sendTimer');
    this.clear('restartTimer');
    this.finishing = true;
    const s = this.session;
    if (s && !s.done && !s.discarded) {
      this.requestFinal(s);
      this.emit();
    } else {
      this.finishNow();
    }
  }

  // The master microphone switch stops capture immediately.
  disable() {
    if (this.mode === 'off') return;
    this.preserveInterim();
    this.finishNow();
  }

  flushNow() {
    if (this.mode === 'off') return;
    this.clear('sendTimer');
    this.preserveInterim();
    if (this.session) this.discardSession(this.session);
    this.listening = false;
    this.flush();
    if (this.finishing) {
      this.finishNow();
      return;
    }
    this.begin(300);
    this.emit();
  }

  private finishNow() {
    const wasTalk = this.mode === 'talk';
    this.clear('sendTimer');
    this.clear('restartTimer');
    if (this.session) {
      this.preserveInterim();
      this.discardSession(this.session);
    } 
    this.mode = 'off';
    this.listening = false;
    this.finishing = false;
    this.busy = false;
    const hadText = !!this.buffer;
    this.flush();
    if (wasTalk && !hadText && !this.lastHeard && !this.detail) {
      this.detail = 'Microphone is off.';
    }
    this.emit();
  }

  private begin(delay = 0) {
    if (this.disposed || this.mode === 'off' || this.finishing) return;
    if (this.session || this.outputBlocked() || permissionBusy) return;
    if (document.visibilityState === 'hidden' && delay > 0) {
      // Keep the user's chosen mode; visibilitychange resumes it.
      return;
    }
    if (delay > 0) {
      if (this.restartTimer !== null) return;
      this.restartTimer = window.setTimeout(() => {
        this.restartTimer = null;
        this.begin();
      }, delay);
      return;
    }
    if (this.restartTimer !== null) return;
    if (!this.hooks.enabled()) {
      this.stop(false);
      this.hooks.notice('disabled');
      return;
    }
    if (occupied.size) {
      this.begin(100);
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) { this.fail('unsupported'); return; }
    releaseAudioMonitors();

    let rec: any;
    try { rec = new Ctor(); } catch (e: any) {
      this.fail(String(e?.name || 'unknown'));
      return;
    }
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const s: Session = {
      owner: this, rec, done: false, discarded: false, finalizing: false,
      handled: new Set(), interim: new Map(), error: '', started: Date.now(), stopTimer: null,
    };
    this.session = s;
    occupied.add(s);

    rec.onstart = () => {
      if (!this.valid(s)) return;
      this.listening = true;
      this.busy = false;
      this.detail = '';
      this.emit();
    };
    rec.onspeechstart = () => {
      if (!this.valid(s)) return;
      if (this.buffer || s.interim.size) this.scheduleSend(true);
    };
    rec.onresult = (event: any) => {
      if (!this.valid(s) || !event?.results) return;
      if (this.outputBlocked() || permissionBusy) return;
      let changed = false;
      for (let i = 0; i < event.results.length; i += 1) {
        if (s.handled.has(i)) continue;
        const result = event.results[i];
        const transcript = clean(String(result?.[0]?.transcript || ''));
        if (!transcript) continue;
        if (this.isEcho(transcript)) {
          s.interim.delete(i);
          if (result.isFinal) s.handled.add(i);
          continue;
        }
        if (!this.buffer && !s.interim.size) this.bufferLane = this.hooks.lane();
        if (result.isFinal) {
          s.handled.add(i);
          s.interim.delete(i);
          this.append(transcript);
          changed = true;
        } else if (s.interim.get(i) !== transcript) {
          s.interim.set(i, transcript);
          changed = true;
        }
      }
      if (changed) {
        this.listening = !s.finalizing;
        this.failures = 0;
        this.captureFailures = 0;
        this.busy = false;
        if (!this.finishing && !s.finalizing) this.scheduleSend();
        this.emit();
      }
    };
    rec.onerror = (event: any) => {
      if (s.done || s.discarded || this.session !== s) return;
      s.error = String(event?.error || 'unknown');
      this.listening = false;
      const err = s.error;
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'language-not-supported') {
        this.preserveInterim();
        this.fail(err);
        return;
      }
      if (err === 'audio-capture') {
        this.busy = true;
        this.detail = 'Mic busy — it may be in use by a call or another app.';
        releaseAudioMonitors();
      }
      this.emit();
      // Normally onerror is followed by onend. Recover if Android omits it.
      if (s.stopTimer === null) {
        s.stopTimer = window.setTimeout(() => {
          s.stopTimer = null;
          if (!s.done) {
            this.finalizeSession(s);
            try { s.rec.abort(); } catch { /* already ended */ }
          }
        }, 1500);
      }
    };
    rec.onend = () => this.finalizeSession(s);

    try {
      rec.start();
    } catch (e: any) {
      s.error = String(e?.name || 'unknown');
      this.finalizeSession(s);
    }
  }

  private valid(s: Session) {
    return !this.disposed && !s.done && !s.discarded && this.session === s && this.mode !== 'off';
  }

  private isEcho(text: string): boolean {
    const w = words(text);
    if (w.length < 4) return false;
    const now = Date.now();
    const needle = ' ' + w.join(' ') + ' ';
    return this.recentSpeech.some((s) =>
      now - s.ended < 2500 && (' ' + words(s.text).join(' ') + ' ').includes(needle)
    );
  }

  private append(text: string) {
    const t = clean(text);
    if (!t) return;
    if (!this.buffer && !this.bufferLane) this.bufferLane = this.hooks.lane();
    this.buffer = clean(this.buffer ? this.buffer + ' ' + t : t);
  }

  private preserveInterim() {
    const s = this.session;
    if (!s || s.done || s.discarded) return;
    const interim = this.interimText();
    s.interim.clear();
    if (interim) this.append(interim);
  }

  private discardSession(s: Session) {
    s.discarded = true;
    if (this.session === s) {
      this.session = null;
      this.listening = false;
    }
    if (s.stopTimer !== null) window.clearTimeout(s.stopTimer);
    s.stopTimer = window.setTimeout(() => {
      s.stopTimer = null;
      this.release(s);
      this.begin();
    }, 1000);
    try { s.rec.abort(); } catch {
      this.release(s);
    }
  }

  private release(s: Session) {
    s.done = true;
    if (s.stopTimer !== null) window.clearTimeout(s.stopTimer);
    s.stopTimer = null;
    occupied.delete(s);
    notifyRelease();
  }

  private requestFinal(s: Session) {
    if (s.finalizing) return;
    s.finalizing = true;
    if (s.stopTimer !== null) window.clearTimeout(s.stopTimer);
    s.stopTimer = window.setTimeout(() => {
      s.stopTimer = null;
      if (s.done) return;
      this.finalizeSession(s);
      try { s.rec.abort(); } catch { /* already ended */ }
    }, 1200);
    try { s.rec.stop(); } catch {
      this.finalizeSession(s);
    }
  }

  private finalizeSession(s: Session) {
    if (s.done) return;
    if (s.discarded || this.session !== s) {
      this.release(s);
      this.begin();
      return;
    }
    // Some Android browsers end with interim text and no final event.
    // Use that text only now, after the recognition session has ended.
    this.preserveInterim();
    this.release(s);
    this.session = null;
    this.listening = false;
    if (this.disposed) return;

    if (this.finishing || s.finalizing) {
      if (this.mode === 'talk' || this.finishing) {
        this.finishNow();
        return;
      }
      this.flush();
      this.begin(300);
      this.emit();
      return;
    }

    const err = s.error;
    if (err === 'audio-capture') {
      this.captureFailures += 1;
      this.busy = true;
      if (this.captureFailures > 2) {
        this.fail('audio-capture');
        return;
      }
      this.detail = 'Mic busy — trying again… End any call or close other apps using the microphone.';
      this.begin(900 * this.captureFailures);
      this.emit();
      return;
    }

    if (this.mode === 'talk' && !this.buffer) {
      this.mode = 'off';
      this.clear('sendTimer');
      if (err && err !== 'aborted') this.hooks.notice(err);
      this.detail = err === 'audio-capture' ? 'Mic busy.' : 'Not listening. Tap Talk to try again.';
      this.emit();
      return;
    }

    if (this.mode === 'off') { this.emit(); return; }
    let delay = 300;
    if (err === 'network') {
      this.failures += 1;
      delay = Math.min(5000, 1000 * this.failures);
      this.detail = 'Voice recognition lost its connection — trying again…';
      this.hooks.notice('network');
      if (this.failures >= 5) { this.fail('network'); return; }
    } else if (err && err !== 'no-speech' && err !== 'aborted') {
      this.failures += 1;
      delay = Math.min(5000, 700 * this.failures);
      if (this.failures >= 5) { this.fail(err); return; }
    } else if (Date.now() - s.started < 700) {
      delay = 800;
    }
    if (this.buffer) this.scheduleSend();
    this.begin(delay);
    this.emit();
  }

  private scheduleSend(speechStarted = false) {
    if (!this.buffer && !this.interimText()) return;
    this.clear('sendTimer');
    const text = this.combined();
    const w = words(text);
    const last = w[w.length - 1] || '';
    let delay = VOICE_SEND_DELAY_MS;
    if (INCOMPLETE.has(last)) delay = VOICE_INCOMPLETE_DELAY_MS;
    else if (w.length === 1) delay = 2400;
    if (last === 'over' && w.length > 1) delay = 350;
    if (/[.!?]$/.test(text) && last !== 'over' && !INCOMPLETE.has(last)) delay = 1400;
    if (text.toLowerCase().replace(/[.!?]+$/, '') === 'stop' ||
        /^stop (talking|speaking)[.!?]?$/i.test(text)) delay = 150;
    if (speechStarted) delay = Math.max(delay, 2200);
    this.sendTimer = window.setTimeout(() => {
      this.sendTimer = null;
      if (this.disposed || this.mode === 'off' || this.finishing) return;
      if (this.outputBlocked() || permissionBusy) return;
      const s = this.session;
      if (this.mode === 'talk') {
        this.stop(true);
      } else if (s && s.interim.size && !s.discarded) {
        // Ask the browser for the final transcription before sending.
        this.requestFinal(s);
      } else {
        this.flush();
        this.emit();
      }
    }, delay);
  }

  private flush() {
    this.clear('sendTimer');
    const text = clean(this.buffer);
    const lane = this.bufferLane || this.hooks.lane();
    this.buffer = '';
    this.bufferLane = '';
    if (!text) return;
    this.lastHeard = text;
    this.hooks.send(text, lane);
  }

  private fail(error: string) {
    this.clear('sendTimer');
    this.clear('restartTimer');
    this.preserveInterim();
    if (this.session) this.discardSession(this.session);
    this.mode = 'off';
    this.listening = false;
    this.finishing = false;
    this.busy = false;
    this.detail = error === 'audio-capture'
      ? 'Mic busy — end any call or close the other app using the microphone, then try again.'
      : 'Microphone stopped. Check the microphone message and try again.';
    // Preserve speech that was successfully captured before the failure.
    this.flush();
    this.hooks.notice(error);
    this.emit();
  }

  get hasUsed() { return this.used; }

  dispose() {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.disposed = true;
    this.clear('sendTimer');
    this.clear('restartTimer');
    this.clear('resumeTimer');
    if (this.monitor !== null) window.clearInterval(this.monitor);
    this.monitor = null;
    if (this.session) this.discardSession(this.session);
    this.mode = 'off';
    this.listening = false;
    this.finishing = false;
    this.buffer = '';
    this.outputs.clear();
    this.cooldown = false;
    this.synthObserved = false;
    if (currentController === this) currentController = null;
  }
}
