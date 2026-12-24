// The member card on tablets, laptops and desktops (721px and wider): a dark header, a summary strip, then details
// and body stats side by side. Phones use MemberCardPhone.jsx.
import { formatDate } from '../lib/members.js';
import ExpiryReminder from './ExpiryReminder.jsx';
import { Photo, planTile } from './memberCardParts.jsx';
import { BodyStatsCard, DetailsCard } from './MemberInlineCards.jsx';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/700.css';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export default function MemberCardWide({
  member: m, members, gymName, readOnly, backLabel, notices, photoUrl, onPhoto,
  onBack, onEdit, onHistory, onMarkInactive, onDelete, onSaveFields,
}) {
  const [label, big, under] = planTile(m);
  const due = m.status.key === 'expiring' || m.status.key === 'expired';
  const fee = inr.format(m.fee);
  const mainAction = m.inactive ? 'Reactivate membership' : due ? `Renew for ${fee}` : 'Upgrade plan';

  return (
    <section className="mw">
      <header className="mw-hero">
        <div className="mw-wrap">
          <button type="button" className="mw-back" onClick={onBack}>← {backLabel}</button>
          <div className="mw-head">
            <div className="mw-identity">
              <Photo url={photoUrl} name={m.name} readOnly={readOnly} onPick={onPhoto} />
              <div className="mw-who">
                <span>{m.id}</span>
                <h2>{m.name}</h2>
              </div>
            </div>
            {!readOnly && (
              <div className="mw-actions">
                {due && <ExpiryReminder key={`${m.id}-${m.expiryDate}`} member={m} gymName={gymName} compact />}
                <button type="button" className="mw-btn main" onClick={onEdit}>{mainAction}</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mw-wrap mw-body">
        <div className="mw-summary">
          <div className={`mw-plan ${m.status.key}`}>
            <span>{label}</span>
            <strong>{big}</strong>
            <span>{under}</span>
          </div>
          <div>
            <span>Package</span>
            <strong>{m.gymPackage || '—'}</strong>
            <span>{m.plan}</span>
          </div>
          <div>
            <span>Fee</span>
            <strong>{fee}</strong>
            <span>Started {formatDate(m.startDate)}</span>
          </div>
        </div>

        {notices}

        <div className="mw-cards">
          <DetailsCard member={m} members={members} readOnly={readOnly} onSave={onSaveFields} />
          <BodyStatsCard member={m} readOnly={readOnly} onSave={onSaveFields} />
        </div>

        {!readOnly && (
          <div className="mw-foot">
            <button type="button" onClick={onEdit}>Edit details</button>
            <button type="button" onClick={onHistory}>History</button>
            {!m.inactive && <button type="button" onClick={onMarkInactive}>Mark inactive</button>}
            <button type="button" className="danger" onClick={onDelete}>Delete member</button>
          </div>
        )}
      </div>
    </section>
  );
}
