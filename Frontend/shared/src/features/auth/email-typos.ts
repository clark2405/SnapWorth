/**
 * Catching the email typos that would send a sign-up's code (or a reset link) nowhere:
 * `name@gmail.con`, `name@gmial.com`, `name@yahoo.co`. Only common, unambiguous slips are fixed;
 * anything else is left as typed.
 */

/** Ends that are almost certainly a mistyped `.com` (none of them is a real domain ending). */
const comTypos = new Set(['con', 'cmo', 'cpm', 'vom', 'xom', 'comm', 'coom', 'cim', 'ocm']);

/** Mistyped names of the email services most people here use. */
const providerTypos: Readonly<Record<string, string>> = {
  gmial: 'gmail',
  gmai: 'gmail',
  gmal: 'gmail',
  gmaill: 'gmail',
  gnail: 'gmail',
  gamil: 'gmail',
  gmail1: 'gmail',
  yaho: 'yahoo',
  yahooo: 'yahoo',
  yhoo: 'yahoo',
  hotmial: 'hotmail',
  hotmal: 'hotmail',
  hotmai: 'hotmail',
  outlok: 'outlook',
  outloo: 'outlook',
  iclod: 'icloud',
  icoud: 'icloud',
  icould: 'icloud',
};

/** The big services, whose addresses only ever end in `.com`. */
const comOnly = new Set(['gmail', 'yahoo', 'hotmail', 'outlook', 'icloud']);

/** A plain shape check: something, an @, a name, a dot, an ending of two or more letters. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value.trim());
}

/**
 * The address as it was most likely meant, when it has a known typo; null when it looks right
 * (or isn't something this can fix).
 */
export function suggestEmailFix(value: string): string | null {
  const email = value.trim();
  const at = email.lastIndexOf('@');
  if (at <= 0) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  const parts = domain.split('.');
  if (parts.length < 2 || parts.some((part) => part === '')) return null;

  const name = providerTypos[parts[0]!] ?? parts[0]!;
  let ending = parts.slice(1).join('.');
  if (comTypos.has(ending)) ending = 'com';
  // gmail.co, yahoo.cm…: the big services only use .com.
  if (comOnly.has(name) && parts.length === 2 && ending !== 'com') ending = 'com';

  const fixed = `${name}.${ending}`;
  return fixed === domain ? null : `${local}@${fixed}`;
}
