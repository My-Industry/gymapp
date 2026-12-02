import { useMemo } from 'react';
import { dashboardStats } from '../lib/dashboard.js';
import { todayISO } from '../lib/members.js';

const ATTENTION_LIMIT = 6; // the rest are one tap away in the Members page

function Bars({ rows }) {
  if (rows.length === 0) return <p className="muted small-text">No running plans.</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ul className="home-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="home-bar-label">{r.label}</span>
          <span className="home-bar-track"><span style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <b>{r.count}</b>
        </li>
      ))}
    </ul>
  );
}

/**
 * The first screen. Shows people, never money: it may be open in front of members.
 * `onOpenMembers(status)` jumps to the Members page with that status filter applied.
 */
export default function HomePage({ members, onOpenMembers, onAddClick }) {
  const today = todayISO();
  const stats = useMemo(() => dashboardStats(members, today), [members, today]);
  const { counts, attention, joined } = stats;
  const diff = joined.thisMonth - joined.lastMonth;

  if (members.length === 0) {
    return (
      <section className="card empty">
        <h2>Welcome to Gym Manager</h2>
        <p>Register your first member and your gym's overview will show up here.</p>
        <button className="primary" onClick={onAddClick}>Add member</button>
      </section>
    );
  }

  return (
    <div className="home">
      <div className="home-tiles">
        <button className="home-tile good" onClick={() => onOpenMembers('active')}>
          <b>{counts.active}</b><span>Active members</span>
        </button>
        <button className="home-tile warn" onClick={() => onOpenMembers('expiring')}>
          <b>{counts.expiring}</b><span>Expiring in 7 days</span>
        </button>
        <button className="home-tile bad" onClick={() => onOpenMembers('expired')}>
          <b>{counts.expired}</b><span>Expired this month</span>
        </button>
        <div className="home-tile">
          <b>{joined.thisMonth}</b><span>New this month</span>
          <small>
            {diff === 0 ? 'Same as last month' : `${diff > 0 ? '+' : ''}${diff} vs last month (${joined.lastMonth})`}
          </small>
        </div>
      </div>

      <section className="card">
        <h2>Needs attention</h2>
        {attention.length === 0 ? (
          <p className="muted small-text">Nobody is expiring or expired right now. 🎉</p>
        ) : (
          <>
            <ul className="home-list">
              {attention.slice(0, ATTENTION_LIMIT).map((m) => (
                <li key={m.id}>
                  <button className="home-row" onClick={() => onOpenMembers(m.status.key)}>
                    <span><b>{m.name}</b> <small className="muted">{m.id}</small></span>
                    <span className={`badge ${m.status.key}`}>{m.status.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            {attention.length > ATTENTION_LIMIT && (
              <button className="link" onClick={() => onOpenMembers('all')}>
                {attention.length - ATTENTION_LIMIT} more in Members
              </button>
            )}
          </>
        )}
      </section>

      <div className="home-split">
        <section className="card">
          <h2>By package</h2>
          <Bars rows={stats.byPackage} />
        </section>
        <section className="card">
          <h2>By duration</h2>
          <Bars rows={stats.byPlan} />
        </section>
      </div>
    </div>
  );
}
