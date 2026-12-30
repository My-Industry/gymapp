import { useState } from 'react';
import { compareIds } from '../lib/members.js';

/** The member list for staff who are not managers: who is active (and, for a Trainer, the package). Nothing opens. */
export default function StaffMemberList({ members, showPackage }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = members
    .filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
    .sort((a, b) => compareIds(b.id, a.id));

  return (
    <section className="card">
      <h2>Members</h2>
      <input type="search" className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or ID" aria-label="Search members" />
      {rows.length === 0 && <p className="muted">{members.length ? 'No members match your search.' : 'No members yet.'}</p>}
      <ul className="staff-members">
        {rows.map((m) => (
          <li key={m.id}>
            <span>
              <b>{m.name}</b>
              <small className="muted">{showPackage ? `${m.id} · ${m.gymPackage}` : m.id}</small>
            </span>
            <span className={`badge ${m.active ? 'active' : 'expired'}`}>{m.active ? 'Active' : 'Not active'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
