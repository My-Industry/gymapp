// The website's colours (src/styles.css).
export const colors = {
  bg: '#f5f6f8',
  card: '#ffffff',
  text: '#1c1f24',
  muted: '#6b7280',
  border: '#e3e6ea',
  accent: '#e8542c',
  accentSoft: '#fdeee9',
  good: '#1f8a4c',
  goodBg: '#e8f6ee',
  warn: '#a86400',
  warnBg: '#fff4e0',
  bad: '#c62828',
  badBg: '#fdecec',
  neutralBg: '#e9ebef',
  whatsapp: '#25d366',
};

/** [background, text] for member statuses, BMI groups and monthly-record tags. */
export const badgeColors = {
  active: [colors.goodBg, colors.good],
  expiring: [colors.warnBg, colors.warn],
  expired: [colors.badBg, colors.bad],
  under: [colors.warnBg, colors.warn],
  normal: [colors.goodBg, colors.good],
  over: [colors.warnBg, colors.warn],
  obese: [colors.badBg, colors.bad],
  new: [colors.goodBg, colors.good],
  renewed: ['#e6f0fd', '#1f5fbf'],
  upgraded: ['#f1e8fb', '#6b32b0'],
  existing: [colors.neutralBg, colors.muted],
  left: [colors.badBg, colors.bad],
  inactive: [colors.neutralBg, colors.muted],
  soon: [colors.accentSoft, colors.accent],
};
