// Shape check only, so the form can flag typos before Supabase is called. Supabase still decides what it accepts.
export function isEmail(email: string): boolean {
  const e = email.trim();
  const parts = e.split("@");
  if (parts.length !== 2 || parts[0] === "") return false;
  const domain = parts[1];
  return !/\s/.test(e) && domain.includes(".") && !domain.startsWith(".") && !domain.endsWith(".");
}
