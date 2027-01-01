import { useState, useRef, useEffect } from 'react';
import { showMicNotice } from '../lib/micNotice';
import { requestRexMicrophonePermission } from '../lib/rexVoice';
import {
  Shield,
  LayoutDashboard,
  HardDrive,
  Cpu,
  Microscope,
  Terminal,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Activity,
  Wifi,
  Lock,
  AlertTriangle,
  X,
  FileWarning,
  Printer,
  Video,
  Camera,
  ScanLine,
  Type,
  FileText,
  Paperclip,
  Users,
  Settings,
  Trash2, Moon, Phone, Mic, MicOff,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/authContext';
import Dashboard from './research/Dashboard';
import ForensicLayer from './ForensicLayer';
import RoboticsDashboard from './RoboticsDashboard';
import RegistryPanel from './RegistryPanel';
import SafetyScanner from './SafetyScanner';
import AuditLog from './AuditLog';
import ThreatAlertBanner from './ThreatAlertBanner';import LunaHubModal from './LunaHubModal';
import RexNotifyToggle from './RexNotifyToggle';
import { startRexNotifyWatcher } from '../lib/rexNotify';
import ConfigPanel from './config/ConfigPanel';
import { isRexOwner } from '../lib/rexOwner';

type SectionId = 'dashboard' | 'forensic_ai' | 'robotics' | 'human_resources' | 'safety_scanner' | 'audit_log' | 'config';

interface NavItem {
  id: SectionId;
  label: string;
  icon: typeof LayoutDashboard;
  sublabel: string;
  accent: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    sublabel: 'Research & Compliance',
    accent: 'sky',
  },
  {
    id: 'forensic_ai',
    label: 'Forensic AI',
    icon: HardDrive,
    sublabel: 'VSR · SLR · Video Feeds',
    accent: 'violet',
  },
  {
    id: 'robotics',
    label: 'Mechanical / Robotics',
    icon: Cpu,
    sublabel: 'Drone Fleet · LiDAR · Sonar',
    accent: 'cyan',
  },
  {
    id: 'human_resources',
    label: 'Human Resource Department',
    icon: Users,
    sublabel: 'Registry · Face Cards · Clearance',
    accent: 'rose',
  },
  {
    id: 'safety_scanner',
    label: 'Safety Scanner',
    icon: Microscope,
    sublabel: 'Pathogen Detection',
    accent: 'orange',
  },
  {
    id: 'audit_log',
    label: 'Audit Log',
    icon: Terminal,
    sublabel: 'Federal-Nexus Documentation',
    accent: 'emerald',
  },
  // Restored Jan 1, 2027 from the earlier Bolt/Ratwag build: the
  // Configuration tab (Preferences & Security). Shown only to Flip.
  {
    id: 'config',
    label: 'Configuration',
    icon: Settings,
    sublabel: 'Preferences & Security',
    accent: 'slate',
  },
];

const ACCENT_ACTIVE: Record<string, string> = {
  sky: 'bg-sky-900/40 border-sky-700/50 text-sky-300',
  violet: 'bg-violet-900/30 border-violet-700/40 text-violet-300',
  cyan: 'bg-cyan-900/30 border-cyan-700/40 text-cyan-300',
  rose: 'bg-rose-900/20 border-rose-700/30 text-rose-300',
  orange: 'bg-orange-900/20 border-orange-700/30 text-orange-300',
  emerald: 'bg-emerald-900/20 border-emerald-700/30 text-emerald-300',
  slate: 'bg-slate-800/60 border-slate-600/50 text-slate-300',
};

const ACCENT_INDICATOR: Record<string, string> = {
  sky: 'bg-sky-400',
  violet: 'bg-violet-400',
  cyan: 'bg-cyan-400',
  rose: 'bg-rose-400',
  orange: 'bg-orange-400',
  emerald: 'bg-emerald-400',
  slate: 'bg-slate-400',
};

const ACCENT_ICON: Record<string, string> = {
  sky: 'text-sky-400',
  violet: 'text-violet-400',
  cyan: 'text-cyan-400',
  rose: 'text-rose-400',
  orange: 'text-orange-400',
  emerald: 'text-emerald-400',
  slate: 'text-slate-300',
};

