import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PACKAGE_NAMES, PLAN_NAMES, STATUS_FILTERS, compareIds, formatDate, isListedMember,
  matchesFilters, memberStatus, todayISO, whatsappReminderLink,
} from '../lib/members.js';
import MemberDetail from './MemberDetail.jsx';
import WhatsAppIcon from './WhatsAppIcon.jsx';

function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" />
    </svg>
  );
}

const NO_FILTERS = { status: 'all', gymPackage: 'all', plan: 'all' };

export default function MemberList({ members, onDelete, onUpdate, onShowHistory, onAddClick, initialStatus = 'all', gymName, readOnly = false }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ ...NO_FILTERS, status: initialStatus }); // Home's tiles open this pre-filtered
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const activeFilters = Object.keys(NO_FILTERS).filter((k) => filters[k] !== 'all').length;
  const setFilter = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));

  // Close the filter panel on an outside click or Escape.
  useEffect(() => {
    if (!filterOpen) return undefined;
    const onDown = (e) => { if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setFilterOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filterOpen]);
  const [selectedId, setSelectedId] = useState(null);

  const openMember = setSelectedId;
  const backToList = () => setSelectedId(null);
  const today = todayISO();
  // Plans that ran out in an earlier month drop off this page (they stay in Monthly records).
  const listed = useMemo(() => members.filter((m) => isListedMember(m, today)), [members, today]);
  const hiddenCount = members.length - listed.length;

  const withStatus = useMemo(
    () => listed.map((m) => ({ ...m, status: memberStatus(m, today) })),
    [listed, today],
  );
  const statusCounts = useMemo(() => ({
    all: withStatus.filter((m) => m.status.key !== 'inactive').length,
    active: withStatus.filter((m) => m.status.key !== 'expired' && m.status.key !== 'inactive').length,
    inactive: withStatus.filter((m) => m.status.key === 'inactive').length,
    expiring: withStatus.filter((m) => m.status.key === 'expiring').length,
    expired: withStatus.filter((m) => m.status.key === 'expired').length,
  }), [withStatus]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return withStatus
      .filter((m) =>
        (!q ||
          m.name.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q) ||
          (m.email || '').includes(q) ||
          (digits.length >= 3 && m.phone.includes(digits))) &&
        matchesFilters(m, m.status.key, filters))
      .sort((a, b) => compareIds(b.id, a.id));
  }, [withStatus, query, filters]);

  if (members.length === 0) {
    return (
      <section className="card empty">
        <h2>No members yet</h2>
        <p>{readOnly ? 'Members will show up here once they are registered.' : 'Register your first member to get started.'}</p>
        {!readOnly && <button className="primary" onClick={onAddClick}>Add member</button>}
      </section>
    );
  }

  const selected = selectedId ? members.find((m) => m.id === selectedId) : null;
  if (selected) {
    return (
      <MemberDetail
        key={selected.id}
        member={selected}
        members={members}
        backLabel="Back to members"
        onBack={backToList}
        onDelete={onDelete}
        onUpdate={onUpdate}
        onShowHistory={onShowHistory}
        gymName={gymName}
        readOnly={readOnly}
      />
    );
  }

  return (
    <section className="card">
      <div className="list-head">
        <h2>Members</h2>
        <div className="search-row" ref={filterRef}>
          <input
            className="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone or ID"
          />
          <button
            type="button"
            className={`filter-btn${activeFilters ? ' on' : ''}`}
            onClick={() => setFilterOpen((o) => !o)}
            aria-label="Filter members"
            aria-expanded={filterOpen}
            title="Filter members"
          >
            <FilterIcon />
            {activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
          </button>

          {filterOpen && (
            <div className="filter-panel" role="dialog" aria-label="Filter members">
              <label>
                Status
                <select value={filters.status} onChange={setFilter('status')}>
                  {STATUS_FILTERS.map((s) => (
                    <option key={s.key} value={s.key}>{s.label} ({statusCounts[s.key]})</option>
                  ))}
                </select>
              </label>
              <label>
                Package
                <select value={filters.gymPackage} onChange={setFilter('gymPackage')}>
                  <option value="all">All packages</option>
                  {PACKAGE_NAMES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label>
                Duration
                <select value={filters.plan} onChange={setFilter('plan')}>
                  <option value="all">All durations</option>
                  {PLAN_NAMES.map((p) => <option key={p} value={p}>{p}</option>)}
                  <option value="other">Other (e.g. 2 Months)</option>
                </select>
              </label>
              <div className="form-actions">
                <button type="button" className="secondary small" onClick={() => setFilters(NO_FILTERS)} disabled={!activeFilters}>
                  Clear filters
                </button>
                <button type="button" className="primary small" onClick={() => setFilterOpen(false)}>Done</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {activeFilters > 0 && (
        <p className="muted filter-summary">
          Showing {rows.length} of {statusCounts.all} members.{' '}
          <button type="button" className="link" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
        </p>
      )}

      <div className="table-wrap">
        <table className="member-table">
          <thead>
            <tr>
              <th className="m-notify-h"><span className="sr-only">Notify</span></th>
              <th>ID</th><th>Name</th><th>Package</th><th>Expiry</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr
                key={m.id}
                className="clickable"
                tabIndex={0}
                onClick={() => openMember(m.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMember(m.id); }
                }}
                aria-label={`View details for ${m.name}`}
              >
                <td className="m-notify">
                  {m.status.key === 'expired' && whatsappReminderLink(m, gymName) && (
                    <a
                      className="wa-btn"
                      href={whatsappReminderLink(m, gymName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Notify ${m.name} on WhatsApp`}
                      aria-label={`Notify ${m.name} on WhatsApp`}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <WhatsAppIcon />
                    </a>
                  )}
                </td>
                <td className="mono m-id">{m.id}</td>
                <td className="m-name">{m.name}</td>
                <td className="m-package">{m.gymPackage || '—'}</td>
                <td className="m-expiry">{formatDate(m.expiryDate)}</td>
                <td className="m-status"><span className={`badge ${m.status.key}`}>{m.status.label}</span></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  {query || activeFilters
                    ? 'No members match your search or filters.'
                    : 'No current members. Everyone’s plan has expired.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {hiddenCount > 0 && (
        <p className="muted hidden-note">
          {hiddenCount} member{hiddenCount === 1 ? '' : 's'} whose plan expired in an earlier month
          {hiddenCount === 1 ? ' is' : ' are'} not listed here. You can still find them under Monthly records.
        </p>
      )}
    </section>
  );
}
