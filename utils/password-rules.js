// New passwords (security audit 2026-12-02): 10 characters at least, with letters and
// numbers. Supabase checks the same rule on the server; older accounts still sign in.
export const PASSWORD_RULE = 'Password must be at least 10 characters, with letters and numbers.'
export const PASSWORD_HINT = 'At least 10 characters, letters and numbers'
export const passwordOk = (pw = '') => pw.length >= 10 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw)
