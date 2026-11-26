/** A readable name from a sign-in email: "jane.doe@contoso.com" becomes "Jane Doe". */
export function displayName(emailOrName: string | null | undefined) {
  const value = (emailOrName ?? '').trim();
  if (!value) return 'You';
  const local = value.includes('@') ? value.slice(0, value.indexOf('@')) : value;
  const words = local.split(/[._\-\s]+/).filter(Boolean);
  if (words.length === 0) return value;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

/** "Jane Doe" to "JD", "Airport desk" to "AD", "operations" to "OP". */
export function initials(name: string | null | undefined) {
  const words = (name ?? '').replace(/@.*/, '').split(/[._\-\s]+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
