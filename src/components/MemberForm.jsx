import { useMemo, useRef, useState } from 'react';
import BodyStatsFields from './BodyStatsFields.jsx';
import {
  PLAN_NAMES, PACKAGES, PACKAGE_NAMES, DEFAULT_PACKAGE, suggestedFee, planFromFee, createMember, normalizeEmail, normalizePhone,
  formatPhone, findByPhone, findReturningMember, reactivatedMember, validateMember, calculateExpiry, formatDate, isValidISODate, todayISO,
} from '../lib/members.js';

const emptyForm = () => ({
  name: '',
  phone: '',
  email: '',
  gymPackage: DEFAULT_PACKAGE,
  plan: 'Monthly',
  fee: String(suggestedFee(DEFAULT_PACKAGE, 'Monthly')),
  startDate: todayISO(),
  dateOfBirth: '',
  weightKg: '',
  heightCm: '',
  whatsappConsent: false,
});

const inr = new Intl.NumberFormat('en-IN');

export default function MemberForm({ members, onAdd, onReactivate, onHome }) {
  const nameRef = useRef(null);
  const [form, setForm] = useState(emptyForm);
  const [feeEdited, setFeeEdited] = useState(false); // once typed by hand, stop auto-filling
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(null);
  const [returning, setReturning] = useState(null); // { member, details }: an inactive student who looks like this person

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (field === 'fee') setFeeEdited(true);
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === 'fee') {
        // The amount decides the duration: ₹1,000 on a ₹500/month package = 2 months.
        next.plan = planFromFee(next.gymPackage, value, f.plan);
      } else if (field === 'gymPackage' || field === 'plan') {
        if (!feeEdited) next.fee = String(suggestedFee(next.gymPackage, next.plan) ?? '');
        else if (field === 'gymPackage') next.plan = planFromFee(next.gymPackage, next.fee, next.plan);
      }
      return next;
    });
    setErrors([]);
    setSaved(null);
  };

  const standardFee = suggestedFee(form.gymPackage, form.plan);

  const cleanEmail = normalizeEmail(form.email);
  const cleanPhone = normalizePhone(form.phone);
  const sameNumber = cleanPhone ? findByPhone(members, cleanPhone) : null;
  const duplicate = sameNumber && !sameNumber.inactive ? sameNumber : null; // an inactive student with this number is offered a Reactivate instead
  const expiry = useMemo(
    () => (isValidISODate(form.startDate) ? calculateExpiry(form.startDate, form.plan) : null),
    [form.startDate, form.plan],
  );

  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    // Someone who left and is back: don't make a second record, offer to reactivate the old one.
    const back = findReturningMember(members, form);
    if (back) {
      const checked = validateMember(form, members.filter((m) => m.id !== back.id));
      if (checked.errors.length) { setErrors(checked.errors); return; }
      setReturning({ member: back, details: checked.member });
      return;
    }
    const result = createMember(form, members);
    if (result.errors.length) {
      setErrors(result.errors);
      return;
    }
    setBusy(true);
    try {
      // onAdd saves to the Google Sheet and returns the member as stored there.
      const stored = await onAdd(result.member);
      setSaved(stored || result.member);
      setForm(emptyForm());
      setFeeEdited(false);
    } catch (err) {
      setErrors([err.message || "Couldn't save the member. Please try again."]);
    } finally {
      setBusy(false);
    }
  };

  // "Add new member": close the popup and leave a blank form ready (it was already reset on save).
  const addAnother = () => {
    setSaved(null);
    window.scrollTo({ top: 0 });
    setTimeout(() => nameRef.current?.focus(), 0);
  };

  const reactivate = async () => {
    const { member, details } = returning;
    setBusy(true);
    try {
      const updated = reactivatedMember(member, details);
      await onReactivate(updated);
      setReturning(null);
      setSaved({ ...updated, reactivated: true });
      setForm(emptyForm());
      setFeeEdited(false);
    } catch (err) {
      setReturning(null);
      setErrors([err.message || "Couldn't reactivate the member. Please try again."]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card narrow">
      <h2>Register a member</h2>

      {returning && (
        <div className="modal-backdrop">
          <div className="modal success-modal" role="dialog" aria-modal="true" aria-labelledby="returning-title">
            <h2 id="returning-title">Reactivate existing record?</h2>
            <p className="muted">
              <strong>{returning.member.name}</strong> ({returning.member.id}) is already in your records and was
              deactivated {returning.member.inactiveSince ? <>on <strong>{formatDate(returning.member.inactiveSince)}</strong></> : '(date not recorded)'}.
            </p>
            <p className="muted">
              Reactivate this record to continue on <strong>{returning.member.id}</strong> with the new plan, {returning.details.gymPackage},{' '}
              {returning.details.plan}, starting {formatDate(returning.details.startDate)}. Their history is kept.
            </p>
            <div className="success-actions">
              <button type="button" className="secondary" onClick={() => setReturning(null)} disabled={busy}>Cancel</button>
              <button type="button" className="primary" onClick={reactivate} disabled={busy} autoFocus>
                {busy ? 'Saving…' : `Reactivate ${returning.member.id}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {saved && (
        <div className="modal-backdrop">
          <div className="modal success-modal" role="dialog" aria-modal="true" aria-labelledby="member-added-title">
            <div className="success-check" aria-hidden>✓</div>
            <h2 id="member-added-title">{saved.reactivated ? 'Member reactivated' : 'Member added'}</h2>
            <p className="muted">
              <strong>{saved.name}</strong> {saved.reactivated ? 'continues as' : 'registered as'} <strong>{saved.id}</strong>. Membership runs until{' '}
              {formatDate(saved.expiryDate)}.
            </p>
            <div className="success-actions">
              <button type="button" className="secondary" onClick={onHome}>Home</button>
              <button type="button" className="primary" onClick={addAnother} autoFocus>Add new member</button>
            </div>
          </div>
        </div>
      )}
      {errors.length > 0 && (
        <div className="alert error">
          <ul>{errors.map((err) => <li key={err}>{err}</li>)}</ul>
        </div>
      )}

      <form onSubmit={submit} className="form" noValidate>
        <label>
          Name
          <input ref={nameRef} value={form.name} onChange={set('name')} placeholder="Full name" autoFocus />
        </label>

        <label>
          Phone
          <input value={form.phone} onChange={set('phone')} placeholder="98765 43210" inputMode="tel" />
          {form.phone && (
            <small className={duplicate ? 'hint bad' : cleanPhone ? 'hint good' : 'hint bad'}>
              {duplicate
                ? `Already registered to ${duplicate.name} (${duplicate.id})`
                : sameNumber ? `${sameNumber.name} (${sameNumber.id}) is inactive. You will be asked to reactivate them`
                : cleanPhone
                  ? `Will be saved as ${formatPhone(cleanPhone)}`
                  : 'Enter a 10-digit mobile number'}
            </small>
          )}
        </label>

        <label>
          Email <span className="hint muted">(optional)</span>
          <input
            type="email"
            value={form.email}
            onChange={set('email')}
            placeholder="name@example.com"
            inputMode="email"
            autoComplete="off"
          />
          {form.email.trim() && (
            <small className={cleanEmail ? 'hint good' : 'hint bad'}>
              {cleanEmail ? 'We will use this to contact the member' : 'Enter a valid email address'}
            </small>
          )}
        </label>

        <div className="row">
          <label>
            Package
            <select value={form.gymPackage} onChange={set('gymPackage')}>
              {PACKAGE_NAMES.map((p) => (
                <option key={p} value={p}>{p} — ₹{inr.format(PACKAGES[p])}/month</option>
              ))}
            </select>
          </label>
          <label>
            Duration
            <select value={form.plan} onChange={set('plan')}>
              {(PLAN_NAMES.includes(form.plan) ? PLAN_NAMES : [...PLAN_NAMES, form.plan])
                .map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </div>

        <label>
          Fee (₹)
          <input value={form.fee} onChange={set('fee')} placeholder="500" inputMode="decimal" />
          {standardFee && (
            <small className="hint muted">
              {feeEdited && Number(form.fee) !== standardFee
                ? `Standard fee is ₹${inr.format(standardFee)}; you changed it.`
                : `₹${inr.format(PACKAGES[form.gymPackage])} × ${standardFee / PACKAGES[form.gymPackage]} month${standardFee / PACKAGES[form.gymPackage] === 1 ? '' : 's'} (you can edit it)`}
            </small>
          )}
        </label>

        <div className="row">
          <label>
            Start date
            <input type="date" value={form.startDate} onChange={set('startDate')} />
          </label>
          <label>
            Expiry date
            <input value={expiry ? formatDate(expiry) : '—'} readOnly className="readonly" tabIndex={-1} />
          </label>
        </div>

        <BodyStatsFields form={form} set={set} />

        <label className="check">
          <input type="checkbox" checked={form.whatsappConsent} onChange={set('whatsappConsent')} />
          Member agrees to receive WhatsApp messages (renewal reminders, updates)
        </label>

        <button type="submit" className="primary" disabled={Boolean(duplicate) || busy}>
          {busy ? 'Saving…' : 'Register member'}
        </button>
      </form>
    </section>
  );
}
