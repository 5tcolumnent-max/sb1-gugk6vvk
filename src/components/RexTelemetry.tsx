import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { RefreshCw, Video, VideoOff } from 'lucide-react';
import { MicEmblem } from './RexFace';
import { captureFrameFromVideo, type CapturedFrame } from '../lib/rexVision';

// ── Rex telemetry — Rex's eye (Dec 28, 2026) ─────────────────────────
// Flip's orders (Hub, Dec 28, 2026, 6:02–6:06 PM ET): "activate your
// Telemetry using my camera if possible and using my speaker
// microphone if possible" — then the go word at 6:05 PM, with the
// layout in his own words: "show a little corner of me and the picture
// of what you see with your eye, almost like a face-to-face
// conversation." A second relay of the same direction phrased the
// layout the other way around (camera main, face in the corner), so
// BOTH are covered without asking him again:
//
//   • Default layout (Flip's direct Hub words govern): Rex's face is
//     the main presence; the live camera picture — what Rex sees with
//     his eye, which is Flip — sits in a small rounded corner inset
//     at the top-left, clear of the face's eyes/mouth and clear of
//     the open-mic emblem at the bottom.
//   • Tap the inset and the two swap: the camera picture becomes the
//     main view and Rex's face shrinks to the corner inset. Tap the
//     face inset and they swap back.
//
// The eye is Flip's switch, never Rex's: the camera starts ONLY when
// Flip taps the toggle in this view, and tapping it off stops every
// track immediately. Closing this view unmounts the component, and
// the unmount cleanup stops the stream too — the camera never
// outlives the screen that shows it. Like open mic, the eye starts
// OFF every time; it is never persisted, so a live camera is never a
// surprise left over from last time.
//
// The face itself is passed in by the Hub (faceMain / faceInset) —
// this component owns only the camera and the layout swap, never the
// face's state, the mic, or the conversation.

