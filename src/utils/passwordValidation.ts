export const passwordRequirements = [
  { label: "At least 8 characters", test: (password: string) => password.length >= 8 },
  { label: "At least one uppercase letter", test: (password: string) => /[A-Z]/.test(password) },
  { label: "At least one lowercase letter", test: (password: string) => /[a-z]/.test(password) },
  { label: "At least one number", test: (password: string) => /\d/.test(password) },
  { label: "At least one symbol", test: (password: string) => /[^A-Za-z0-9\s]/.test(password) },
];

export const getPasswordValidationError = (password: string): string | null => {
  const unmetRequirement = passwordRequirements.find(({ test }) => !test(password));
  return unmetRequirement?.label ?? null;
};
