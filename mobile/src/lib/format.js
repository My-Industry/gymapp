// Phone-only helpers. Business rules belong in ../../../src/lib, shared with the website.

/** 150000 -> "₹1,50,000" (Indian grouping, no decimals). */
export function rupees(value) {
  const n = Math.round(Number(value) || 0);
  const digits = String(Math.abs(n));
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${n < 0 ? '-' : ''}₹${rest ? `${rest},` : ''}${last3}`;
}

// Height typed in feet and inches: "5.9", "5'9" and "5 9" all mean 5 ft 9 in. Stored in cm.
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
