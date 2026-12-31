import { BookOpen, GraduationCap } from 'lucide-react';
import { resolveCrewResourceDisplay } from '../lib/crewResources';
import SimulatedBadge from './SimulatedBadge';
import {
  LEARN_PROMPT,
  type LearnRequest,
  type RexSkill,
} from '../lib/learningLoop';

// Prototype One — Rex's learning loop + skills file (Rex app side).
// Brain-Start Integration Spec, Section C + Section D tail (Flip,
// Dec 23–24, 2026). Additive panel: it renders inside the Human
// Resource Department tab below the Registry panel and changes nothing
// else.
//
// THE LOOP, as Flip designed it: Rex searches his AI engines — his
// coworkers, the crew lanes below — and answers with attribution
// (whose intake said what, then his own summary). If he doesn't know,
// Flip can ask "Would you like to learn?" and Rex gets Flip's okay
// first: nothing is learned without it, and the okay is a
// passkey-confirmed approval in the model — no plain click, no fake
// fingerprint prompt here.
//
// HONEST DEFAULT — the same discipline as every panel in this wiring:
// no learned skill and no learn request is connected to the app yet,
// so the skills file shows EMPTY. It starts empty and grows only
// through approved learn events. Crew lanes show Unverified until a
// Hub test report names them — the lanes exist; none is "live in Rex"
// until the Hub proof gate passes on Flip's phone.
export default function LearningLoopPanel({
  skills,
  requests,
}: {
  skills?: readonly RexSkill[] | null;
  requests?: readonly LearnRequest[] | null;
}) {
  const skillList: readonly RexSkill[] = skills ?? [];
  const requestList: readonly LearnRequest[] = requests ?? [];
  const lanes = resolveCrewResourceDisplay(null);

  return (
    <>
    <SimulatedBadge className="mt-4" needs="The learning loop lives in memory only: nothing is saved, and Rex does not read it when he answers. Real learning needs a saved skills file that Rex's reply engine loads." />
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5 mt-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <GraduationCap className="w-[18px] h-[18px] text-sky-300" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white leading-tight">
            Rex&rsquo;s Learning Loop — Skills File
          </p>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
            Rex searches his coworkers, answers with attribution, and
            learns only on Flip&rsquo;s okay.
          </p>
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold border rounded-full px-2.5 py-1 text-slate-300 bg-slate-400/10 border-slate-400/30">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          {skillList.length === 0
            ? 'No learned skills yet'
            : `${skillList.length} ${skillList.length === 1 ? 'skill' : 'skills'}`}
        </span>
      </div>

      <p className="text-[10px] text-slate-600 mt-3">
        Simulation — no learning data connected to the app yet. Before
        Rex asks or answers, he consults everyone on the board — the crew
        lanes below — plus his own capability, and cross-references; then
        he speaks with attribution: whose intake said what, then his own
        summary as his own. If he still doesn&rsquo;t know, the question
        is &ldquo;{LEARN_PROMPT}&rdquo; — and nothing is learned without
        Flip&rsquo;s okay, given through his fingerprint passkey in this
        app. On the okay, the crew builds Rex a curriculum and the skill
        lands in this file, so he doesn&rsquo;t forget it.
      </p>

      <div className="mt-4">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          <BookOpen className="w-3 h-3" /> The board Rex consults
        </p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {lanes.map((lane) => (
            <span
              key={lane.id}
              className="text-[10px] font-semibold border rounded-full px-2.5 py-1 text-slate-400 bg-slate-400/5 border-slate-700/40"
              title={lane.channel}
            >
              {lane.attributionName} · {lane.status === 'verified' ? 'Verified' : 'Unverified'}
            </span>
          ))}
        </div>
      </div>

      {requestList.length > 0 && (
        <div className="mt-4">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">
            Learn requests
          </p>
          <div className="mt-2 space-y-2">
            {requestList.map((request) => (
              <div
                key={request.id}
                className="border border-slate-700/40 rounded-lg px-3 py-2"
              >
                <p className="text-[11px] text-slate-200 leading-snug">
                  {request.question}
                </p>
                <p className="text-[10px] text-slate-500 leading-snug mt-0.5">
                  {request.topic} ·{' '}
                  {request.state === 'awaiting_okay'
                    ? `Awaiting Flip’s okay — “${LEARN_PROMPT}”`
                    : request.state === 'learned'
                      ? 'Learned — okay on record'
                      : request.state === 'declined'
                        ? 'Declined — nothing learned'
                        : 'Asked'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider">
          Skills file
        </p>
        {skillList.length === 0 ? (
          <p className="text-[11px] text-slate-500 mt-2">
            No learned skills yet. The file starts empty and grows only
            through approved learn events — a skill is here only because
            Flip said yes.
          </p>
        ) : (
          <div className="mt-2 space-y-2">
            {skillList.map((skill) => (
              <div
                key={skill.id}
                className="border border-slate-700/40 rounded-lg px-3 py-2"
              >
                <p className="text-[11px] text-slate-200 leading-snug">
                  {skill.name}
                </p>
                <p className="text-[10px] text-slate-500 leading-snug mt-0.5">
                  Learned {skill.learnedAt} · curriculum from{' '}
                  {skill.curriculumSources.join(', ') || 'the crew board'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
