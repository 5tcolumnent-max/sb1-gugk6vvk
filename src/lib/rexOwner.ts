// Owner gate for the restored administrative controls (Jan 1, 2027).
// The Configuration tab (profile, notifications, security/login policies,
// audit retention, Security & Privacy Audit) and the robotics
// "Safety Interlock — Human Authorization Required" Approve/Deny sign-off
// are shown only to Flip's own account. The database already scopes
// user_preferences and human_authorization_logs to the signed-in user
// (RLS auth.uid() = user_id); this keeps the controls out of any other
// account's screen as well.
export const REX_OWNER_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';

export function isRexOwner(userId: string | null | undefined): boolean {
  return userId === REX_OWNER_USER_ID;
}
