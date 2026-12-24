import { useEffect, useState } from 'react';
import {
  ageFromDob, bmiCategory, calculateBmi, parseBodyDetails, todayISO, HEIGHT_RANGE, WEIGHT_RANGE,
} from '../lib/members.js';

// Height can be typed in feet and inches ("5.9", "5'9", "5 9" all mean 5 ft 9 in); it is stored in cm.
export function feetToCm(text) {
  const s = String(text).trim().toLowerCase()
    .replace(/\b(feet|foot|ft)\b/g, "'").replace(/\b(inches|inch|in)\b/g, '').replace(/\s+/g, ' ').trim();
  const m = s.match(/^(\d{1,2})\s*(?:[.'’]\s*(\d{1,2})?|\s(\d{1,2}))?\s*["”]?$/);
  if (!m) return null;
  const feet = Number(m[1]);
  const inches = Number(m[2] ?? m[3] ?? 0);
  if (inches > 11) return null;
  return { feet, inches, cm: Math.round((feet * 12 + inches) * 2.54 * 10) / 10 };
}

export function cmToFeetText(cm) {
  const total = Number(cm) / 2.54;
  if (!(total > 0)) return '';
  let feet = Math.floor(total / 12);
  let inches = Math.round(total - feet * 12);
  if (inches === 12) { feet += 1; inches = 0; }
  return `${feet}.${inches}`;
}

// Optional body details: date of birth, weight (kg) and height (cm or feet). With weight and height filled in,
// the BMI is worked out and shown straight away. Used by the Add member and Edit member forms.
export default function BodyStatsFields({ form, set }) {
  const [unit, setUnit] = useState('cm'); // 'cm' | 'ft'
  const [feetText, setFeetText] = useState('');
  const feet = unit === 'ft' && feetText.trim() ? feetToCm(feetText) : null;

  const changeFeet = (e) => {
    const text = e.target.value;
    setFeetText(text);
    const parsed = text.trim() ? feetToCm(text) : null;
    // An unreadable value is passed on as typed so the form's own height check reports it.
    set('heightCm')({ target: { type: 'text', value: parsed ? String(parsed.cm) : text.trim() } });
  };

  const switchUnit = (next) => {
    if (next === unit) return;
    if (next === 'ft') setFeetText(form.heightCm ? cmToFeetText(form.heightCm) : '');
    else if (feet) set('heightCm')({ target: { type: 'text', value: String(feet.cm) } });
    setUnit(next);
  };

  // The form resets after a save: clear the feet box with it.
  useEffect(() => { if (form.heightCm === '') setFeetText(''); }, [form.heightCm]);

  const body = parseBodyDetails(form);
  const bmi = body.errors.length === 0 ? calculateBmi(body.weightKg, body.heightCm) : null;
  const category = bmiCategory(bmi);
  const age = body.dateOfBirth ? ageFromDob(body.dateOfBirth) : null;

  return (
    <>
      <div className="row body-row">
        <label>
          Date of birth <span className="hint muted">(optional)</span>
          <input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} max={todayISO()} />
          {age !== null && <small className="hint muted">Age {age}</small>}
        </label>
        <label>
          Weight (kg) <span className="hint muted">(optional)</span>
          <input
            value={form.weightKg}
            onChange={set('weightKg')}
            inputMode="decimal"
            placeholder="e.g. 70"
            autoComplete="off"
          />
        </label>
        <label>
          Height <span className="hint muted">(optional)</span>
          <span className="height-input">
            {unit === 'cm' ? (
              <input
                value={form.heightCm}
                onChange={set('heightCm')}
                inputMode="decimal"
                placeholder="e.g. 170"
                autoComplete="off"
              />
            ) : (
              <input
                value={feetText}
                onChange={changeFeet}
                inputMode="decimal"
                placeholder="e.g. 5.9"
                autoComplete="off"
              />
            )}
            <select
              className="unit-select"
              value={unit}
              onChange={(e) => switchUnit(e.target.value)}
              aria-label="Height unit"
            >
              <option value="cm">cm</option>
              <option value="ft">ft</option>
            </select>
          </span>
          {feet && <small className="hint muted">{feet.feet} ft {feet.inches} in = {feet.cm} cm</small>}
        </label>
      </div>

      {body.errors.length > 0 && (
        <small className="hint bad">
          {body.errors[0]}
          {body.errors[0].startsWith('Height')
            ? (unit === 'ft' ? ' (type feet and inches, e.g. 5.9 for 5 ft 9 in)' : ' (type it in centimetres, e.g. 170)')
            : ''}
        </small>
      )}
      {bmi !== null && (
        <div className="bmi-preview" aria-live="polite">
          BMI <b>{bmi}</b> <span className={`badge bmi-${category.key}`}>{category.label}</span>
        </div>
      )}
      {!bmi && !body.errors.length && (form.weightKg || form.heightCm) && !(form.weightKg && form.heightCm) && (
        <small className="hint muted">
          Add both weight ({WEIGHT_RANGE.min}–{WEIGHT_RANGE.max} kg) and height ({HEIGHT_RANGE.min}–{HEIGHT_RANGE.max} cm) to see the BMI.
        </small>
      )}
    </>
  );
}