const SECTION_HEADERS: Record<SectionId, { title: string; sub: string }> = {
  dashboard: { title: 'Research Administration', sub: 'DOE Genesis Mission Phase I — Grants.gov compliance portal' },
  forensic_ai: { title: 'Forensic AI', sub: 'Video feed analysis with Visual Speech Recognition (VSR) and Sign Language Recognition (SLR)' },
  robotics: { title: 'Mechanical / Robotics', sub: 'Real-time telemetry — aerial and aquatic drone fleet — LiDAR / sonar spatial mapping' },
  human_resources: { title: 'Human Resource Department', sub: 'Personnel registry — Registry ID Pad face cards, clearance levels and issued equipment' },
  safety_scanner: { title: 'Safety Scanner', sub: 'Micro-imagery pathogen detection — bacterial morphology analysis — BSL hazard classification' },
  audit_log: { title: 'Audit Log', sub: 'Federal-nexus activity documentation — all module events logged for transparency and compliance' },
  config: { title: 'Configuration', sub: 'Platform preferences, notification settings, security policies, and data management controls' },
};

function StatusBar() {
  return (
    <div className="flex items-center gap-4 text-[10px] font-mono text-slate-600">
      <span className="flex items-center gap-1">
        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-emerald-400">ONLINE</span>
      </span>
      <span className="flex items-center gap-1">
        <Wifi className="w-3 h-3" />
        915 MHz
      </span>
      <span className="flex items-center gap-1">
        <Lock className="w-3 h-3" />
        AES-256
      </span>
      <span className="flex items-center gap-1">
        <Activity className="w-3 h-3" />
        NIST-800-53
      </span>
    </div>
  );
}

interface MediaAttachment {
  id: string;
  type: 'video' | 'picture' | 'scan' | 'text' | 'pdf';
  name: string;
  dataUrl: string;
  size: number;
  /** The original file, uploaded to the private evidence bucket on submit. */
  file?: File;
}

