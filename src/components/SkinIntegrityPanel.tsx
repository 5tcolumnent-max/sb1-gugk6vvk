import { useState } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Layers,
  Cable,
  Wrench,
  FlaskConical,
  RotateCcw,
  Info,
} from 'lucide-react';
import {
  COLOR_CODE_NOTE,
  DESIGN_STAGE_DISCLAIMER,
  GRID_READ_PATH,
  GRID_SOURCE_NOTE,
  LIVE_SENSOR_FEED,
  MAINTENANCE_PRINCIPLE,
  SENSOR_PURPOSE_NOTE,
  SIMULATION_DISCLAIMER,
  SIMULATION_LABEL,
  SKIN_INTEGRITY_TITLE,
  SKIN_LAYER_STATUS_LABEL,
  SKIN_MIXTURE_NOTE,
  SKIN_SYSTEM,
  SKIN_SYSTEM_POSITION,
  SKIN_ZONE_STATE_LABELS,
  SKIN_ZONES,
  createSkinIntegrityState,
  createSkinSimulation,
  selfCheckSkin,
  simBreachZone,
  simFitZone,
  simPatchZone,
  simSelfCheck,
  simulationEndStateReport,
  type SkinZoneState,
} from '../lib/skinIntegrity';

// Prototype One — SKIN INTEGRITY panel (Rex app side).
// Flip's design direction, Dec 26, 2026: the outer skin carries a grid
// of light points in named zones; a damaged point breaks its zone's
// loop and the system reports the breach BY ZONE — damage notification
// only, never touch or temperature. Merged under Flip's Dec 26, 2026
// merge word for this package ("merge it, wire it").
//
// HONEST DEFAULT — the same discipline as Power State (Off), Feed &
// Voice (No Feed), Registry (No entries), Stage Two (design_only):
// the physical skin is a later phase (fitted after he is standing), so
// the REAL zone board below is created once from
// createSkinIntegrityState() and NOTHING in this panel can change it —
// every zone reads NOT FITTED, there is no live sensor feed, and the
// panel says so plainly. The only controls live inside the labeled
// SIMULATION frame, they run on simulation state only, and the frame's
// end-state report proves the real board is unchanged after a run.

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 mt-5 first:mt-0">
      <span className="text-slate-400">{icon}</span>
      <h4 className="text-sm font-semibold text-slate-200">{children}</h4>
    </div>
  );
}

const ZONE_STATE_CHIP: Record<SkinZoneState, string> = {
  not_fitted:
    'text-slate-300 bg-slate-400/10 border-slate-400/30',
  intact:
    'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
  breached: 'text-red-300 bg-red-400/10 border-red-400/30',
};

function ZoneChip({ state }: { state: SkinZoneState }) {
  return (
    <span
      className={
        'text-[10px] font-semibold uppercase tracking-wide border rounded px-1.5 py-0.5 ' +
        ZONE_STATE_CHIP[state]
      }
    >
      {SKIN_ZONE_STATE_LABELS[state]}
    </span>
  );
}

