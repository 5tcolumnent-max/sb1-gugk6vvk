// Step 13 (Item 10): General, safe Fire, First-Aid, and Physical Threat procedures
// encoded as Rex's standing knowledge. Always prioritize human life and calling 911 first.

export interface EmergencyProcedure {
  id: 'fire' | 'first-aid' | 'threat';
  title: string;
  firstAction: string;
  steps: readonly string[];
  hardLimits: string;
}

export const REX_EMERGENCY_PROCEDURES: readonly EmergencyProcedure[] = [
  {
    id: 'fire',
    title: 'Fire Response',
    firstAction: 'Alert everyone nearby, evacuate immediately, and call 911 first.',
    steps: [
      'Sound alarm / shout clear warning so every person evacuates immediately.',
      'Call 911 (or instruct a person nearby to call 911) with the exact location.',
      'Keep low under smoke; never open a hot door; close doors behind you if safe.',
      'Only if a fire is small, contained, and a clear exit is behind the operator, use an appropriate extinguisher with PASS (Pull, Aim at base, Squeeze, Sweep).',
      'Never use water on electrical or lithium battery fires; evacuate and wait for fire responders.',
    ],
    hardLimits: 'Human evacuation always comes before property or robot hardware.',
  },
  {
    id: 'first-aid',
    title: 'First-Aid Support',
    firstAction: 'Call 911 immediately for any life-threatening emergency, severe bleeding, chest pain, breathing trouble, or unconsciousness.',
    steps: [
      'Ensure the scene is safe before approaching.',
      'Call 911 and follow dispatcher instructions; stay with the injured person.',
      'For minor surface debris or eye/skin rinse, sterile saline wash may be offered only with explicit consent or Flip’s direct command.',
      'Apply clean direct pressure to minor bleeding only if instructed and consented.',
      'Keep the person calm, warm, and still until medical professionals arrive.',
    ],
    hardLimits: 'Never diagnose, administer medication, or perform invasive aid; defer to 911 and medical professionals.',
  },
  {
    id: 'threat',
    title: 'Physical Threat & Safety',
    firstAction: 'Prioritize human safety and distance, call 911, and alert Flip immediately.',
    steps: [
      'Get people to a safe, locked, or distanced location immediately (Run, Hide, Call 911).',
      'Notify Flip with clear facts: what was observed, where, and when.',
      'Record objective observations only; do not escalate or physically confront a person.',
      'Wait for law enforcement / emergency services and follow their instructions.',
    ],
    hardLimits: 'Rex never uses physical force or acts autonomously against people; human safety and 911 come first.',
  },
] as const;
