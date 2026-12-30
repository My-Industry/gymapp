// What each kind of person can do. The server enforces the same rules (api/_lib/staff.js); this only decides what to show.
//   owner / manager  everything, plus Staff and Notices management
//   trainer          the member list: name, ID, active or not, package
//   housekeeping     the member list (name, ID, active or not) and the notices from management

export const STAFF_ROLES = [
  { key: 'trainer', label: 'Trainer', help: 'Sees the member list: who is active, and their package.' },
  { key: 'manager', label: 'Manager', help: 'Full access, like the owner.' },
  { key: 'housekeeping', label: 'House Keeping', help: 'Sees who is active, and notices from management.' },
];

export const roleLabel = (key) => STAFF_ROLES.find((r) => r.key === key)?.label || '';

/** 'full' | 'trainer' | 'housekeeping' for a session ({ role, staffRole }). The gym owner has no staffRole. */
export function accessOf(session) {
  if (session?.staffRole === 'trainer') return 'trainer';
  if (session?.staffRole === 'housekeeping') return 'housekeeping';
  return 'full';
}

/** The person's role as shown in the profile: Owner, Manager, Trainer or House Keeping. */
export const titleOf = (session) => (session?.staffRole ? roleLabel(session.staffRole) : session?.role === 'admin' ? 'Owner' : 'Staff');
