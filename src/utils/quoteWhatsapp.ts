export const WHATSAPP_QUOTE_NUMBER = '919328588073';
export const WHATSAPP_DISPLAY_NUMBER = '+91 93285 88073';

export interface QuoteRequestInput {
  fullName: string;
  storeName: string;
  phone: string;
  monthlyOrders: string;
  goal: string;
  notes?: string;
}

export interface QuoteValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof QuoteRequestInput, string>>;
}

export function validateQuoteRequest(input: QuoteRequestInput): QuoteValidationResult {
  const errors: Partial<Record<keyof QuoteRequestInput, string>> = {};
  const name = input.fullName.trim();
  const store = input.storeName.trim();
  const digits = input.phone.replace(/\D/g, '');

  if (name.length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }
  if (store.length < 2) {
    errors.storeName = 'Please enter your Meesho store or business name.';
  }
  if (digits.length < 10 || digits.length > 13) {
    errors.phone = 'Please enter a valid 10-digit WhatsApp or mobile number.';
  }
  if (!input.monthlyOrders.trim()) {
    errors.monthlyOrders = 'Please select your monthly order volume.';
  }
  if (!input.goal.trim()) {
    errors.goal = 'Please choose what you need help with.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildWhatsappQuoteUrl(input: QuoteRequestInput): string {
  const lines = [
    'Hello MeeshoLedger Team, I would like to request a CRM quote:',
    `Name: ${input.fullName.trim()}`,
    `Store Name: ${input.storeName.trim()}`,
    `Phone / WhatsApp: ${input.phone.trim()}`,
    `Monthly Orders: ${input.monthlyOrders.trim()}`,
    `Requirement: ${input.goal.trim()}`,
  ];

  const extra = input.notes?.trim();
  if (extra) {
    lines.push(`Notes: ${extra}`);
  }

  const encodedText = encodeURIComponent(lines.join('\n'));
  return `https://wa.me/${WHATSAPP_QUOTE_NUMBER}?text=${encodedText}`;
}
