import { useEffect, useState } from 'react';
import {
  formatDate, memberStatus, todayISO,
} from '../lib/members.js';
import MemberEditForm from './MemberEditForm.jsx';
import MeasurementsForm from './MeasurementsForm.jsx';
import MemberCardWide from './MemberCardWide.jsx';
import MemberCardPhone from './MemberCardPhone.jsx';
import { useWideScreen } from '../lib/useWideScreen.js';
import { loadPhoto, savePhoto } from '../lib/storage.js';
import { photoUri } from '../lib/photo.js';
import { resizePhoto } from '../lib/resizePhoto.js';

// One member's detail card, opened from the Members page or from Monthly records.
export default function MemberDetail({ member, members, backLabel, onBack, onDelete, onUpdate, onShowHistory, gymName, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const [measuring, setMeasuring] = useState(false); // the quick "update weight & height" form
  const [justSaved, setJustSaved] = useState(false);

  const wide = useWideScreen();
  // The photograph is read from the sheet's "Photos" tab when the card opens.
  const [photo, setPhoto] = useState(null); // { id, url }
  const [photoState, setPhotoState] = useState({ saving: false, error: '' });
  useEffect(() => {
    let current = true;
    setPhotoState({ saving: false, error: '' });
    loadPhoto(member.id)
      .then((d) => { if (current) setPhoto({ id: member.id, url: photoUri(d.photo) }); })
      .catch((err) => { if (current) setPhotoState({ saving: false, error: `Couldn't load the photo: ${err.message}` }); });
    return () => { current = false; };
  }, [member.id]);

  const changePhoto = async (file) => {
    setPhotoState({ saving: true, error: '' });
    try {
      const data = await resizePhoto(file);
      await savePhoto(member.id, data);
      setPhoto({ id: member.id, url: photoUri(data) });
      setPhotoState({ saving: false, error: '' });
    } catch (err) {
      setPhotoState({ saving: false, error: `Couldn't save the photo: ${err.message}` });
    }
  };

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
      {photoState.saving && <div className="alert info">Saving the photo…</div>}
      {photoState.error && <div className="alert error">{photoState.error}</div>}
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
        onPhoto={(file) => { if (!photoState.saving) changePhoto(file); }}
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
