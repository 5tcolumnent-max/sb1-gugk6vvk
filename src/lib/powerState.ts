// Prototype One — power-state model and fingerprint event log.
// Brain-Start Integration Spec (Dec 21, 2026), Sections 1 and 4.
// Directed by Flip, Dec 21, 2026: wire the already-decided adjustments into
// the Rex app so that when the brain starts, everything decided is in place.
// This module is additive: it changes no existing behavior. The Robotics
// dashboard reads from it for display, and the body brain (ESP32 #1) is the
// only source of truth for the body's real state.
//
// THE THREE POWER STATES (spec Section 1)
//   State 0 — OFF. No power to the servo rails. The manual emergency
//             shutdown can force this state from ANY state, at any time,
//             with no authentication — it is the standing exception.
//   State 1 — POWERED, INERT. Main power is on; brains and sensors may
//             boot, but there is no servo motion and no autonomous
//             behavior. In Flip's words: "he's just on but he won't do
//             anything."
//   State 2 — ACTIVE. Entered ONLY on a successful fingerprint match from
//             the body's R307 fingerprint module (the owner's enrolled
//             print). Exit back to State 1 on a fingerprint-commanded
//             power-down; exit to State 0 on emergency shutdown or power
//             loss. Sustained overcurrent on a servo rail (INA219) also
//             drops the body back to State 1 behavior and reports.
//
// DISPLAY RULE (spec Section 4): the app reflects the same three states,
// and the app NEVER presents Rex as Active unless the body brain itself
// reports State 2. An unknown or unreported body state displays as Off.
//
// OWNER-AUTH FRAMING (spec Sections 1.4 and 4): one owner, one fingerprint,
// two doors. The app-side sign-in is the owner's fingerprint/passkey on his
// phone (see PasskeyGate / src/lib/passkey.ts — Google sign-in plus the
// fingerprint second step). The body-side door is the R307 module on the
// robot. App sign-in never activates the body; only the fingerprint match
// on the body does.

import { supabase } from './supabase';

export type RexPowerState = 'off' | 'powered-inert' | 'active';

export interface RexPowerStateInfo {
  state: RexPowerState;
  index: number;
  label: string;
  description: string;
}

export const REX_POWER_STATES: Record<RexPowerState, RexPowerStateInfo> = {
  off: {
    state: 'off',
    index: 0,
    label: 'Off',
    description:
      'No power to the servo rails. The manual emergency shutdown forces this state from any state, at any time, with no authentication.',
  },
  'powered-inert': {
    state: 'powered-inert',
    index: 1,
    label: 'Powered — Inert',
    description:
      "Power is on and the brains and sensors may boot, but Rex does not move and does not act on his own — he's just on, and he won't do anything until the owner's fingerprint activates him.",
  },
  active: {
    state: 'active',
    index: 2,
    label: 'Active',
    description:
      "Entered only on a successful fingerprint match from the body's R307 module (the owner's enrolled print). A fingerprint power-down returns Rex to Powered — Inert; emergency shutdown or power loss returns him to Off.",
  },
};

export type PowerTransitionTrigger =
  | 'main-power-on'
  | 'fingerprint-match'
  | 'fingerprint-power-down'
  | 'emergency-shutdown'
  | 'power-loss'
  | 'overcurrent-drop';

const ALLOWED_TRANSITIONS: Record<
  PowerTransitionTrigger,
  { from: RexPowerState[]; to: RexPowerState }
> = {
  'main-power-on': { from: ['off'], to: 'powered-inert' },
  'fingerprint-match': { from: ['powered-inert'], to: 'active' },
  'fingerprint-power-down': { from: ['active'], to: 'powered-inert' },
  'emergency-shutdown': {
    from: ['off', 'powered-inert', 'active'],
    to: 'off',
  },
  'power-loss': { from: ['powered-inert', 'active'], to: 'off' },
  'overcurrent-drop': { from: ['active'], to: 'powered-inert' },
};

export function canTransition(
  from: RexPowerState,
  trigger: PowerTransitionTrigger,
): boolean {
  return ALLOWED_TRANSITIONS[trigger].from.includes(from);
}

export function nextPowerState(
  from: RexPowerState,
  trigger: PowerTransitionTrigger,
): RexPowerState {
  return canTransition(from, trigger)
    ? ALLOWED_TRANSITIONS[trigger].to
    : from;
}

// The one display rule that matters: Active is shown only when the body
// brain itself reports State 2. Anything else — including "we don't know
// yet" — can never render as Active.
export function resolveDisplayedPowerState(
  bodyReported: RexPowerState | null | undefined,
): RexPowerState {
  if (bodyReported === 'active') return 'active';
  if (bodyReported === 'powered-inert') return 'powered-inert';
  return 'off';
}

// ---------------------------------------------------------------------------
// Fingerprint event log (spec Section 4): activation, power-down, and
// emergency shutdown are logged with timestamps, on the same audit trail the
// rest of the app already keeps (public.audit_log_entries, read by the
// Audit Log view). Events from the body carry module 'PrototypeOnePower'.
// ---------------------------------------------------------------------------

export const POWER_EVENT_MODULE = 'PrototypeOnePower';
export const POWER_EVENT_ENTITY_ID = 'prototype-one';
export const POWER_EVENT_ENTITY_TYPE = 'robot';

export type FingerprintEventKind =
  | 'activation'
  | 'power-down'
  | 'emergency-shutdown';

export const FINGERPRINT_EVENT_ACTIONS: Record<FingerprintEventKind, string> =
  {
    activation: 'FINGERPRINT_ACTIVATION',
    'power-down': 'FINGERPRINT_POWER_DOWN',
    'emergency-shutdown': 'EMERGENCY_SHUTDOWN',
  };

const ACTION_TO_KIND: Record<string, FingerprintEventKind> = {
  FINGERPRINT_ACTIVATION: 'activation',
  FINGERPRINT_POWER_DOWN: 'power-down',
  EMERGENCY_SHUTDOWN: 'emergency-shutdown',
};

const EVENT_SEVERITY: Record<FingerprintEventKind, string> = {
  activation: 'success',
  'power-down': 'info',
  'emergency-shutdown': 'critical',
};

export interface FingerprintEvent {
  id: string;
  timestamp: string;
  kind: FingerprintEventKind;
  action: string;
  detail: string;
  severity: string;
}

export async function recordFingerprintEvent(
  userId: string,
  kind: FingerprintEventKind,
  detail: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from('audit_log_entries').insert({
    user_id: userId,
    timestamp: new Date().toISOString(),
    module: POWER_EVENT_MODULE,
    action: FINGERPRINT_EVENT_ACTIONS[kind],
    detail,
    severity: EVENT_SEVERITY[kind],
    entity_id: POWER_EVENT_ENTITY_ID,
    entity_type: POWER_EVENT_ENTITY_TYPE,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function fetchFingerprintEvents(
  limit = 25,
): Promise<FingerprintEvent[]> {
  const { data } = await supabase
    .from('audit_log_entries')
    .select('*')
    .eq('module', POWER_EVENT_MODULE)
    .order('timestamp', { ascending: false })
    .limit(limit);

  return (data || [])
    .map((d: Record<string, string>) => ({
      id: d.id,
      timestamp: d.timestamp,
      kind: ACTION_TO_KIND[d.action] ?? 'activation',
      action: d.action,
      detail: d.detail,
      severity: d.severity || 'info',
    }))
    .filter((e: FingerprintEvent) => ACTION_TO_KIND[e.action] !== undefined);
}
