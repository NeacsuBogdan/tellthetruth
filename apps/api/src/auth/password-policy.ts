const COMMON_WEAK_PASSWORDS = new Set<string>([
  'password',
  'password123',
  'password1',
  '1234567890',
  '123456789',
  'qwerty123',
  'qwertyuiop',
  'admin123456',
  'welcome123',
  'letmein123',
  'iloveyou123',
  '1111111111',
  '0000000000',
]);

export const isWeakPassword = (password: string): boolean => {
  const normalized = password.trim().toLowerCase();
  return COMMON_WEAK_PASSWORDS.has(normalized);
};
