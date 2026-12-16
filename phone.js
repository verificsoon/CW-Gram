// CW-Gram numbers are internal identifiers, not public telephone numbers.
function parseCwNumber(value) {
  if (typeof value !== 'string') return null;
  const match = /^\+888(?: (\d{2})-(\d{3})|(\d{5}))$/.exec(value.trim());
  if (!match) return null;
  const suffix = match[3] || match[1] + match[2];
  return { norm: '+888' + suffix, display: '+888 ' + suffix.slice(0, 2) + '-' + suffix.slice(2) };
}
module.exports = { parseCwNumber };
