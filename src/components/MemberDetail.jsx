import { useEffect, useState } from 'react';
import {
  formatDate, memberStatus, todayISO,
} from '../lib/members.js';
import MemberEditForm from './MemberEditForm.jsx';
import MeasurementsForm from './MeasurementsForm.jsx';
import MemberCardWide from './MemberCardWide.jsx';
import MemberCardPhone from './MemberCardPhone.jsx';
import { useWideScreen } from '../lib/useWideScreen.js';

// One member's detail card, opened from the Members page or from Monthly records.
export default function MemberDetail({ member, members, backLabel, onBack, onDelete, onUpdate, onShowHistory, gymName, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const [measuring, setMeasuring] = useState(false); // the quick "update weight & height" form
  const [justSaved, setJustSaved] = useState(false);

  const wide = useWideScreen();
  // A picked photograph is only shown: it lives in this browser's memory and is gone once the card is closed.
  const [photo, setPhoto] = useState(null); // { id, url }
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const today = todayISO();
  const m = { ...member, status: memberStatus(member, today) };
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

  const notices = (
    <>
      {justSaved && !editing && !measuring && <div className="alert success">Changes saved.</div>}
      {m.inactive && !editing && !measuring && (
        <div className="alert info">
          Inactive{m.inactiveSince ? ` since ${formatDate(m.inactiveSince)}` : ''}: this member has left the gym. To continue on the same ID ({m.id}), choose <b>Reactivate membership</b>.
        </div>
      )}
    </>
  );

  if (!editing && !measuring) {
    const Card = wide ? MemberCardWide : MemberCardPhone;
    return (
      <Card
        member={m} members={members} gymName={gymName} readOnly={readOnly} backLabel={backLabel} notices={notices} onBack={onBack}
        photoUrl={photo?.id === m.id ? photo.url : ''}
        onPhoto={(file) => setPhoto({ id: m.id, url: URL.createObjectURL(file) })}
        onEdit={() => { setEditing(true); setJustSaved(false); }}
        onMeasure={() => { setMeasuring(true); setJustSaved(false); }}
        onHistory={() => onShowHistory(m.id)} onMarkInactive={markInactive} onDelete={confirmDelete}
        onSaveFields={(changes) => save({ ...member, ...changes })}
      />
    );
  }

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

      {editing
        ? <MemberEditForm member={member} members={members} onSave={save} onCancel={() => setEditing(false)} />
        : <MeasurementsForm member={member} onSave={save} onCancel={() => setMeasuring(false)} />}
    </section>
  );
}