export default function SkinIntegrityPanel() {
  // The real board: created once, never written by anything in this
  // panel. All zones NOT FITTED — the true state until the skin phase.
  const [realState] = useState(createSkinIntegrityState);
  const realCheck = selfCheckSkin(realState);

  // Simulation state — paper only, lives entirely inside the frame.
  const [sim, setSim] = useState(createSkinSimulation);
  const simCheck = simSelfCheck(sim);
  const endReport = simulationEndStateReport(sim);

  const now = () => new Date().toISOString();

  return (
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Shield className="w-5 h-5 text-slate-300" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            {SKIN_INTEGRITY_TITLE}
          </h3>
          <p className="text-xs text-slate-400">
            {SKIN_SYSTEM} — {SKIN_SYSTEM_POSITION} under the Color Code
            Conduct. A grid of light points in named zones under the
            outer skin; a break in a zone’s loop reports damage in that
            zone. Design direction, Dec 26, 2026.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
          {SKIN_LAYER_STATUS_LABEL}
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3">
        <p className="text-xs text-amber-200/90 leading-relaxed">
          <span className="font-semibold">
            Skin layer: {SKIN_LAYER_STATUS_LABEL}. Live sensor feed:{' '}
            {LIVE_SENSOR_FEED}.
          </span>{' '}
          {DESIGN_STAGE_DISCLAIMER}
        </p>
      </div>

      <SectionTitle icon={<Layers className="w-4 h-4" />}>
        Zone board — real state
      </SectionTitle>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
        {SKIN_ZONES.map((zone) => (
          <div
            key={zone.id}
            className="rounded-lg border border-slate-700/40 bg-slate-800/40 p-2.5"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-200">
                {zone.label}
              </span>
              <span className="ml-auto">
                <ZoneChip state={realState.zones[zone.id]} />
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mt-1">
              {zone.covers}
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed mt-1">
              {zone.gridNote}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-slate-700/40 bg-slate-800/40 p-3 flex gap-2">
        {realCheck.verdict === 'breached' ? (
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        )}
        <p className="text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold">Self-check:</span>{' '}
          {realCheck.summary}
        </p>
      </div>

      <SectionTitle icon={<Cable className="w-4 h-4" />}>
        How the sensing works — when it is fitted
      </SectionTitle>
      <div className="mt-2 space-y-2">
        <p className="text-xs text-slate-400 leading-relaxed">
          {GRID_READ_PATH}
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">
          {GRID_SOURCE_NOTE}
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">
          {SENSOR_PURPOSE_NOTE}
        </p>
      </div>

      <SectionTitle icon={<Wrench className="w-4 h-4" />}>
        Maintenance — the outer layer guards the inside
      </SectionTitle>
      <div className="mt-2 space-y-2">
        <p className="text-xs text-slate-400 leading-relaxed">
          {MAINTENANCE_PRINCIPLE}
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">
          {SKIN_MIXTURE_NOTE}
        </p>
        <p className="text-xs text-slate-500 leading-relaxed flex gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{COLOR_CODE_NOTE}</span>
        </p>
      </div>

      <div className="mt-6 rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-3 md:p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <FlaskConical className="w-4 h-4 text-cyan-300" />
          <h4 className="text-sm font-semibold text-cyan-100">
            Breach flow — paper run
          </h4>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300 bg-cyan-400/10 border border-cyan-400/30 rounded px-1.5 py-0.5">
            {SIMULATION_LABEL}
          </span>
          <button
            type="button"
            onClick={() => setSim(createSkinSimulation())}
            className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-200 bg-slate-800 border border-slate-600/60 rounded-lg px-2.5 py-1.5 hover:bg-slate-700/60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset simulation
          </button>
        </div>
        <p className="text-xs text-cyan-100/80 leading-relaxed mt-2">
          {SIMULATION_DISCLAIMER}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
          {SKIN_ZONES.map((zone) => {
            const state = sim.zones[zone.id];
            return (
              <div
                key={zone.id}
                className="rounded-lg border border-cyan-400/20 bg-slate-900/40 p-2.5"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-slate-200">
                    {zone.label}
                  </span>
                  <span className="ml-auto">
                    <ZoneChip state={state} />
                  </span>
                </div>
                <div className="mt-2">
                  {state === 'not_fitted' && (
                    <button
                      type="button"
                      onClick={() => setSim((s) => simFitZone(s, zone.id))}
                      className="text-[11px] font-medium text-cyan-100 bg-cyan-400/10 border border-cyan-400/30 rounded-lg px-2.5 py-1.5 hover:bg-cyan-400/20"
                    >
                      Fit zone (simulation)
                    </button>
                  )}
                  {state === 'intact' && (
                    <button
                      type="button"
                      onClick={() =>
                        setSim((s) => simBreachZone(s, zone.id, now()))
                      }
                      className="text-[11px] font-medium text-red-100 bg-red-400/10 border border-red-400/30 rounded-lg px-2.5 py-1.5 hover:bg-red-400/20"
                    >
                      Break the loop (simulation)
                    </button>
                  )}
                  {state === 'breached' && (
                    <button
                      type="button"
                      onClick={() =>
                        setSim((s) => simPatchZone(s, zone.id, now()))
                      }
                      className="text-[11px] font-medium text-emerald-100 bg-emerald-400/10 border border-emerald-400/30 rounded-lg px-2.5 py-1.5 hover:bg-emerald-400/20"
                    >
                      Patch with the mixture (simulation)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-slate-300 leading-relaxed mt-3">
          <span className="font-semibold">Simulation self-check:</span>{' '}
          {simCheck.summary}
        </p>
        {sim.log.length > 0 && (
          <ul className="mt-2 space-y-1">
            {sim.log.map((line, i) => (
              <li
                key={i}
                className="text-[11px] text-slate-400 leading-relaxed font-mono"
              >
                {line}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 rounded-lg border border-slate-600/50 bg-slate-900/60 p-2.5">
          <p className="text-xs text-slate-200 leading-relaxed">
            <span className="font-semibold">End-state report:</span>{' '}
            {endReport.line}
          </p>
        </div>
      </div>
    </div>
  );
}
