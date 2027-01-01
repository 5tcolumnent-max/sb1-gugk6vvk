// Prototype One — Grounded Expense Ledger & Parts Census (Step 10 / Item 21).
// ONLY figures explicitly recorded in Flip's inventory & buy-list files are listed.
// No prices are invented or estimated beyond the source notes.

export interface ExpenseEntry {
  id: string;
  date: string;
  vendor: string;
  description: string;
  amountUsd: number;
  status: 'recorded' | 'declined_excluded';
  source: string;
}

export const REX_EXPENSE_LEDGER: readonly ExpenseEntry[] = [
  {
    id: 'dec19-baseline',
    date: '2026-12-19',
    vendor: 'Initial build ledger (multiple)',
    description: 'Baseline Prototype One hardware & bench items logged in Dec 19 ledger',
    amountUsd: 274.19,
    status: 'recorded',
    source: 'Luna master record (Dec 19 ledger)',
  },
  {
    id: 'dec31-temu',
    date: '2026-12-31',
    vendor: 'Temu',
    description: 'Servos, bench electronics, mounts, wiring & hardware order',
    amountUsd: 211.05,
    status: 'recorded',
    source: 'prototype-one-inventory.md',
  },
  {
    id: 'dec31-openelab',
    date: '2026-12-31',
    vendor: 'OpenELAB',
    description: '4× Hiwonder high-torque / bus servos',
    amountUsd: 89.96,
    status: 'recorded',
    source: 'prototype-one-inventory.md',
  },
  {
    id: 'dec31-walmart',
    date: '2026-12-31',
    vendor: 'Walmart',
    description: 'Suspension springs',
    amountUsd: 17.96,
    status: 'recorded',
    source: 'prototype-one-inventory.md',
  },
  {
    id: 'dec31-amazon-declined',
    date: '2026-12-31',
    vendor: 'Amazon (Excluded)',
    description: 'Payment declined — excluded per Flip’s Dec 31 rule to avoid Amazon and source from other stores',
    amountUsd: 98.93,
    status: 'declined_excluded',
    source: 'prototype-one-inventory.md',
  },
] as const;

export const REX_REMAINING_BUY_ESTIMATE = {
  lowUsd: 1263,
  highUsd: 1293,
  note: 'From Dec 31 evening buy list (before custom brackets and larger cooling fans; Pi 5 8GB Desktop Kit & 48V SKERI pack currently on hold).',
  source: 'prototype-one-buy-list-2026-12-31-evening.md',
} as const;

export interface PartsCountRow {
  category: string;
  count: string;
  notes: string;
}

export const REX_PARTS_CENSUS: readonly PartsCountRow[] = [
  { category: '100 kg load servos', count: '5', notes: 'Hip pitch ×2, knees ×2, spine pitch' },
  { category: '45 kg servos', count: '2', notes: 'Ankle pitch ×2' },
  { category: '35 kg servos', count: '9', notes: 'Shoulders, elbows, hip roll/yaw' },
  { category: '25 kg servos', count: '6', notes: 'Wrists, head' },
  { category: 'Micro servos', count: '16', notes: 'Fingers, face, mouth (38 powered joints total)' },
  { category: 'Vision & bench MCUs', count: '3 boards', notes: '2× ESP32-S3 CAM (OV2640) + 1× ESP32-WROOM-32D bench node' },
  { category: 'Onboard brain (planned)', count: '1 kit', notes: 'Raspberry Pi 5 8GB Desktop Kit + 5V 5A UBEC (on hold)' },
  { category: 'Power packs', count: '48V + 2S bench', notes: '48V SKERI body pack (planned) + 7.4V 2S LiPo bench/station packs' },
] as const;

export function recordedSpendTotal(): number {
  return REX_EXPENSE_LEDGER
    .filter((e) => e.status === 'recorded')
    .reduce((sum, e) => sum + e.amountUsd, 0);
}
