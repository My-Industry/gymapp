// The member card on phones: a dark header with three tabs, and Reminder / Renew kept at the bottom of the screen.
import { useState } from 'react';
import { formatDate } from '../lib/members.js';
import ExpiryReminder from './ExpiryReminder.jsx';
import { Photo, planTile } from './memberCardParts.jsx';
import { BodyStatsCard, DetailsCard } from './MemberInlineCards.jsx';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/700.css';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const TABS = [['plan', 'Plan'], ['details', 'Details'], ['body', 'Body stats']];

const Rows = ({ rows }) => (
  <dl>
    {rows.filter(Boolean).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl>
);

export default function MemberCardPhone({
  member: m, members, gymName, readOnly, backLabel, notices, photoUrl, onPhoto,
  onBack, onEdit, onHistory, onMarkInactive, onDelete, onSaveFields,
}) {
  const [tab, setTab] = useState('plan');
  const [menu, setMenu] = useState(false);
  const [label, big] = planTile(m);
  const due = m.status.key === 'expiring' || m.status.key === 'expired';
  const fee = inr.format(m.fee);
  const mainAction = m.inactive ? 'Reactivate membership' : due ? `Renew for ${fee}` : 'Upgrade plan';
  const pick = (action) => () => { setMenu(false); action(); };

  return (
    <section className="mp">
      <header className="mp-head">
        <div className="mp-top">
          <button type="button" className="mp-back" onClick={onBack}>← {backLabel.replace(/^Back to /i, '').replace(/^./, (c) => c.toUpperCase())}</button>
          {!readOnly && (
            <div className="mp-menu-wrap">
              <button type="button" className="mp-dots" aria-label="More actions" aria-expanded={menu} onClick={() => setMenu((o) => !o)}>⋮</button>
              {menu && (
                <div className="mp-menu" role="menu">
                  <button type="button" role="menuitem" onClick={pick(onEdit)}>Edit details</button>
                  <button type="button" role="menuitem" onClick={pick(onHistory)}>History</button>
                  {!m.inactive && <button type="button" role="menuitem" onClick={pick(onMarkInactive)}>Mark inactive</button>}
                  <button type="button" role="menuitem" className="danger" onClick={pick(onDelete)}>Delete member</button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="mp-identity">
          <Photo url={photoUrl} name={m.name} readOnly={readOnly} onPick={onPhoto} placeholder="Photo" />
          <div className="mp-who">
            <h2>{m.name}</h2>
            <span>{m.id}</span>
          </div>
        </div>
        <div className="mp-tabs" role="tablist">
          {TABS.map(([key, name]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{name}</button>
          ))}
        </div>
      </header>

      <div className="mp-body">
        {notices}

        {tab === 'plan' && (
          <div className="mp-card flush">
            <div className={`mp-plan ${m.status.key}`}>
              <span>{label}</span>
              <strong>{big}</strong>
            </div>
            <div className="mp-inner">
              <div className="mp-price">
                <strong>{m.gymPackage || '—'}</strong>
                <strong>{fee}</strong>
              </div>
              <Rows rows={[
                ['Duration', m.plan],
                ['Started', formatDate(m.startDate)],
                [m.status.daysLeft < 0 ? 'Expired' : 'Expires', formatDate(m.expiryDate)],
              ]}
              />
            </div>
          </div>
        )}

        {/* Both stay mounted, so switching tabs doesn't lose what is being typed. */}
        <div hidden={tab !== 'details'}><DetailsCard member={m} members={members} readOnly={readOnly} onSave={onSaveFields} /></div>
        <div hidden={tab !== 'body'}><BodyStatsCard member={m} readOnly={readOnly} onSave={onSaveFields} /></div>
      </div>

      {!readOnly && (
        <div className="mp-bar">
          {due && <ExpiryReminder key={`${m.id}-${m.expiryDate}`} member={m} gymName={gymName} compact label="Reminder" />}
          <button type="button" className="mp-main" onClick={onEdit}>{mainAction}</button>
        </div>
      )}
    </section>
  );
}