export default function RexTelemetry({
  faceMain,
  faceInset,
  onEyeChange,
  eyeToggleRef,
  captureFrameRef,
  micOpen,
  onToggleMic,
}: {
  /** Rex's face, main size (the expanded face, emblem included). */
  faceMain: ReactNode;
  /** Rex's face, small — the corner inset while the camera is main. */
  faceInset: ReactNode;
  /** App batch (Dec 29, 2026), optional: called with the eye's
   *  live state whenever it changes, so the face-card menu's
   *  dots can show EYE OPEN / EYE CLOSED as it truly is. The
   *  eye's state still lives here and nowhere else. */
  onEyeChange?: (open: boolean) => void;
  /** App batch (Dec 29, 2026), optional: this component registers
   *  its own `toggle` here, so the face-card menu's camera row
   *  calls the exact same handler as the EYE OPEN button below
   *  — a second road to the one switch, never a second switch. */
  eyeToggleRef?: MutableRefObject<(() => void) | null>;
  /** Vision (Dec 31, 2026), optional: captures one unmirrored JPEG frame
   *  and thumbnail from the live eye when it is already on. Returns null
   *  when the eye is off — never turns the camera on. */
  captureFrameRef?: MutableRefObject<(() => CapturedFrame | null) | null>;
  /** Face-card declutter (Jan 1, 2027): the Hub's real open-mic
   *  state and toggle, shown as the mic pill in the control row
   *  beside the EYE pill. Same switch as before, moved out of the
   *  face so the two pills sit in one row in normal flow. */
  micOpen?: boolean;
  onToggleMic?: () => void;
}) {
  // The eye starts OFF every time this view opens (see header).
  const [on, setOn] = useState(false);
  // Camera facing: front ('user') by default, switchable to back ('environment')
  // while the eye is on. Front preview is mirrored; back preview is not.
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  // Layout swap: false = face main + camera inset (the default);
  // true = camera main + face inset. Reset whenever the eye closes.
  const [swapped, setSwapped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Guards a slow permission prompt: if Flip taps the eye closed
  // while the browser is still asking, the late-arriving stream is
  // stopped on the spot instead of leaving a camera running.
  const requestRef = useRef(0);

  const stopStream = () => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const turnOn = async (facing: 'user' | 'environment' = facingMode) => {
    setError(null);
    const request = ++requestRef.current;
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('No camera is available on this device — Rex\u2019s eye stays closed.');
        return;
      }
      // Telemetry privacy: the live preview stays on this device. A single
      // frame is captured and sent to Gemini only when Flip explicitly
      // teaches Rex an object or asks what he sees. Turning the eye off
      // stops every track immediately.
      stopStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing } },
        audio: false,
      });
      if (requestRef.current !== request) {
        // Flip changed his mind while the browser was asking.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setFacingMode(facing);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => { /* paints on first frame */ });
      }
      setSwapped(false);
      setOn(true);
    } catch {
      // Denied or unavailable: say so once, in plain words, and stay
      // off. Nothing retries on its own — no permission-prompt loop.
      if (requestRef.current === request) {
        setOn(false);
        setError('The camera stayed off — permission denied or no camera found. Rex\u2019s eye stays closed.');
      }
    }
  };

  const switchCamera = () => {
    if (!on) return;
    const next = facingMode === 'user' ? 'environment' : 'user';
    void turnOn(next);
  };

  const turnOff = () => {
    requestRef.current++;
    stopStream();
    setOn(false);
    setSwapped(false);
  };

  const toggle = () => { if (on) turnOff(); else void turnOn(); };

  // App batch (Dec 29, 2026): surface the one switch to the
  // face-card menu — register the toggle and report the state.
  // Both are inert when the Hub does not pass the props, and
  // neither changes anything about the eye itself: it still
  // starts OFF, still starts only on a tap (the menu's camera
  // row is a tap on this same toggle), and still stops on off
  // and on unmount.
  useEffect(() => {
    if (eyeToggleRef) eyeToggleRef.current = toggle;
    if (captureFrameRef) {
      captureFrameRef.current = () => (on ? captureFrameFromVideo(videoRef.current) : null);
    }
  });
  useEffect(() => {
    onEyeChange?.(on);
  }, [on, onEyeChange]);

  // Attach the live stream to the <video> element whenever it mounts
  // or the layout swaps (one persistent element — only its frame
  // changes — so swapping never restarts the camera).
  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (on && video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => { /* the preview paints on its first frame regardless */ });
    }
  }, [on, swapped]);

  // The camera never outlives this view.
  useEffect(() => () => { stopStream(); }, []);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {(!on || !swapped) && <div key="face" className="h-full w-full">{faceMain}</div>}
        {on && (
          <video
            key="eye"
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onClick={!swapped ? (e) => { e.stopPropagation(); setSwapped(true); } : undefined}
            role={!swapped ? 'button' : undefined}
            aria-label={!swapped ? 'Rex\u2019s eye — what Rex sees. Tap to make it the main view' : 'Rex\u2019s eye — what Rex sees'}
            title={!swapped ? 'Tap to make Rex\u2019s eye the main view' : 'Rex\u2019s eye — what Rex sees'}
            className={swapped
              ? `absolute inset-0 z-0 h-full w-full ${facingMode === 'user' ? '-scale-x-100 ' : ''}object-cover`
              : `absolute left-3 top-3 z-10 aspect-video w-32 ${facingMode === 'user' ? '-scale-x-100 ' : ''}cursor-pointer rounded-xl border-2 border-orange-500/60 object-cover shadow-xl sm:w-40`}
          />
        )}
        {on && swapped && (
          <div
            key="chip"
            onClick={() => setSwapped(false)}
            role="button"
            aria-label="Rex\u2019s face — tap to make it the main view again"
            title="Tap to put Rex\u2019s face back in the main view"
            className="absolute left-3 top-3 z-10 cursor-pointer rounded-xl border border-orange-500/40 bg-slate-900/85 px-2 py-1.5 shadow-xl backdrop-blur-sm"
          >
            {faceInset}
          </div>
        )}
      </div>
      <div className="relative z-10 flex flex-none flex-col items-center gap-1.5 px-3 pb-2 pt-1">
        {/* One control row: MIC and EYE side by side when they fit,
            wrapping with a gap when they don't. Never absolutely
            positioned, so they cannot land on the name, the caption,
            or the FROM REX panel. z-10 keeps them above any face
            overflow. Each pill stops the click so a tap cannot also
            reach the face's tap-to-go-back handler. */}
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          {onToggleMic && <MicEmblem open={!!micOpen} onToggle={onToggleMic} />}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); toggle(); }}
            aria-pressed={on}
            aria-label={on ? 'Rex\u2019s eye (camera) is on — tap to turn it off' : 'Rex\u2019s eye (camera) is off — tap to turn it on'}
            title={on ? 'Rex\u2019s eye is ON — tap to turn off' : 'Rex\u2019s eye is OFF — tap to turn on'}
            className={`flex min-h-11 items-center gap-2 rounded-full border-2 px-4 py-2.5 text-sm font-bold transition-colors ${on ? 'border-orange-400/70 bg-orange-500/20 text-orange-100' : 'border-orange-500/50 bg-slate-800/80 text-slate-200'}`}
          >
            {on ? (
              <>
                <span className="relative flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-500 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-orange-500" />
                </span>
                <Video className="h-5 w-5 text-orange-300" />
                EYE OPEN — tap to close
              </>
            ) : (
              <>
                <VideoOff className="h-5 w-5 text-orange-300" />
                EYE CLOSED — tap to open
              </>
            )}
          </button>
          {on && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); switchCamera(); }}
              aria-label={facingMode === 'user' ? 'Switch to back camera' : 'Switch to front camera'}
              title={facingMode === 'user' ? 'Switch to back camera' : 'Switch to front camera'}
              className="flex items-center gap-2 rounded-full border border-slate-600 bg-slate-800/85 px-4 py-3 text-sm font-semibold text-slate-100 hover:bg-slate-700/80 transition-colors"
            >
              <RefreshCw className="h-4 w-4 text-orange-300" />
              {facingMode === 'user' ? 'Back camera' : 'Front camera'}
            </button>
          )}
        </div>
        {error ? (
          <p className="text-center text-sm text-red-300" role="alert">{error}</p>
        ) : (
          <p className="text-center text-xs text-slate-500">
            Rex&apos;s eye stays local unless you teach or ask him — then one photo is sent to Gemini and saved privately.
          </p>
        )}
        <p className="text-center text-xs text-slate-500">Tap Rex&apos;s face to go back</p>
      </div>
    </div>
  );
}
