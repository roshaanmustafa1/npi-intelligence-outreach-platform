import { parsePhoneNumberFromString } from "libphonenumber-js"

export interface NormalizedPhoneResult {
  rawNumber: string
  normalizedE164: string | null
  isValid: boolean
  nationalFormatted: string | null
}

/**
 * Normalizes a raw phone string using US defaults without assuming WhatsApp or marketing consent.
 */
export function normalizePhoneNumber(raw: string | null | undefined): NormalizedPhoneResult | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const digits = trimmed.replace(/\D/g, "")
  if (digits.length < 7) {
    return {
      rawNumber: trimmed,
      normalizedE164: null,
      isValid: false,
      nationalFormatted: null,
    }
  }

  const parsed = parsePhoneNumberFromString(trimmed, "US")
  if (parsed && parsed.isValid()) {
    return {
      rawNumber: trimmed,
      normalizedE164: parsed.number,
      isValid: true,
      nationalFormatted: parsed.formatNational(),
    }
  }

  // Fallback for 10-digit US numbers that fail strict area-code checks
  if (digits.length === 10) {
    return {
      rawNumber: trimmed,
      normalizedE164: `+1${digits}`,
      isValid: false,
      nationalFormatted: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`,
    }
  }

  return {
    rawNumber: trimmed,
    normalizedE164: null,
    isValid: false,
    nationalFormatted: null,
  }
}
