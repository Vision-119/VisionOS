// Password policy, shared by the first-login form (live checklist) and the server action.

export type PasswordRule = { id: string; label: string; ok: boolean };

export function checkPassword(password: string, confirm: string, email: string): PasswordRule[] {
  const id = email.split("@")[0].toLowerCase();
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);
  return [
    { id: "length", label: "8자 이상", ok: password.length >= 8 },
    { id: "kinds", label: "영문 · 숫자 · 특수문자 중 3가지", ok: hasLetter && hasDigit && hasSpecial },
    { id: "notId", label: "아이디와 다름", ok: password.length > 0 && !(id && password.toLowerCase().includes(id)) },
    { id: "match", label: "두 칸이 같음", ok: password.length > 0 && password === confirm },
  ];
}
