// ── Bridge documents — text files saved with their text (Dec 31, 2026) ──
//
// bridge_files used to hold only a file's name, description and a
// workspace_path pointing at a file outside Supabase, so Rex could see
// that a document existed but never read it. Text files added through
// the drop bar are now saved as bridge_files rows with their text in the
// new `content` column (migration 20261231150000_bridge_files_content).
// rex-gemini reads that column and puts the most relevant documents in
// front of Rex.
//
// Text-like files only: .txt, .md, .json, .csv. PDFs and other binary
// files are not read here.

export const BRIDGE_DOC_MAX_CHARS = 300_000;
export const BRIDGE_DOC_EXTENSIONS = ['txt', 'md', 'markdown', 'json', 'csv'];
export const BRIDGE_DOC_ACCEPT = '.txt,.md,.markdown,.json,.csv,text/plain,text/markdown,text/csv,application/json';

export interface BridgeDocRow {
  workspace_path: string;
  file_name: string;
  description: string;
  file_kind: 'document';
  source_chat: 'main';
  content: string;
}

export function docExtension(fileName: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec((fileName || '').trim());
  return m ? m[1].toLowerCase() : '';
}

export function isTextDocument(fileName: string): boolean {
  return BRIDGE_DOC_EXTENSIONS.includes(docExtension(fileName));
}

/**
 * Build the bridge_files row for one text file. Returns null when the
 * file is not a text document or holds no text. Text longer than
 * BRIDGE_DOC_MAX_CHARS is cut to that length and `trimmed` says so.
 */
export function buildBridgeDocRow(
  fileName: string,
  text: string,
  uuid: string,
): { row: BridgeDocRow; trimmed: boolean } | null {
  if (!isTextDocument(fileName)) return null;
  if (typeof text !== 'string' || text.trim().length === 0) return null;
  // Strip a UTF-8 byte-order mark if the file starts with one.
  const clean = text.replace(/^\uFEFF/, '');
  const trimmed = clean.length > BRIDGE_DOC_MAX_CHARS;
  const content = trimmed ? clean.slice(0, BRIDGE_DOC_MAX_CHARS) : clean;
  const safeName = fileName.trim().replace(/[\/]+/g, '_').slice(0, 200);
  return {
    row: {
      workspace_path: `bridge-docs/${uuid}/${safeName}`,
      file_name: safeName,
      description: `Text document added from the drop bar in the app (${content.length.toLocaleString('en-US')} characters${trimmed ? ', cut at the limit' : ''}).`,
      file_kind: 'document',
      source_chat: 'main',
      content,
    },
    trimmed,
  };
}
