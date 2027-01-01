import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  Fingerprint,
  Shield,
  Briefcase,
  ClipboardList,
  User,
  FileText,
  KeyRound,
  DoorOpen,
  Car,
  Clock3,
  Camera,
} from 'lucide-react';
import LearningLoopPanel from './LearningLoopPanel';
import SimulatedBadge from './SimulatedBadge';
import {
  REGISTRY_CLEARANCES,
  REGISTRY_CLEARANCE_ORDER,
  REGISTRY_FINGER_SPOTS,
  REGISTRY_EQUIPMENT_KINDS,
  REGISTRY_EQUIPMENT_CUSTODY,
  REGISTRY_EQUIPMENT_RECOVERY,
  REGISTRY_EQUIPMENT_ASSIGNMENTS,
  REGISTRY_OWNER_CARRY_SERIAL_LABEL,
  REGISTRY_ACCESS_STATES,
  REGISTRY_GROUPS,
  REGISTRY_GROUP_ORDER,
  REGISTRY_ID_ACTIVATION,
  REGISTRY_STATUSES,
  REGISTRY_STATUS_REASONS,
  REGISTRY_DEPARTMENTS,
  REGISTRY_VEHICLE_KINDS,
  REGISTRY_ACCESS_POINT_KINDS,
  REGISTRY_PHOTO_INTAKE_OUTCOMES,
  accessSummary,
  assignedEquipment,
  carriedEquipment,
  countFilledFingerSpots,
  countGroupEntries,
  entriesInGroup,
  entryClassifications,
  entryHrTimeEntries,
  entryVehicles,
  hasSignatureFingerprintPair,
  hrDailyRollup,
  isOwnerEntry,
  registryClassificationById,
  validateRegistryCollection,
  type RegistryEntry,
  type RegistryEquipmentRecoveryState,
  type RegistryFingerId,
  type RegistryGroupId,
} from '../lib/registry';

const RECOVERY_CHIP_STYLES: Record<RegistryEquipmentRecoveryState, string> = {
  active: '',
  deactivated: 'text-red-300 bg-red-400/10 border-red-400/30',
  assessment_pending: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
  okay_given: 'text-sky-300 bg-sky-400/10 border-sky-400/30',
  recovered: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
  outstanding: 'text-red-300 bg-red-400/10 border-red-400/30',
};