const MEDIA_TYPES = [
  { key: 'video' as const, label: 'Video', icon: Video, accept: 'video/*', color: 'text-blue-400', bg: 'bg-blue-900/30', border: 'border-blue-700/40', hoverBg: 'hover:bg-blue-900/50' },
  { key: 'picture' as const, label: 'Photo', icon: Camera, accept: 'image/*', color: 'text-emerald-400', bg: 'bg-emerald-900/30', border: 'border-emerald-700/40', hoverBg: 'hover:bg-emerald-900/50' },
  { key: 'scan' as const, label: 'Scan', icon: ScanLine, accept: 'image/*', color: 'text-amber-400', bg: 'bg-amber-900/30', border: 'border-amber-700/40', hoverBg: 'hover:bg-amber-900/50' },
  { key: 'text' as const, label: 'Text', icon: Type, accept: '.txt,.csv,.log,.md', color: 'text-slate-300', bg: 'bg-slate-800/50', border: 'border-slate-600/40', hoverBg: 'hover:bg-slate-700/50' },
  { key: 'pdf' as const, label: 'PDF', icon: FileText, accept: '.pdf', color: 'text-red-300', bg: 'bg-red-900/20', border: 'border-red-700/30', hoverBg: 'hover:bg-red-900/40' },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function EvidenceModal({ onClose, userId }: { onClose: () => void; userId: string }) {
  const [description, setDescription] = useState('');
  const [timestamp, setTimestamp] = useState(new Date().toISOString().slice(0, 16));
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loggedAt, setLoggedAt] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingMediaType, setPendingMediaType] = useState<MediaAttachment['type'] | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleMediaClick = (type: MediaAttachment['type'], accept: string) => {
    setPendingMediaType(type);
    if (fileInputRef.current) {
      fileInputRef.current.accept = accept;
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingMediaType) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setAttachments(prev => [...prev, {
        id: crypto.randomUUID(),
        type: pendingMediaType,
        name: file.name,
        dataUrl,
        size: file.size,
        file,
      }]);
      setPendingMediaType(null);
    };
    reader.readAsDataURL(file);
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const handleSubmit = async () => {
    if (!description.trim()) return;
    setSubmitting(true);
    setSubmitError(null);
    const now = new Date().toISOString();

    // Upload each attachment to the private, owner-only 'rex-evidence'
    // bucket (Dec 31, 2026 sweep fix). The stored object paths go into the
    // audit log entry, so the files can be found again later.
    const storedPaths: string[] = [];
    const failedNames: string[] = [];
    const bundleId = crypto.randomUUID();
    for (const att of attachments) {
      if (!att.file) { failedNames.push(att.name); continue; }
      const safeName = att.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';
      const path = `${userId}/${bundleId}/${att.id}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from('rex-evidence')
        .upload(path, att.file, { contentType: att.file.type || undefined, upsert: false });
      if (uploadError) failedNames.push(att.name);
      else storedPaths.push(`rex-evidence/${path}`);
    }
    if (failedNames.length > 0) {
      setSubmitting(false);
      setSubmitError(
        `Could not save ${failedNames.length === 1 ? 'this attachment' : 'these attachments'}: ${failedNames.join(', ')}. Nothing was logged — remove the failed file or try again.`,
      );
      return;
    }

    const attachmentSummary = attachments.length > 0
      ? ` | Attachments (${attachments.length}): ${attachments.map((a, i) => `${a.type.toUpperCase()}:${a.name}${storedPaths[i] ? ` [stored: ${storedPaths[i]}]` : ''}`).join(', ')}`
      : '';

    await supabase.from('audit_log_entries').insert({
      user_id: userId,
      module: 'EvidenceInput',
      action: '4:11_INPUT',
      detail: `[HIGH-PRIORITY EVIDENCE] Timestamp: ${new Date(timestamp).toLocaleString()} — ${description.trim()}${attachmentSummary}`,
      severity: 'critical',
      entity_type: 'evidence',
      entity_id: storedPaths.length > 0 ? storedPaths.join(' | ') : null,
    });

    setSubmitting(false);
    setSubmitted(true);
    setLoggedAt(now);
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>4:11 Evidence Bundle</title>
          <style>
            body { font-family: 'Courier New', monospace; background: #fff; color: #000; margin: 40px; }
            .header { border-bottom: 2px solid #000; padding-bottom: 16px; margin-bottom: 24px; }
            .header h1 { font-size: 18px; font-weight: bold; margin: 0 0 4px 0; }
            .header p { font-size: 11px; margin: 2px 0; color: #444; }
            .badge { display: inline-block; background: #000; color: #fff; font-size: 9px; font-weight: bold; letter-spacing: 2px; padding: 2px 8px; margin-bottom: 16px; }
            .field { margin-bottom: 20px; }
            .field label { font-size: 9px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; color: #666; display: block; margin-bottom: 6px; }
            .field .value { font-size: 13px; color: #000; border: 1px solid #ccc; padding: 10px 14px; white-space: pre-wrap; word-break: break-word; }
            .footer { border-top: 1px solid #ccc; padding-top: 12px; margin-top: 32px; font-size: 9px; color: #888; }
            @media print { body { margin: 20px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>4:11 HIGH-PRIORITY EVIDENCE BUNDLE</h1>
            <p>SOVEREIGN v3.0 · TACTICAL — Federal-Nexus Audit System</p>
            <p>Classification: CRITICAL · Chain-of-Custody Record</p>
          </div>
          <div class="badge">CLASSIFICATION: CRITICAL</div>
          <div class="field">
            <label>Evidence Timestamp</label>
            <div class="value">${new Date(timestamp).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long' })}</div>
          </div>
          <div class="field">
            <label>Evidence Description</label>
            <div class="value">${description.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
          </div>
          <div class="field">
            <label>Audit Log Entry Time</label>
            <div class="value">${loggedAt ? new Date(loggedAt).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long' }) : '—'}</div>
          </div>
          <div class="field">
            <label>Module</label>
            <div class="value">EvidenceInput · Action: 4:11_INPUT · Severity: CRITICAL</div>
          </div>
          ${attachments.length > 0 ? `
          <div class="field">
            <label>Attachments (${attachments.length})</label>
            <div class="value">${attachments.map(a => `[${a.type.toUpperCase()}] ${a.name} (${formatBytes(a.size)})`).join('\n')}</div>
          </div>
          ` : ''}
          <div class="footer">
            <p>This document is an official federal-nexus audit record. Printed from SOVEREIGN v3.0 Tactical Platform.</p>
            <p>Printed: ${new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long' })}</p>
          </div>
          <script>window.onload = function() { window.print(); }<\/script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={e => { if (e.target === overlayRef.current && !submitted) onClose(); }}
    >
      <div className="relative w-full max-w-lg mx-4 bg-slate-900 border border-red-700/50 rounded-2xl shadow-2xl shadow-red-950/60 overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-red-800/40 bg-red-950/30">
          <div className="p-2 rounded-xl bg-red-900/50 border border-red-700/60 shrink-0">
            <FileWarning className="w-4 h-4 text-red-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-bold text-red-300 tracking-wide">4:11 High-Priority Evidence Input</h2>
            <p className="text-[10px] text-red-700 mt-0.5 font-mono">CLASSIFICATION: CRITICAL · Appended to Audit Log</p>
          </div>
          {!submitted && (
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-all">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="px-6 py-5 space-y-5">
          {!submitted ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileChange}
              />

              <div>
                <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">
                  Attach Media
                </label>
                <div className="flex items-center gap-2">
                  {MEDIA_TYPES.map(({ key, label, icon: Icon, accept, color, bg, border, hoverBg }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleMediaClick(key, accept)}
                      className={`flex-1 flex flex-col items-center gap-1.5 py-2.5 rounded-xl border ${bg} ${border} ${hoverBg} transition-all group`}
                      title={`Attach ${label}`}
                    >
                      <Icon className={`w-4 h-4 ${color}`} />
                      <span className={`text-[9px] font-semibold tracking-widest uppercase ${color} opacity-80`}>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {attachments.length > 0 && (
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">
                    Attached Files ({attachments.length})
                  </label>
                  <div className="space-y-1.5">
                    {attachments.map(att => {
                      const meta = MEDIA_TYPES.find(m => m.key === att.type)!;
                      const Icon = meta.icon;
                      return (
                        <div key={att.id} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border ${meta.bg} ${meta.border}`}>
                          <Icon className={`w-3.5 h-3.5 ${meta.color} shrink-0`} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-slate-300 truncate">{att.name}</p>
                            <p className="text-[9px] text-slate-600 font-mono">{att.type.toUpperCase()} · {formatBytes(att.size)}</p>
                          </div>
                          {att.type === 'picture' || att.type === 'scan' ? (
                            <img src={att.dataUrl} alt={att.name} className="w-8 h-8 rounded object-cover border border-slate-700/50 shrink-0" />
                          ) : (
                            <Paperclip className="w-3 h-3 text-slate-600 shrink-0" />
                          )}
                          <button
                            onClick={() => removeAttachment(att.id)}
                            className="p-1 rounded text-slate-600 hover:text-red-400 hover:bg-red-900/20 transition-all shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">
                  Evidence Description
                </label>
                <textarea
                  className="w-full bg-slate-800/60 border border-slate-700/50 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-red-600/60 resize-none leading-relaxed transition-colors"
                  rows={4}
                  placeholder="Describe the high-priority evidence in detail..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">
                  Evidence Timestamp
                </label>
                <input
                  type="datetime-local"
                  className="w-full bg-slate-800/60 border border-slate-700/50 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-red-600/60 transition-colors"
                  value={timestamp}
                  onChange={e => setTimestamp(e.target.value)}
                />
              </div>

              {submitError && (
                <p className="text-xs text-red-300" role="alert">{submitError}</p>
              )}
              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={onClose}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-700/50 text-slate-400 text-sm font-medium hover:text-slate-200 hover:border-slate-600 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!description.trim() || submitting}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold transition-all border bg-red-700 border-red-600 text-white hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Submitting...' : 'Submit Evidence'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="w-10 h-10 rounded-full bg-emerald-900/40 border border-emerald-700/50 flex items-center justify-center">
                  <FileWarning className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-emerald-300">Logged to Audit</p>
                  <p className="text-[10px] text-slate-500 font-mono mt-1">
                    Entry recorded — {loggedAt ? new Date(loggedAt).toLocaleString() : ''}
                  </p>
                </div>
              </div>

              <div className="bg-slate-800/40 border border-slate-700/40 rounded-xl px-4 py-3 space-y-2">
                <div>
                  <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest">Evidence Timestamp</p>
                  <p className="text-xs text-slate-300 mt-0.5 font-mono">{new Date(timestamp).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest">Description</p>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed line-clamp-3">{description.trim()}</p>
                </div>
                {attachments.length > 0 && (
                  <div>
                    <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest">Attachments</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {attachments.map(att => {
                        const meta = MEDIA_TYPES.find(m => m.key === att.type)!;
                        const Icon = meta.icon;
                        return (
                          <span key={att.id} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono border ${meta.bg} ${meta.border} ${meta.color}`}>
                            <Icon className="w-2.5 h-2.5" />
                            {att.type.toUpperCase()}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={onClose}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-700/50 text-slate-400 text-sm font-medium hover:text-slate-200 hover:border-slate-600 transition-all"
                >
                  Close
                </button>
                <button
                  onClick={handlePrint}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all border bg-sky-700 border-sky-600 text-white hover:bg-sky-600 active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  Print Bundle
                </button>
              </div>
            </>
          )}
        </div>

        <div className="px-6 pb-4">
          <p className="text-[9px] font-mono text-slate-700 text-center">
            {submitted
              ? 'Immutable chain-of-custody entry recorded in federal-nexus audit log'
              : 'Submission will be recorded in the federal-nexus audit log with CRITICAL severity — immutable chain-of-custody entry'}
          </p>
        </div>
      </div>
    </div>
  );
}

function LunaHubButton({ onOpen }: { onOpen: () => void }) { return (<button onClick={onOpen} aria-label="Luna" title="Luna" className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60 text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all"><Phone className="w-4 h-4" /><span className="absolute -right-1 -top-1 flex items-center justify-center w-4 h-4 rounded-full bg-slate-900 border border-slate-600"><Moon className="w-2.5 h-2.5 text-amber-300" /></span></button>); }
function TalkToLunaButton({ onOpen }: { onOpen: () => void }) { return (<button onClick={onOpen} aria-label="Talk to Luna" title="Talk to Luna — one tap straight in" className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-sky-500/15 border border-sky-400/50 text-sky-200 text-xs font-bold hover:bg-sky-500/25 hover:text-white active:scale-95 transition-all shadow-lg shadow-sky-950/40"><Phone className="w-4 h-4" />Talk to Luna</button>); }

// Microphone permission button (Flip, Dec 17, 2026): sits in the header
// cluster so the mic setup is handled from inside Rex. Chrome owns the
// actual site-permission switch — no web page can flip it — so this button
// does everything the web platform allows: it reads Chrome's live mic
// permission for this site through the Permissions API and keeps watching
// it, it can trigger Chrome's own Allow prompt while the state is "ask",
// it shows the exact Chrome path when the mic is blocked, and it carries
// Rex's own on/off switch (persisted in localStorage as `rex-mic-enabled`)
// which the Luna Hub talk-in checks before it ever starts listening.
type MicPermissionState = 'granted' | 'prompt' | 'denied' | 'unknown';

function readMicEnabledPref(): boolean {
  try { return window.localStorage.getItem('rex-mic-enabled') !== '0'; } catch { return true; }
}

function MicPermissionButton() {
  const [permState, setPermState] = useState<MicPermissionState>('unknown');
  const [micEnabled, setMicEnabled] = useState<boolean>(() => readMicEnabledPref());
  const [panelOpen, setPanelOpen] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    const watch = (status: any) => {
      statusRef.current = status;
      setPermState(status.state as MicPermissionState);
      status.onchange = () => { setPermState(status.state as MicPermissionState); };
    };
    (async () => {
      try {
        const status = await (navigator as any).permissions.query({ name: 'microphone' });
        if (!cancelled) watch(status);
      } catch {
        // Permissions API can't answer for the microphone in this browser —
        // the panel says so plainly instead of guessing a state.
        if (!cancelled) setPermState('unknown');
      }
    })();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'rex-mic-enabled') setMicEnabled(e.newValue !== '0');
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
      if (statusRef.current) statusRef.current.onchange = null;
    };
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setPanelOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => { document.removeEventListener('mousedown', onDocClick); };
  }, [panelOpen]);

  const handleAllow = async () => {
    setRequesting(true);
    try {
      // Asking for the mic is what makes Chrome show its own Allow prompt.
      // The stream is stopped the moment it arrives — this only opens the
      // permission door, it does not listen to anything.
      await requestRexMicrophonePermission();
    } catch (error: any) { showMicNotice(String(error?.name || 'unknown')); }
    try {
      const status = await (navigator as any).permissions.query({ name: 'microphone' });
      statusRef.current = status;
      setPermState(status.state as MicPermissionState);
      status.onchange = () => { setPermState(status.state as MicPermissionState); };
    } catch { /* Permissions API unavailable — leave the state as shown */ }
    setRequesting(false);
  };

  const toggleMicEnabled = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    try { window.localStorage.setItem('rex-mic-enabled', next ? '1' : '0'); } catch { /* storage unavailable — the switch still holds for this session */ }
    window.dispatchEvent(new CustomEvent('rex-mic-pref-changed', { detail: next }));
  };

  const blocked = permState === 'denied';
  const live = permState === 'granted' && micEnabled;
  const buttonClass = blocked
    ? 'bg-red-500/15 border-red-400/60 text-red-300 hover:bg-red-500/25'
    : live
      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25'
      : 'bg-amber-500/15 border-amber-400/50 text-amber-300 hover:bg-amber-500/25';
  const ShowIcon = blocked || (permState === 'granted' && !micEnabled) ? MicOff : Mic;

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setPanelOpen((o) => !o)}
        aria-label="Microphone"
        aria-expanded={panelOpen}
        title="Microphone"
        className={`relative flex items-center justify-center w-9 h-9 rounded-xl border transition-all active:scale-95 ${buttonClass}`}
      >
        <ShowIcon className="w-4 h-4" />
      </button>
      {panelOpen && (
        <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-white">Microphone</p>
            <button onClick={() => setPanelOpen(false)} aria-label="Close microphone panel" className="p-1 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-all">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {permState === 'granted' && (
            <p className="text-xs leading-relaxed text-slate-300 mb-3">Microphone is allowed for Rex.</p>
          )}
          {permState === 'prompt' && (
            <>
              <p className="text-xs leading-relaxed text-slate-300 mb-3">Rex hasn&apos;t been allowed the microphone yet.</p>
              <button
                onClick={handleAllow}
                disabled={requesting}
                className="w-full px-3 py-2 rounded-lg bg-sky-700 border border-sky-600 text-white text-xs font-bold hover:bg-sky-600 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed mb-3"
              >
                {requesting ? 'Asking Chrome…' : 'Allow microphone'}
              </button>
            </>
          )}
          {permState === 'denied' && (
            <>
              <p className="text-xs leading-relaxed text-slate-300 mb-2">Chrome has the microphone blocked for Rex.</p>
              <p className="text-xs leading-relaxed text-slate-300 mb-1">To open it back up:</p>
              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-300 mb-2">
                <li>Tap the lock / tune icon at the left of Chrome&apos;s address bar.</li>
                <li>Tap <span className="font-bold text-white">Site settings</span>.</li>
                <li>Tap <span className="font-bold text-white">Microphone</span> and choose <span className="font-bold text-white">Allow</span>.</li>
                <li>Come back here — this button turns green on its own.</li>
              </ol>
              <p className="text-[11px] text-slate-400 mb-3">That setting is for this site: <span className="font-mono text-slate-200">{window.location.host}</span></p>
            </>
          )}
          {permState === 'unknown' && (
            <p className="text-xs leading-relaxed text-slate-300 mb-3">This browser won&apos;t tell Rex Chrome&apos;s microphone setting. If the mic doesn&apos;t answer, check the lock / tune icon in Chrome&apos;s address bar → Site settings → Microphone.</p>
          )}
          {permState === 'granted' && (
            <button
              type="button"
              role="switch"
              aria-checked={micEnabled}
              onClick={toggleMicEnabled}
              className="flex w-full items-center justify-between gap-3 rounded-lg bg-slate-800/70 border border-slate-700/60 px-3 py-2 mb-3 text-left"
            >
              <span className="text-xs text-slate-200">Use microphone in Rex: <span className="font-bold text-white">{micEnabled ? 'On' : 'Off'}</span></span>
              <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${micEnabled ? 'bg-emerald-500/70' : 'bg-slate-600'}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${micEnabled ? 'left-[18px]' : 'left-0.5'}`} />
              </span>
            </button>
          )}
          <p className="text-[10px] leading-relaxed text-slate-500">Chrome keeps the final say on the microphone permission — this button shows the state and takes you to it.</p>
        </div>
      )}
    </div>
  );
}
export default function SovereignShell() {
  const { session, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<SectionId>('dashboard');
  // Configuration is owner-only (restored admin controls, Jan 1, 2027).
  const navItems = NAV_ITEMS.filter(item => item.id !== 'config' || isRexOwner(session?.user?.id));
  const [collapsed, setCollapsed] = useState(false); const [lunaHubOpen, setLunaHubOpen] = useState(false); const [lunaHubQuickTalk, setLunaHubQuickTalk] = useState(false);
  // Rex notification path: a tap on a phone notification lands on
  // /?action=open-hub&hubmsg=<bridge row id>. Open the Hub on load and
  // remember which message paged him, so the Hub can speak that one on
  // arrival. The sessionStorage fallback covers the sign-in screen
  // dropping the query string (see main.tsx).
  const [hubNotifyMsgId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'open-hub') return params.get('hubmsg');
    try { return window.sessionStorage.getItem('rex-open-hub-msg'); } catch { return null; }
  });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let stashed: string | null = null;
    try { stashed = window.sessionStorage.getItem('rex-open-hub-msg'); } catch { /* ignore */ }
    if (params.get('action') === 'open-hub' || stashed !== null) {
      setLunaHubOpen(true);
      try { window.sessionStorage.removeItem('rex-open-hub-msg'); } catch { /* ignore */ }
      if (params.get('action') === 'open-hub') {
        params.delete('action'); params.delete('hubmsg');
        const newUrl = [window.location.pathname, params.toString()].filter(Boolean).join('?');
        window.history.replaceState({}, '', newUrl);
      }
    }
  }, []);
  // Notification path, in-app half: while the Hub panel is closed, watch
  // the bridge slowly and raise a browser Notification for fresh
  // arrivals. Stands down the moment the Hub opens — the Hub's own
  // arrival machinery owns the conversation then.
  useEffect(() => {
    if (lunaHubOpen) return;
    const watcher = startRexNotifyWatcher({});
    return () => watcher.stop();
  }, [lunaHubOpen]);
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(() => {
    return new URLSearchParams(window.location.search).get('action') === 'open-411';
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'open-411') {
      params.delete('action');
      const newUrl = [window.location.pathname, params.toString()].filter(Boolean).join('?');
      window.history.replaceState({}, '', newUrl);
    }
  }, []);

  const handleCloseModal = () => {
    setEvidenceModalOpen(false);
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'open-411') {
      params.delete('action');
      const newUrl = [window.location.pathname, params.toString()].filter(Boolean).join('?');
      window.history.replaceState({}, '', newUrl);
    }
  };

  const activeItem = NAV_ITEMS.find(n => n.id === activeSection)!;
  const header = SECTION_HEADERS[activeSection];

  return (
    <div className="min-h-screen bg-slate-950 flex">
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:relative md:flex flex-col bg-slate-900/90 border-r border-slate-800/60 shrink-0 transition-all duration-300 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
        style={{ backdropFilter: 'blur(8px)' }}
      >
        <div className={`flex items-center gap-3 px-4 py-5 border-b border-slate-800/40 ${collapsed ? 'justify-center' : ''}`}>
          <div className="p-2 rounded-xl bg-sky-900/30 border border-sky-800/40 shrink-0">
            <Shield className="w-4 h-4 text-sky-400" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-xs font-bold text-white tracking-tight leading-none">SOVEREIGN</p>
              <p className="text-[9px] text-slate-500 font-mono mt-0.5 tracking-widest">v3.0 · TACTICAL</p>
            </div>
          )}
        </div>

        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  isActive
                    ? ACCENT_ACTIVE[item.accent]
                    : 'border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/30'
                }`}
              >
                <div className="relative shrink-0">
                  <Icon className={`w-4 h-4 ${isActive ? ACCENT_ICON[item.accent] : ''}`} />
                  {isActive && (
                    <div className={`absolute -right-1 -top-1 w-1.5 h-1.5 rounded-full ${ACCENT_INDICATOR[item.accent]}`} />
                  )}
                </div>
                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-none truncate">{item.label}</p>
                    <p className="text-[9px] text-slate-600 mt-0.5 truncate">{item.sublabel}</p>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="px-3 py-3 border-t border-slate-800/40">
            <div className="flex items-center gap-2 px-2 py-2">
              <div className="w-6 h-6 rounded-full bg-slate-700/60 border border-slate-600/30 flex items-center justify-center shrink-0">
                <span className="text-[9px] font-bold text-slate-300">
                  {session?.user?.email?.[0]?.toUpperCase() || 'U'}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium text-slate-300 truncate">{session?.user?.email}</p>
                <p className="text-[9px] text-slate-600">Principal Investigator</p>
                <p className="text-[9px] text-slate-600">PI Badge No. 001</p>
              </div>
            </div>
            <button
              onClick={signOut}
              className="w-full mt-1 flex items-center gap-2 px-2 py-1.5 rounded-lg text-slate-500 text-[10px] hover:text-slate-300 hover:bg-slate-800/30 transition-all"
            >
              <LogOut className="w-3 h-3" />
              Sign out
            </button>
          </div>
        )}

        <button
          onClick={() => setCollapsed(c => !c)}
          className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-slate-800 border border-slate-700/60 flex items-center justify-center text-slate-500 hover:text-slate-300 transition-colors z-10"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top header */}
        <header className="md:hidden bg-slate-900/90 border-b border-slate-800/60 px-4 py-3 sticky top-0 z-40 flex items-center justify-between" style={{ backdropFilter: 'blur(8px)' }}>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-sky-900/30 border border-sky-800/40">
              <Shield className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <div>
              <p className="text-xs font-bold text-white tracking-tight leading-none">SOVEREIGN</p>
              <p className="text-[8px] text-slate-500 font-mono tracking-widest">v3.0 · TACTICAL</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <div className="flex items-center gap-1 text-[9px] font-mono text-slate-600">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-emerald-400">LIVE</span>
            </div>
            <button
              onClick={() => setEvidenceModalOpen(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-700 border border-red-600 text-white text-[10px] font-bold hover:bg-red-600 active:scale-95 transition-all"
            >
              <FileWarning className="w-3 h-3" />
              4:11
        </button>
        <LunaHubButton onOpen={() => setLunaHubOpen(true)} />
        <RexNotifyToggle compact />
          </div>
        </header>

        {/* Desktop section header */}
        {activeSection !== 'dashboard' && (
          <header className="hidden md:block bg-slate-900/60 border-b border-slate-800/50 px-6 py-4 sticky top-0 z-40" style={{ backdropFilter: 'blur(8px)' }}>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl border ${ACCENT_ACTIVE[activeItem.accent]}`}>
                  <activeItem.icon className={`w-4 h-4 ${ACCENT_ICON[activeItem.accent]}`} />
                </div>
                <div>
                  <h1 className="text-sm font-bold text-white">{header.title}</h1>
                  <p className="text-[10px] text-slate-500 mt-0.5 max-w-xl">{header.sub}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <StatusBar />
                <button
                  onClick={() => setEvidenceModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-700 border border-red-600 text-white text-xs font-bold hover:bg-red-600 active:scale-95 transition-all shadow-lg shadow-red-950/50"
                >
                  <FileWarning className="w-3.5 h-3.5" />
                  4:11 Input
            </button>
            <LunaHubButton onOpen={() => setLunaHubOpen(true)} />
            <RexNotifyToggle />
              </div>
            </div>
          </header>
        )}

        {/* Mobile section title bar (non-dashboard) */}
        {activeSection !== 'dashboard' && (
          <div className="md:hidden bg-slate-900/40 border-b border-slate-800/30 px-4 py-2.5 flex items-center gap-2">
            <div className={`p-1.5 rounded-lg border ${ACCENT_ACTIVE[activeItem.accent]}`}>
              <activeItem.icon className={`w-3 h-3 ${ACCENT_ICON[activeItem.accent]}`} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{header.title}</p>
            </div>
          </div>
        )}

        <ThreatAlertBanner />
        <main className={`flex-1 overflow-y-auto pb-16 md:pb-0 ${activeSection === 'dashboard' ? '' : 'p-4 md:p-6'}`}>
          {activeSection === 'dashboard' && (
            <div>
              <div className="max-w-7xl mx-auto px-4 md:px-6 py-3 md:py-4 flex items-center justify-end gap-2">
                <button
                  onClick={() => setEvidenceModalOpen(true)}
                  className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl bg-red-700 border border-red-600 text-white text-xs font-bold hover:bg-red-600 active:scale-95 transition-all shadow-lg shadow-red-950/50"
                >
                  <FileWarning className="w-3.5 h-3.5" />
                  4:11 Input
          </button>
          <MicPermissionButton />
          <TalkToLunaButton onOpen={() => { setLunaHubQuickTalk(true); setLunaHubOpen(true); }} />
          <LunaHubButton onOpen={() => setLunaHubOpen(true)} />
          <RexNotifyToggle compact />
              </div>
              <Dashboard onOpenLunaHub={() => setLunaHubOpen(true)} />
            </div>
          )}
          {activeSection === 'forensic_ai' && <ForensicLayer />}
          {activeSection === 'robotics' && <RoboticsDashboard />}
          {activeSection === 'human_resources' && <RegistryPanel />}
          {activeSection === 'safety_scanner' && <SafetyScanner />}
          {activeSection === 'audit_log' && <AuditLog />}
          {activeSection === 'config' && isRexOwner(session?.user?.id) && <ConfigPanel />}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-900/95 border-t border-slate-800/60" style={{ backdropFilter: 'blur(12px)' }}>
        <div className="flex items-stretch">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-2.5 px-1 transition-all relative ${
                  isActive ? '' : 'text-slate-600 hover:text-slate-400'
                }`}
              >
                {isActive && (
                  <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full ${ACCENT_INDICATOR[item.accent]}`} />
                )}
                <Icon className={`w-4.5 h-4.5 w-[18px] h-[18px] ${isActive ? ACCENT_ICON[item.accent] : ''}`} />
                <span className={`text-[9px] font-semibold leading-none ${isActive ? ACCENT_ICON[item.accent] : ''}`}>
                  {item.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
          <button
            onClick={signOut}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-3 text-slate-600 hover:text-slate-400 transition-all"
          >
            <LogOut className="w-[18px] h-[18px]" />
            <span className="text-[9px] font-semibold leading-none">Logout</span>
          </button>
        </div>
      </nav>

      {evidenceModalOpen && session && (
        <EvidenceModal
          userId={session.user.id}
          onClose={handleCloseModal}
        />
      )}
      {lunaHubOpen && <LunaHubModal quickTalk={lunaHubQuickTalk} notifyMsgId={hubNotifyMsgId ?? undefined} onClose={() => { setLunaHubOpen(false); setLunaHubQuickTalk(false); }} />}
    </div>
  );
}
