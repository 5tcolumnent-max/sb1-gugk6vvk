import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Video, VideoOff } from 'lucide-react';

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
}) {
  // The eye starts OFF every time this view opens (see header).
  const [on, setOn] = useState(false);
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

  const turnOn = async () => {
    setError(null);
    const request = ++requestRef.current;
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('No camera is available on this device — Rex\u2019s eye stays closed.');
        return;
      }
      // Telemetry privacy: the camera feed is a LOCAL preview only.
      // The stream is attached to this component's <video> element
      // and nothing else — no recording, no uploading, no frames
      // sent to Supabase, the bridge, or anywhere else. Turning the
      // eye off stops every track immediately.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      if (requestRef.current !== request) {
        // Flip changed his mind while the browser was asking.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setSwapped(false);
      setOn(true);
    } catch {
      // Denied or unavailable: say so once, in plain words, and stay
      // off. Nothing retries on its own — no permission-prompt loop.
      if (requestRef.current === request) {
        setError('The camera stayed off — permission denied or no camera found. Rex\u2019s eye stays closed.');
      }
    }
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
    <div className="flex h-full w-full flex-col">
      <div className="relative min-h-0 flex-1">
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
              ? 'absolute inset-0 z-0 h-full w-full -scale-x-100 object-cover'
              : 'absolute left-3 top-3 z-10 aspect-video w-32 -scale-x-100 cursor-pointer rounded-xl border-2 border-orange-500/60 object-cover shadow-xl sm:w-40'}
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
      <div className="flex flex-none flex-col items-center gap-2 px-6 pb-4 pt-2">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={on}
          aria-label={on ? 'Rex\u2019s eye (camera) is on — tap to turn it off' : 'Rex\u2019s eye (camera) is off — tap to turn it on'}
          title={on ? 'Rex\u2019s eye is ON — tap to turn off' : 'Rex\u2019s eye is OFF — tap to turn on'}
          className={`flex items-center gap-3 rounded-full border-2 px-6 py-3.5 text-base font-bold transition-colors ${on ? 'border-orange-400/70 bg-orange-500/20 text-orange-100' : 'border-orange-500/50 bg-slate-800/80 text-slate-200'}`}
        >
          {on ? (
            <>
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-500 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-orange-500" />
              </span>
              <Video className="h-6 w-6 text-orange-300" />
              EYE OPEN — tap to close
            </>
          ) : (
            <>
              <VideoOff className="h-6 w-6 text-orange-300" />
              EYE CLOSED — tap to open
            </>
          )}
        </button>
        {error ? (
          <p className="text-center text-sm text-red-300" role="alert">{error}</p>
        ) : (
          <p className="text-center text-xs text-slate-500">Rex&apos;s eye is your phone camera — the picture stays on this phone.</p>
        )}
      </div>
    </div>
  );
}