// Prototype One — Registry (Registry ID Pad, Rex app side).
// Brain-Start Integration Spec, Section D (Flip, Dec 23, 2026). Additive
// panel: it renders below the Feed & Voice panel in the Robotics section
// and changes nothing else on the dashboard.
//
// HONEST DEFAULT — the same discipline as the Power State (Off) and
// Feed & Voice (No Feed / Unverified) panels: no registry data source is
// connected to this app yet, so the registry shows NO ENTRIES. Nothing is
// seeded and nobody is invented. This run is simulation on Flip's profile
// until Rex is live; when Rex is up, the live feed goes straight to the
// app and real entries render here.
//
// LANE RULES shown on the panel because they are the design: records
// belong to the person in question, never the handler; the registry never
// signs anyone in, never touches security, and can never power or unlock
// Rex — owner activation stays the body's R307 fingerprint path.
//
// GROUP FILES + ACCESS TOGGLES (Flip, Dec 24, 2026): the panel separates
// entries into group files — All · Quarantined · Hired · Apprehended —
// with the owner's own entry apart at the top of All. Each face card
// shows the person's access state: issued equipment in hand or taken
// away, and named access points allowed or restricted, with a compact
// access summary. The toggles are set on the pad (the proving ground);
// this panel mirrors their state. They NEVER change an ID's activation
// state — a quarantined person's weapons can be taken away and their
// quarantine-room door restricted while their ID stays open and active.
//
// DEACTIVATION FLOW (Flip, Dec 24, 2026): each face card also shows the
// flow's state — recovery chips on issued pieces, the Rex assessment
// notice while a deactivation awaits Rex's seizure assessment, and the
// equipment log filed on the card (deactivation, assessment, the
// passkey-confirmed okay with who gave it and under what authority, and
// the recovery outcome). The okay is display here only: it records
// through the owner's fingerprint passkey in the Rex app, never through
// a plain click, and never through the signature pad.
//
// LEVEL FOUR EQUIPMENT EXCEPTION (Flip, Dec 24, 2026, ~12:23 AM ET):
// the owner's own card carries a second equipment section — what he is
// CARRYING. As founder and primary investigator he can pick up any
// taser, primary weapon, handcuffs, or radio registered to the private
// sector; nothing is permanently assigned to him, he types what is
// with him, and the serial step is skipped for him only, because he
// grabs whatever is free. Carried pieces render apart from assigned
// equipment as his standing EQUIPPED-WITH list — every add lands on
// the card and stays — under their own heading with a Carried chip;
// in the serial position they carry the standing line "All access
// allowed — no serial number needed" (REGISTRY_OWNER_CARRY_SERIAL_LABEL),
// so a missing serial on them is normal — never shown as a gap.
// Everyone else's card is unchanged: assigned equipment, serial
// required, serial shown.
export default function RegistryPanel({
  entries,
}: {
  entries?: readonly RegistryEntry[] | null;
}) {
  const [savedEntries, setSavedEntries] = useState<RegistryEntry[]>([]);
  const [regLoading, setRegLoading] = useState(true);
  const [regError, setRegError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<RegistryGroupId>('hired');
  const [newBadge, setNewBadge] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newHrNote, setNewHrNote] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const loadSavedEntries = useCallback(async () => {
    setRegLoading(true);
    setRegError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('rex_registry_entries')
        .select('id, full_name, badge_number, group_id, status, payload, created_at')
        .order('created_at', { ascending: false });
      if (error) {
        setRegError(error.message);
      } else if (Array.isArray(data)) {
        const mapped = data.map((row: { id: string; full_name: string; badge_number: string | null; group_id: string; status: string; payload: Record<string, unknown> }) => ({
          ...(row.payload ?? {}),
          id: row.id,
          fullName: row.full_name,
          badgeNumber: row.badge_number ?? undefined,
          group: row.group_id,
          status: row.status,
        })) as RegistryEntry[];
        setSavedEntries(mapped);
      }
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Failed to load registry');
    } finally {
      setRegLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSavedEntries();
  }, [loadSavedEntries]);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = newName.trim();
    if (!fullName) return;
    setSavingEntry(true);
    setRegError(null);
    try {
      const id = `reg-${Date.now()}`;
      const payload = {
        id,
        fullName,
        badgeNumber: newBadge.trim() || undefined,
        group: newGroup === 'all' ? 'hired' : newGroup,
        status: 'active',
        vehicles: newVehicle.trim()
          ? [{ id: `veh-${Date.now()}`, kind: 'car', description: newVehicle.trim() }]
          : [],
        hrNote: newHrNote.trim() || undefined,
        changeLog: [{ at: new Date().toISOString(), summary: newHrNote.trim() || 'Entry saved to Supabase' }],
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any).from('rex_registry_entries').upsert({
        id,
        full_name: fullName,
        badge_number: newBadge.trim() || null,
        group_id: newGroup === 'all' ? 'hired' : newGroup,
        status: 'active',
        payload,
      });
      if (error) {
        setRegError(error.message);
      } else {
        setNewName('');
        setNewBadge('');
        setNewVehicle('');
        setNewHrNote('');
        await loadSavedEntries();
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const list: readonly RegistryEntry[] = [...(entries ?? []), ...savedEntries];
  const issues = validateRegistryCollection(list);
  const [group, setGroup] = useState<RegistryGroupId>('all');
  const visibleEntries = entriesInGroup(list, group);
  const ownerEntries =
    group === 'all' ? visibleEntries.filter(isOwnerEntry) : [];
  const restEntries =
    group === 'all'
      ? visibleEntries.filter((entry) => !isOwnerEntry(entry))
      : visibleEntries;
  const changeDates = list
    .flatMap((entry) => (entry.changeLog ?? []).map((c) => c.at.slice(0, 10)))
    .sort();
  const rollupDate =
    changeDates.length > 0 ? changeDates[changeDates.length - 1] : null;
  const rollup = rollupDate ? hrDailyRollup(list, rollupDate) : [];

  return (
    <>
    <SimulatedBadge className="mb-3" needs="Registry & HR records now persist in Supabase (owner-only table rex_registry_entries) and survive refresh. Physical fingerprint chip read/write still awaits R307 reader hardware." />
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Fingerprint className="w-[18px] h-[18px] text-sky-300" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white leading-tight">
            Prototype One — Registry
          </p>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
            The Registry ID Pad record, in the app: one face card per person
            in question — photo, signature, and fingerprints together.
          </p>
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold border rounded-full px-2.5 py-1 text-slate-300 bg-slate-400/10 border-slate-400/30">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          {list.length === 0
            ? 'No entries'
            : `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`}
        </span>
      </div>

      {/* Step 17: Persistent Registry / HR Entry Form */}
      <form onSubmit={handleSaveEntry} className="mt-3 rounded-lg bg-slate-900/60 border border-slate-800 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Full name *"
          required
          className="rounded-md bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <select
          value={newGroup}
          onChange={(e) => setNewGroup(e.target.value as RegistryGroupId)}
          className="rounded-md bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
        >
          <option value="hired">Hired</option>
          <option value="quarantined">Quarantined</option>
          <option value="apprehended">Apprehended</option>
        </select>
        <input
          value={newBadge}
          onChange={(e) => setNewBadge(e.target.value)}
          placeholder="Badge / ID # (optional)"
          className="rounded-md bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <input
          value={newVehicle}
          onChange={(e) => setNewVehicle(e.target.value)}
          placeholder="Vehicle / HR note (optional)"
          className="rounded-md bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={savingEntry || !newName.trim()}
          className="rounded-md bg-sky-600/80 border border-sky-500/40 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-600 disabled:opacity-40"
        >
          {savingEntry ? 'Saving…' : 'Save entry'}
        </button>
      </form>
      {regError && <p className="text-[11px] text-amber-300 mt-1.5">Registry sync note: {regError}</p>}
      {regLoading && <p className="text-[10px] text-slate-500 mt-1">Loading saved registry entries…</p>}

      <p className="text-[10px] text-slate-600 mt-3">
        Persisted in Supabase (rex_registry_entries, owner-only RLS). Records
        belong to the person in question, never the handler. This lane never
        signs anyone in and can never power or unlock Rex; activation stays
        the owner&rsquo;s fingerprint on the body. ID activation is modeled
        here only — the physical chip read/write awaits reader hardware.
        Group files separate the registry — Quarantined, Hired,
        Apprehended — with the owner&rsquo;s own entry apart at the top of
        All. Access toggles (equipment in hand or taken away; doors and
        areas allowed or restricted) never change an ID&rsquo;s activation
        state. When equipment is deactivated it files onto the card as an
        event and flags Rex for assessment; recovery proceeds only on a
        passkey-confirmed okay, and the outcome — recovered or
        outstanding — is logged on the card.
      </p>

      <div className="mt-3">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider">
          Departments — the ten departments classifications sit in
        </p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {REGISTRY_DEPARTMENTS.map((dept) => (
            <span
              key={dept.id}
              className="text-[10px] font-semibold border rounded-full px-2.5 py-1 text-slate-400 bg-slate-400/5 border-slate-700/40"
            >
              {dept.label}
            </span>
          ))}
        </div>
        <p className="text-[10px] text-slate-600 mt-2">
          Classifications are multiple and tap-to-select — all of them
          show on the face card, and a position can carry a hire-open
          marker. Principal Investigator goes on Flip&rsquo;s entry
          automatically; his is the only entry with that option. Registry
          photos follow the live-picture rule: a real live picture, eyes
          open — a check that passes means no bad signs were detected,
          never certainty. HR time and payroll live on the face card as
          record-keeping only — nothing here files taxes or withholds
          anything.
        </p>
      </div>

      {issues.length > 0 && (
        <div className="mt-3 bg-red-900/20 border border-red-700/40 rounded-lg px-3 py-2">
          {issues.map((issue) => (
            <p key={issue} className="text-[11px] text-red-300 leading-snug">
              {issue}
            </p>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <p className="text-[11px] text-slate-500 mt-4">
          No registry entries yet. Entries land here when the Registry ID
          Pad feed is connected — the pad itself is the proving ground, and
          its records stay the source until then.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-1.5 flex-wrap mt-4">
            {REGISTRY_GROUP_ORDER.map((groupId) => {
              const info = REGISTRY_GROUPS[groupId];
              const count = countGroupEntries(list, groupId);
              const selected = group === groupId;
              return (
                <button
                  key={groupId}
                  type="button"
                  onClick={() => setGroup(groupId)}
                  className={`text-[10px] font-semibold border rounded-full px-2.5 py-1 ${
                    selected
                      ? 'text-sky-300 bg-sky-400/10 border-sky-400/30'
                      : 'text-slate-400 bg-slate-400/5 border-slate-700/40 hover:text-slate-200'
                  }`}
                >
                  {info.label} · {count}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-600 mt-2">
            {REGISTRY_GROUPS[group].description}
          </p>
          {visibleEntries.length === 0 ? (
            <p className="text-[11px] text-slate-500 mt-4">
              No entries in the {REGISTRY_GROUPS[group].label} file.
            </p>
          ) : group === 'all' ? (
            <>
              {ownerEntries.length > 0 && (
                <div className="mt-4">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider">
                    Owner&rsquo;s own entry — apart
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                    {ownerEntries.map((entry) => (
                      <RegistryFaceCard key={entry.id} entry={entry} />
                    ))}
                  </div>
                </div>
              )}
              {restEntries.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  {restEntries.map((entry) => (
                    <RegistryFaceCard key={entry.id} entry={entry} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              {visibleEntries.map((entry) => (
                <RegistryFaceCard key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </>
      )}

      {rollupDate && (
        <div className="mt-4">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <Clock3 className="w-3 h-3" /> End-of-day HR rollup — {rollupDate}
          </p>
          <p className="text-[10px] text-slate-600 mt-1">
            Only that day&rsquo;s changes, in order. HR records are a
            separate lane from DOE records.
          </p>
          {rollup.length === 0 ? (
            <p className="text-[11px] text-slate-500 mt-2">
              No changes recorded that day.
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {rollup.map((item, idx) => (
                <li
                  key={`${item.entryId}-${item.at}-${idx}`}
                  className="text-[11px] text-slate-400 leading-snug"
                >
                  <span className="text-slate-300">{item.entryName}</span>
                  {' — '}
                  {item.summary}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
    <LearningLoopPanel />
    </>
  );
}

function RegistryFaceCard({ entry }: { entry: RegistryEntry }) {
  const status = REGISTRY_STATUSES[entry.status];
  const clearance = REGISTRY_CLEARANCES[entry.clearance];
  const idActivation = REGISTRY_ID_ACTIVATION[entry.idActivation];
  const idChipStyles = {
    active:
      'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
    inactive: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
    not_issued: 'text-slate-300 bg-slate-400/10 border-slate-400/30',
  }[entry.idActivation];
  const filled = countFilledFingerSpots(entry);
  const paired = hasSignatureFingerprintPair(entry);
  const summary = accessSummary(entry);
  const assignedPieces = assignedEquipment(entry);
  const carriedPieces = carriedEquipment(entry);
  const classifications = entryClassifications(entry);
  const vehicles = entryVehicles(entry);
  const hrTime = entryHrTimeEntries(entry);
  const hrPayroll = entry.hrPayroll;
  const spotById = new Map<RegistryFingerId, string | null>(
    entry.fingerprints.map((spot) => [spot.finger, spot.padCropImageRef]),
  );

  return (
    <div className="bg-slate-900/40 border border-slate-800/60 rounded-lg p-3.5">
      <div className="flex gap-3">
        <div className="w-20 shrink-0">
          {entry.photoImageRef ? (
            <img
              src={entry.photoImageRef}
              alt={entry.name}
              className="w-20 h-24 object-cover rounded-md border border-slate-700/50"
            />
          ) : (
            <div className="w-20 h-24 rounded-md border border-slate-800 bg-slate-900/60 flex flex-col items-center justify-center gap-1">
              <User className="w-5 h-5 text-slate-600" />
              <span className="text-[9px] text-slate-600">No photo</span>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white leading-tight truncate">
            {entry.name}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
            <span className="text-[10px] font-semibold border rounded-full px-2 py-0.5 text-sky-300 bg-sky-400/10 border-sky-400/30">
              {status.label}
              {entry.statusReason
                ? ` — ${REGISTRY_STATUS_REASONS[entry.statusReason].label}`
                : ''}
            </span>
            {entry.filed && (
              <span className="text-[10px] font-semibold border rounded-full px-2 py-0.5 text-emerald-300 bg-emerald-400/10 border-emerald-400/30">
                Filed{entry.filedAt ? ` ${new Date(entry.filedAt).toLocaleDateString()}` : ''}
              </span>
            )}
            <span
              className={`text-[10px] font-semibold border rounded-full px-2 py-0.5 ${idChipStyles}`}
            >
              {idActivation.label}
            </span>
          </div>
          {entry.idActivation !== 'active' && (
            <p className="text-[10px] text-slate-500 leading-snug mt-1">
              {idActivation.description}
            </p>
          )}
          {entry.classification && (
            <p className="text-[11px] text-slate-300 mt-1.5">
              Classification: {entry.classification}
            </p>
          )}
          {classifications.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {classifications.map((sel) => {
                const info = registryClassificationById(sel.classificationId);
                return (
                  <span
                    key={sel.classificationId}
                    className="text-[9px] font-semibold border rounded-full px-1.5 py-px text-violet-300 bg-violet-400/10 border-violet-400/30"
                  >
                    {info?.label ?? sel.classificationId}
                    {sel.hireOpen ? ' · hire open' : ''}
                  </span>
                );
              })}
            </div>
          )}
          {entry.photoIntake && (
            <p className="text-[10px] text-slate-500 mt-1.5 flex items-center gap-1">
              <Camera className="w-3 h-3 shrink-0" />
              Live-picture check:{' '}
              {REGISTRY_PHOTO_INTAKE_OUTCOMES[entry.photoIntake.outcome].label}
              {entry.photoIntake.outcome === 'rejected' &&
              entry.photoIntake.reason
                ? ` — ${entry.photoIntake.reason}`
                : ''}
            </p>
          )}
          {entry.status === 'hired' && entry.jobTitle && (
            <p className="text-[11px] text-slate-300 mt-1.5 flex items-center gap-1">
              <Briefcase className="w-3 h-3 text-slate-500 shrink-0" />
              Hired — {entry.jobTitle}
            </p>
          )}
          {entry.status === 'hired' && entry.dutyDescription && (
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
              Duty: {entry.dutyDescription}
            </p>
          )}
          <div className="mt-2">
            <div className="flex items-center gap-1">
              {REGISTRY_CLEARANCE_ORDER.map((level) => (
                <span
                  key={level}
                  className={`h-1.5 flex-1 rounded-full ${
                    REGISTRY_CLEARANCES[level].level <= clearance.level
                      ? 'bg-sky-400'
                      : 'bg-slate-700/60'
                  }`}
                />
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
              <Shield className="w-3 h-3 shrink-0" />
              Clearance: {clearance.label} ({clearance.level}/4)
              {entry.clearance === 'overall' ? ' — owner’s own entry' : ''}
            </p>
          </div>
        </div>
      </div>

      {entry.equipmentAssessmentNeeded && (
        <div className="mt-3 bg-amber-900/20 border border-amber-700/40 rounded-lg px-3 py-2">
          <p className="text-[11px] text-amber-300 leading-snug">
            Rex notified — equipment assessment pending. Rex assesses
            whether the deactivated equipment needs to be seized and asks
            for the okay. The okay records only through a fingerprint
            passkey in the Rex app — no fingerprint, no okay, and nothing
            is seized or recovered without it.
          </p>
        </div>
      )}

      <div className="mt-3 bg-white rounded-md border border-slate-700/40 px-2 py-1.5 flex items-center justify-center min-h-10">
        {entry.signatureImageRef ? (
          <img
            src={entry.signatureImageRef}
            alt={`${entry.name} signature`}
            className="max-h-10 object-contain"
          />
        ) : (
          <span className="text-[10px] text-slate-500">No signature yet</span>
        )}
      </div>
      <p className="text-[10px] text-slate-500 mt-1.5">
        {paired
          ? 'Signature + fingerprint — paired'
          : 'Signature + fingerprint — not paired yet'}
        {' · '}
        Fingers: {filled} of 10 spots filled
      </p>
      <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
        <KeyRound className="w-3 h-3 shrink-0" />
        Access: {summary.equipmentInHand} of {summary.equipmentTotal}{' '}
        equipment in hand · {summary.accessPointsAllowed} of{' '}
        {summary.accessPointsTotal} access points allowed
      </p>

      <div className="grid grid-cols-5 gap-1.5 mt-2">
        {REGISTRY_FINGER_SPOTS.map((spot) => {
          const ref = spotById.get(spot.id);
          return (
            <div key={spot.id} className="min-w-0">
              <div className="aspect-square rounded border border-slate-800 bg-slate-900/60 overflow-hidden flex items-center justify-center">
                {ref ? (
                  <img
                    src={ref}
                    alt={spot.label}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Fingerprint className="w-3.5 h-3.5 text-slate-700" />
                )}
              </div>
              <p className="text-[8px] text-slate-600 text-center mt-0.5 leading-tight">
                {spot.shortLabel}
              </p>
            </div>
          );
        })}
      </div>

      {entry.orders && (
        <p className="text-[11px] text-slate-400 leading-snug mt-3 flex gap-1">
          <ClipboardList className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />
          <span>
            <span className="text-slate-500">Orders / instructions: </span>
            {entry.orders}
          </span>
        </p>
      )}
      {assignedPieces.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">
            Issued equipment — corporation property
          </p>
          <ul className="mt-1 space-y-1">
            {assignedPieces.map((piece) => (
              <li
                key={piece.id}
                className="text-[11px] text-slate-300 leading-snug flex items-baseline justify-between gap-2"
              >
                <span>
                  {REGISTRY_EQUIPMENT_KINDS[piece.kind].label}
                  {piece.name &&
                  piece.name !== REGISTRY_EQUIPMENT_KINDS[piece.kind].label
                    ? ` — ${piece.name}`
                    : ''}
                </span>
                <span className="flex items-baseline gap-1.5 shrink-0">
                  <span className="font-mono text-[10px] text-slate-400">
                    {piece.serialNumber || 'no number recorded'}
                  </span>
                  <span
                    className={`text-[9px] font-semibold border rounded-full px-1.5 py-px ${
                      piece.custody === 'taken_away'
                        ? 'text-amber-300 bg-amber-400/10 border-amber-400/30'
                        : 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30'
                    }`}
                  >
                    {REGISTRY_EQUIPMENT_CUSTODY[piece.custody].label}
                  </span>
                  {piece.recoveryState !== 'active' && (
                    <span
                      className={`text-[9px] font-semibold border rounded-full px-1.5 py-px ${RECOVERY_CHIP_STYLES[piece.recoveryState]}`}
                    >
                      {REGISTRY_EQUIPMENT_RECOVERY[piece.recoveryState].label}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {carriedPieces.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">
            Equipped with — the owner’s carry list
          </p>
          <p className="text-[10px] text-slate-500 leading-snug mt-0.5">
            His standing list, saved on the card: every piece he adds
            lands here and stays — what he is equipped with. Level Four:
            he picks up whatever is free, nothing permanently assigned.
          </p>
          <ul className="mt-1 space-y-1">
            {carriedPieces.map((piece) => (
              <li
                key={piece.id}
                className="text-[11px] text-slate-300 leading-snug flex items-baseline justify-between gap-2"
              >
                <span>
                  {REGISTRY_EQUIPMENT_KINDS[piece.kind].label}
                  {piece.name &&
                  piece.name !== REGISTRY_EQUIPMENT_KINDS[piece.kind].label
                    ? ` — ${piece.name}`
                    : ''}
                </span>
                <span className="flex items-baseline gap-1.5 shrink-0">
                  <span className="text-[10px] text-slate-400">
                    {REGISTRY_OWNER_CARRY_SERIAL_LABEL}
                    {piece.serialNumber ? (
                      <span className="font-mono">
                        {' '}
                        · {piece.serialNumber}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[9px] font-semibold border rounded-full px-1.5 py-px text-sky-300 bg-sky-400/10 border-sky-400/30">
                    {REGISTRY_EQUIPMENT_ASSIGNMENTS.carried.label}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {entry.equipmentEvents.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">
            Equipment log — filed on the card
          </p>
          <ul className="mt-1 space-y-1">
            {entry.equipmentEvents.map((event) => {
              const piece = entry.issuedEquipment.find(
                (p) => p.id === event.equipmentId,
              );
              const pieceLabel = piece
                ? piece.name ||
                  REGISTRY_EQUIPMENT_KINDS[piece.kind].label
                : 'Equipment';
              return (
                <li
                  key={event.id}
                  className="text-[11px] text-slate-400 leading-snug"
                >
                  <span className="text-slate-300">
                    {REGISTRY_EQUIPMENT_RECOVERY[event.kind].label}
                  </span>
                  {' — '}
                  {pieceLabel}
                  {event.at ? (
                    <span className="text-slate-500">
                      {' '}
                      · {new Date(event.at).toLocaleDateString()}
                    </span>
                  ) : null}
                  {event.kind === 'okay_given' && (
                    <span className="text-slate-500">
                      {' '}
                      · by {event.givenBy || '—'}
                      {event.authority
                        ? ` (${event.authority === 'owner' ? 'owner' : 'assigned agent'})`
                        : ''}
                      {event.passkeyConfirmed
                        ? ' · passkey confirmed'
                        : ' · NOT passkey confirmed'}
                    </span>
                  )}
                  {event.note ? (
                    <span className="text-slate-500"> · {event.note}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {entry.accessPoints.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <DoorOpen className="w-3 h-3" /> Access points
          </p>
          <ul className="mt-1 space-y-1">
            {entry.accessPoints.map((point) => (
              <li
                key={point.id}
                className="text-[11px] text-slate-300 leading-snug flex items-baseline justify-between gap-2"
              >
                <span>
                  {point.name}
                  {(point.kind || point.securityLevel) && (
                    <span className="text-slate-500">
                      {' '}
                      ·{' '}
                      {point.kind
                        ? point.kind === 'vehicle' && point.vehicleKind
                          ? REGISTRY_VEHICLE_KINDS[point.vehicleKind].label
                          : REGISTRY_ACCESS_POINT_KINDS[point.kind].label
                        : ''}
                      {point.securityLevel
                        ? `${point.kind ? ' · ' : ''}Level ${point.securityLevel}`
                        : ''}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[9px] font-semibold border rounded-full px-1.5 py-px shrink-0 ${
                    point.access === 'restricted'
                      ? 'text-red-300 bg-red-400/10 border-red-400/30'
                      : 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30'
                  }`}
                >
                  {REGISTRY_ACCESS_STATES[point.access].label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {vehicles.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <Car className="w-3 h-3" /> Vehicle Registry — matched to this card
          </p>
          <ul className="mt-1 space-y-1">
            {vehicles.map((vehicle) => (
              <li
                key={vehicle.id}
                className="text-[11px] text-slate-300 leading-snug flex items-baseline justify-between gap-2"
              >
                <span>
                  {vehicle.name}
                  <span className="text-slate-500">
                    {' '}
                    · {REGISTRY_VEHICLE_KINDS[vehicle.kind].label}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                  {vehicle.serialNumber ||
                    'All access allowed — no serial number needed'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(hrTime.length > 0 || hrPayroll) && (
        <div className="mt-3">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <Clock3 className="w-3 h-3" /> HR — time &amp; payroll (record only)
          </p>
          {hrTime.length > 0 && (
            <ul className="mt-1 space-y-1">
              {hrTime.map((t) => (
                <li
                  key={t.id}
                  className="text-[11px] text-slate-400 leading-snug"
                >
                  In {new Date(t.clockInAt).toLocaleString()} ·{' '}
                  {t.clockOutAt
                    ? `Out ${new Date(t.clockOutAt).toLocaleString()}`
                    : 'still clocked in'}
                  {t.note ? <span className="text-slate-500"> · {t.note}</span> : null}
                </li>
              ))}
            </ul>
          )}
          {hrPayroll &&
            (hrPayroll.payrollId ||
              hrPayroll.position ||
              hrPayroll.taxFigures.socialSecurity ||
              hrPayroll.taxFigures.medicare ||
              hrPayroll.taxFigures.federalWithholding ||
              hrPayroll.taxFigures.stateWithholding) && (
              <p className="text-[11px] text-slate-400 leading-snug mt-1">
                {hrPayroll.position ? `${hrPayroll.position} · ` : ''}
                {hrPayroll.payrollId ? `Payroll ${hrPayroll.payrollId} · ` : ''}
                Figures as recorded — SS {hrPayroll.taxFigures.socialSecurity || '—'} ·
                Medicare {hrPayroll.taxFigures.medicare || '—'} · Federal{' '}
                {hrPayroll.taxFigures.federalWithholding || '—'} · State{' '}
                {hrPayroll.taxFigures.stateWithholding || '—'}
              </p>
            )}
        </div>
      )}

      {entry.scans.length > 0 && (
        <div className="mt-2">
          {entry.scans.map((scan) => (
            <p
              key={scan.id}
              className="text-[11px] text-slate-400 leading-snug flex gap-1"
            >
              <FileText className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />
              <span>
                {scan.itemLabel}
                {scan.claimLabel ? (
                  <span className="text-slate-500">
                    {' '}
                    — claimed: {scan.claimLabel}
                  </span>
                ) : null}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
