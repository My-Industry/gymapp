import { useState } from 'react';
import {
  ageFromDob, bmiCategory, calculateBmi, formatDate, formatPhone, memberStatus, todayISO,
} from '../lib/members.js';
import MemberEditForm from './MemberEditForm.jsx';
import MeasurementsForm from './MeasurementsForm.jsx';
import ExpiryReminder from './ExpiryReminder.jsx';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

// One member's detail card, opened from the Members page or from Monthly records.
export default function MemberDetail({ member, members, backLabel, onBack, onDelete, onUpdate, onShowHistory, gymName, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const [measuring, setMeasuring] = useState(false); // the quick "update weight & height" form
  const [justSaved, setJustSaved] = useState(false);

  const today = todayISO();
  const m = { ...member, status: memberStatus(member, today) };
  const bmi = calculateBmi(m.weightKg, m.heightCm);
  const bmiGroup = bmiCategory(bmi);
  const age = ageFromDob(m.dateOfBirth, today);
  const confirmDelete = () => {
    if (window.confirm(`Delete ${m.name} (${m.id})? This can't be undone.`)) {
      onDelete(m.id);
      onBack();
    }
  };
  const markInactive = async () => {
    if (!window.confirm(`${m.name} has left the gym? They will be marked Inactive and hidden from the member list. Their ID ${m.id} is kept, and you can reactivate them any time.`)) return;
    await onUpdate({ ...member, inactive: true, inactiveSince: today });
    setJustSaved(true);
  };
  const save = async (updated) => {
    await onUpdate(updated);
    setEditing(false);
    setMeasuring(false);
    setJustSaved(true);
  };

  return (
    <section className="card member-detail">
      <button className="link back" onClick={onBack}>← {backLabel}</button>
      <div className="detail-head">
        <div>
          <h2>{m.name}</h2>
          <span className="mono muted">{m.id}</span>
        </div>
        <span className={`badge ${m.status.key}`}>{m.status.label}</span>
      </div>

      {justSaved && !editing && !measuring && <div className="alert success">Changes saved.</div>}
      {m.inactive && !editing && !measuring && (
        <div className="alert info">
          Inactive{m.inactiveSince ? ` since ${formatDate(m.inactiveSince)}` : ''}: this member has left the gym. To continue on the same ID ({m.id}), choose <b>Reactivate membership</b>.
        </div>
      )}

      {editing ? (
        <MemberEditForm member={member} members={members} onSave={save} onCancel={() => setEditing(false)} />
      ) : measuring ? (
        <MeasurementsForm member={member} onSave={save} onCancel={() => setMeasuring(false)} />
      ) : (
        <>
          {!readOnly && (m.status.key === 'expiring' || m.status.key === 'expired') && <ExpiryReminder key={`${m.id}-${m.expiryDate}`} member={m} gymName={gymName} />}

          <dl className="facts">
            <dt>Phone</dt><dd className="mono">{formatPhone(m.phone)}</dd>
            <dt>Email</dt>
            <dd>{m.email ? <a href={`mailto:${m.email}`} className="email-link">{m.email}</a> : '—'}</dd>
            <dt>Package</dt><dd>{m.gymPackage || '—'}</dd>
            <dt>Duration</dt><dd>{m.plan}</dd>
            <dt>Fee</dt><dd>{inr.format(m.fee)}</dd>
            <dt>Start date</dt><dd>{formatDate(m.startDate)}</dd>
            <dt>Expiry date</dt><dd>{formatDate(m.expiryDate)}</dd>
            <dt>Date of birth</dt>
            <dd>{m.dateOfBirth ? `${formatDate(m.dateOfBirth)}${age !== null ? ` (${age} years old)` : ''}` : '—'}</dd>
            <dt>Weight</dt><dd>{m.weightKg ? `${m.weightKg} kg` : '—'}</dd>
            <dt>Height</dt><dd>{m.heightCm ? `${m.heightCm} cm` : '—'}</dd>
            <dt>BMI</dt>
            <dd>
              {bmi !== null
                ? <><b>{bmi}</b> <span className={`badge bmi-${bmiGroup.key}`}>{bmiGroup.label}</span></>
                : '—'}
            </dd>
            <dt>WhatsApp messages</dt><dd>{m.whatsappConsent ? 'Agreed' : 'Not agreed'}</dd>
            {m.createdAt && <><dt>Registered on</dt><dd>{formatDate(String(m.createdAt).slice(0, 10))}</dd></>}
          </dl>

          {!readOnly && <div className="form-actions">
            <button className="primary" onClick={() => { setEditing(true); setJustSaved(false); }}>
              {m.inactive ? 'Reactivate membership' : 'Upgrade plan / Edit details'}
            </button>
            {!m.inactive && (
              <button className="secondary" onClick={() => { setMeasuring(true); setJustSaved(false); }}>
                Update weight &amp; height
              </button>
            )}
            <button className="secondary" onClick={() => onShowHistory(m.id)}>History</button>
            {!m.inactive && <button className="secondary" onClick={markInactive}>Mark inactive</button>}
            <button className="secondary danger-btn" onClick={confirmDelete}>Delete member</button>
          </div>}
        </>
      )}
    </section>
  );
}
