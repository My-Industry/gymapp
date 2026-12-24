// The Details and Body stats cards of the wide member card. Both are edited in place.
import { useState } from 'react';
import {
  ageFromDob, bmiCategory, calculateBmi, findByPhone, formatDate, formatPhone, normalizeEmail, normalizePhone, parseBodyDetails, todayISO,
  HEIGHT_RANGE, WEIGHT_RANGE,
} from '../lib/members.js';
import { cmToFeetText, feetToCm } from './BodyStatsFields.jsx';

const Pencil = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </svg>
);

const Head = ({ title, onEdit }) => (
  <div className="mw-card-head">
    <h3>{title}</h3>
    {onEdit && <button type="button" className="mw-edit" onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`} title="Edit"><Pencil /></button>}
  </div>
);

/** The editing state shared by both cards: `values` is null while the card is only showing. */
function useInlineForm(onSave) {
  const [values, setValues] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return {
    values,
    error,
    busy,
    open: (start) => { setValues(start); setError(''); },
    close: () => setValues(null),
    set: (field) => (e) => { const { value } = e.target; setValues((v) => ({ ...v, [field]: value })); setError(''); },
    async save(changes, problem) {
      if (problem) { setError(problem); return; }
      setBusy(true);
      try {
        await onSave(changes);
        setValues(null);
      } catch (err) {
        setError(err.message || "Couldn't save. Please try again.");
      }
      setBusy(false);
    },
  };
}

const Buttons = ({ form }) => (
  <>
    {form.error && <div className="alert error" role="alert">{form.error}</div>}
    <div className="mw-form-actions">
      <button type="submit" className="mw-save" disabled={form.busy}>{form.busy ? 'Saving…' : 'Save'}</button>
      <button type="button" className="mw-cancel" onClick={form.close} disabled={form.busy}>Cancel</button>
    </div>
  </>
);

export function DetailsCard({ member: m, members, readOnly, onSave }) {
  const form = useInlineForm(onSave);
  const editing = form.values || {}; // only the fields being typed in: { phone?, email?, dateOfBirth?, whatsappConsent? }
  // "+ Add" opens just its own row; the pencil opens them all. "Registered on" is never edited.
  const FIELDS = ['phone', 'email', 'dateOfBirth', 'whatsappConsent'];
  const start = (f) => {
    if (f === 'phone') return formatPhone(m.phone);
    if (f === 'whatsappConsent') return m.whatsappConsent ? 'yes' : 'no';
    return m[f] || '';
  };
  const edit = (...fields) => form.open({
    ...editing,
    ...Object.fromEntries(fields.map((f) => [f, editing[f] ?? start(f)])),
  });
  const age = (dob) => {
    const years = dob ? ageFromDob(dob, todayISO()) : null;
    return years === null ? '' : `${years} years old`;
  };
  const add = (field) => (readOnly ? '—' : <button type="button" className="mw-add" onClick={() => edit(field)}>+ Add</button>);

  const submit = (e) => {
    e.preventDefault();
    const changes = {};
    let problem = '';
    if ('phone' in editing) {
      changes.phone = normalizePhone(editing.phone);
      const taken = changes.phone && findByPhone(members.filter((x) => x.id !== m.id), changes.phone);
      if (!changes.phone) problem = 'Phone is not a valid 10-digit Indian mobile number';
      else if (taken) problem = `Phone already registered to ${taken.name} (${taken.id})`;
    }
    if ('email' in editing) {
      changes.email = normalizeEmail(editing.email);
      if (editing.email.trim() && !changes.email) problem = problem || 'Email is not a valid email address';
    }
    if ('whatsappConsent' in editing) changes.whatsappConsent = editing.whatsappConsent === 'yes';
    if ('dateOfBirth' in editing) {
      const body = parseBodyDetails({ dateOfBirth: editing.dateOfBirth });
      changes.dateOfBirth = body.dateOfBirth;
      problem = problem || body.errors[0];
    }
    form.save(changes, problem);
  };

  const rows = [
    ['Phone', 'phone' in editing
      ? <input type="tel" aria-label="Phone" value={editing.phone} onChange={form.set('phone')} inputMode="tel" autoComplete="off" autoFocus />
      : formatPhone(m.phone)],
    ['Email address', 'email' in editing
      ? <input type="email" aria-label="Email address" value={editing.email} onChange={form.set('email')} placeholder="name@example.com" autoComplete="off" autoFocus={!('phone' in editing)} />
      : m.email ? <a href={`mailto:${m.email}`} className="email-link">{m.email}</a> : add('email')],
    ['Date of birth', 'dateOfBirth' in editing
      ? (
        <span className="mw-dob">
          <input type="date" aria-label="Date of birth" value={editing.dateOfBirth} onChange={form.set('dateOfBirth')} max={todayISO()} autoFocus={!('email' in editing)} />
          {age(editing.dateOfBirth) && <span className="mw-age">{age(editing.dateOfBirth).replace(' years old', '')} <span className="mw-long">years old</span><span className="mw-short">yrs</span></span>}
        </span>
      )
      : m.dateOfBirth ? <>{formatDate(m.dateOfBirth)} <span className="mw-age">{age(m.dateOfBirth)}</span></> : add('dateOfBirth')],
    ['WhatsApp messages', 'whatsappConsent' in editing
      ? (
        <select aria-label="WhatsApp messages" value={editing.whatsappConsent} onChange={form.set('whatsappConsent')}>
          <option value="yes">Agreed</option>
          <option value="no">Not agreed</option>
        </select>
      )
      : m.whatsappConsent ? 'Agreed' : 'Not agreed'],
    m.createdAt && ['Registered on', formatDate(String(m.createdAt).slice(0, 10))],
  ].filter(Boolean);

  const allOpen = FIELDS.every((f) => f in editing);
  return (
    <div className="mw-card">
      <Head title="Details" onEdit={!readOnly && !allOpen ? () => edit(...FIELDS) : null} />
      <form onSubmit={submit} noValidate>
        <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        {form.values && <div className="mw-form mw-under"><Buttons form={form} /></div>}
      </form>
    </div>
  );
}

export function BodyStatsCard({ member: m, readOnly, onSave }) {
  const form = useInlineForm(onSave);
  const canEdit = !readOnly && !m.inactive;
  const [unit, setUnit] = useState('cm'); // how the height is being typed: 'cm' | 'ft'
  const [feetText, setFeetText] = useState('');
  const edit = () => {
    setUnit('cm');
    form.open({ weightKg: String(m.weightKg ?? ''), heightCm: String(m.heightCm ?? '') });
  };
  // Height is always stored in cm. Something unreadable is passed on as typed, so the height check reports it.
  const changeFeet = (e) => {
    const text = e.target.value;
    setFeetText(text);
    const parsed = text.trim() ? feetToCm(text) : null;
    form.set('heightCm')({ target: { value: parsed ? String(parsed.cm) : text.trim() } });
  };
  const switchUnit = (next) => {
    if (next === unit) return;
    if (next === 'ft') setFeetText(cmToFeetText(form.values.heightCm));
    setUnit(next);
  };
  const feet = unit === 'ft' && feetText.trim() ? feetToCm(feetText) : null;
  const shown = form.values ? parseBodyDetails(form.values) : m;
  const bmi = form.values && shown.errors.length ? null : calculateBmi(shown.weightKg, shown.heightCm);
  const group = bmiCategory(bmi);

  const submit = (e) => {
    e.preventDefault();
    const empty = shown.weightKg === null && shown.heightCm === null;
    form.save(
      { weightKg: shown.weightKg, heightCm: shown.heightCm },
      shown.errors[0] || (empty ? 'Enter a weight or a height.' : ''),
    );
  };

  const box = (field, label, placeholder, value, onChange, first) => (
    <input aria-label={label} value={value ?? form.values[field]} onChange={onChange || form.set(field)} inputMode="decimal" placeholder={placeholder} autoComplete="off" autoFocus={first} />
  );
  const stats = (
    <div className="mw-stats">
      <div>
        <span>Weight</span>
        {form.values
          ? <span className="mw-unit">{box('weightKg', 'Weight in kg', `${WEIGHT_RANGE.min}–${WEIGHT_RANGE.max}`, undefined, undefined, true)}kg</span>
          : <strong>{m.weightKg || '–'} <small>kg</small></strong>}
      </div>
      <div>
        <span>Height</span>
        {form.values ? (
          <>
            <span className="mw-unit">
              {unit === 'cm'
                ? box('heightCm', 'Height in cm', `${HEIGHT_RANGE.min}–${HEIGHT_RANGE.max}`)
                : box('heightCm', 'Height in feet and inches', 'e.g. 5.9', feetText, changeFeet)}
              {unit}
            </span>
            <span className="mw-units" role="group" aria-label="Height unit">
              {['cm', 'ft'].map((u) => <button key={u} type="button" aria-pressed={unit === u} onClick={() => switchUnit(u)}>{u}</button>)}
            </span>
            {feet && <small className="mw-converted">{feet.feet} ft {feet.inches} in = {feet.cm} cm</small>}
          </>
        ) : <strong>{m.heightCm || '–'} <small>cm</small></strong>}
      </div>
      <div>
        <span>BMI</span>
        <strong>{bmi ?? '–'}</strong>
        {group && <span className={`badge bmi-${group.key}`}>{group.label}</span>}
      </div>
    </div>
  );

  return (
    <div className="mw-card">
      <Head title="Body stats" onEdit={canEdit && !form.values ? edit : null} />
      {form.values ? (
        <form className="mw-form" onSubmit={submit} noValidate>
          {stats}
          <p className="mw-note">Saved in this month's record, so History shows how it changes.</p>
          <Buttons form={form} />
        </form>
      ) : (
        <>
          {stats}
          {canEdit && !m.weightKg && !m.heightCm && <button type="button" className="mw-measure" onClick={edit}>Add weight and height</button>}
        </>
      )}
    </div>
  );
}
