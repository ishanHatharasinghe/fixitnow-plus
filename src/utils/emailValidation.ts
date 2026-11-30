export interface EmailValidationResult {
  valid: boolean;
  message: string;
  suggestion?: string;
}

// Trims an email address and converts it to lowercase.
export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

// Checks email format and suggests a correction for common domain typos.
export const validateEmail = (email: string): EmailValidationResult => {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return { valid: false, message: "Email is required" };
  }

  if (normalized.length > 254) {
    return { valid: false, message: "Email is too long" };
  }

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.indexOf("@")) {
    return { valid: false, message: "Enter a valid email address" };
  }

  const localPart = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(localPart)
  ) {
    return { valid: false, message: "Enter a valid email address" };
  }

  if (
    !domain ||
    domain.length > 253 ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..")
  ) {
    return { valid: false, message: "Enter a valid email domain" };
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return { valid: false, message: "Email must include a domain such as gmail.com" };
  }

  if (labels.some((label) =>
    !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/i.test(label)
  )) {
    return { valid: false, message: "Enter a valid email domain" };
  }

  const tld = labels[labels.length - 1];
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i.test(tld)) {
    return { valid: false, message: "Enter a valid email extension" };
  }

  const suggestions: Record<string, string> = {
    "gmai.com": "gmail.com",
    "gmial.com": "gmail.com",
    "gmail.con": "gmail.com",
    "gmail.coom": "gmail.com",
    "yahoo.con": "yahoo.com",
    "yaho.com": "yahoo.com",
    "yhoo.com": "yahoo.com",
    "hotmal.com": "hotmail.com",
    "hotmai.com": "hotmail.com",
    "hotmail.con": "hotmail.com",
    "outlok.com": "outlook.com",
    "outlook.con": "outlook.com",
  };

  const suggestedDomain = suggestions[domain];
  if (suggestedDomain) {
    return {
      valid: true,
      message: "",
      suggestion: `${localPart}@${suggestedDomain}`,
    };
  }

  return { valid: true, message: "" };
};
