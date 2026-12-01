// Kenyan mobile numbers, as M-Pesa wants them: 254 followed by nine digits that
// start with 7 or 1 (2547XXXXXXXX, 2541XXXXXXXX). Pure, so the checkout form and
// the server run the same rule; the server always runs it again.

/**
 * Turns what a person types ("0712 345 678", "+254712345678", "712345678") into
 * 2547XXXXXXXX, or null if it is not a Kenyan mobile number.
 */
export function normalizeKenyanPhone(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 30) return null;

  // Spaces, dashes, dots and brackets are formatting; anything else is not.
  const compact = input.trim().replace(/[\s\-.()]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;

  const digits = compact.replace(/^\+/, "");
  let national: string;
  if (digits.startsWith("254")) national = digits.slice(3);
  else if (digits.startsWith("0")) national = digits.slice(1);
  else national = digits;

  if (!/^[71]\d{8}$/.test(national)) return null;
  return `254${national}`;
}

/** "254712345678" as "0712 345 678", the way people write their own number. */
export function formatNationalPhone(phone: string): string {
  const national = phone.replace(/^254/, "");
  return `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`;
}

/** "254712345678" as "+254 ••• ••• 678": enough to recognise, not to reuse. */
export function maskPhone(phone: string): string {
  return `+254 \u2022\u2022\u2022 \u2022\u2022\u2022 ${phone.slice(-3)}`;
}
