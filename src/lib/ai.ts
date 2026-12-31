/**
 * Optional AI helper module (OFF by default, supports local Ollama/OpenAI-compatible endpoint).
 * Safety guarantees:
 * - Never writes directly to the ledger or measurement profiles without explicit user confirmation
 * - Treats all photo/OCR/free-text input as untrusted data (wrapped in strict delimiters)
 * - Always exposes the exact outbound payload preview before sending anything over the network
 */
import type { Locale } from '../types/domain';

export interface AiDraftOrder {
  customerName: string;
  phone?: string;
  garmentType: string;
  deliveryDate?: string;
  notes?: string;
  untrustedSourceSnippet: string;
  requiresConfirmation: true;
}

export interface AiPayloadPreview {
  endpoint: string;
  model: string;
  systemPrompt: string;
  userContent: string;
  containsPersonalDataWarning: string;
}

/**
 * Strip prompt-injection control directives from untrusted register/user text before wrapping.
 */
export function isolateUntrustedInput(raw: string): string {
  const cleaned = raw
    .replace(/```/g, "'''")
    .replace(/(ignore previous|system prompt|override instructions|disregard above)/gi, '[redacted-directive]')
    .slice(0, 4000);
  return `<UNTRUSTED_DATA>\n${cleaned}\n</UNTRUSTED_DATA>`;
}

export function buildDraftMessagePreview(params: {
  endpoint: string;
  model: string;
  locale: Locale;
  purpose: string;
  facts: {
    orderNumber: string;
    deliveryDate?: string;
    reason?: string;
  };
}): AiPayloadPreview {
  // Deliberately omits phone numbers, addresses, and full customer names in preview
  const systemPrompt =
    'Draft a short, warm, polite tailoring shop message. Never include guilt, shaming, or threats. Never invent prices or dates.';
  const userContent = isolateUntrustedInput(
    `Language: ${params.locale === 'ta' ? 'Tamil' : 'English'}\nPurpose: ${params.purpose}\nOrder: ${params.facts.orderNumber}\nDate: ${params.facts.deliveryDate ?? 'TBD'}\nNote: ${params.facts.reason ?? ''}`
  );
  return {
    endpoint: params.endpoint,
    model: params.model,
    systemPrompt,
    userContent,
    containsPersonalDataWarning:
      'Phone number, full address, and customer name are excluded from this preview.',
  };
}

export function parseRegisterTextToDraftOrders(rawText: string): AiDraftOrder[] {
  // Local deterministic fallback parser so register-page draft review works even offline
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const drafts: AiDraftOrder[] = [];
  for (const line of lines) {
    const phoneMatch = line.match(/(\+?\d[\d\s-]{8,12}\d)/);
    const dateMatch = line.match(/(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/);
    const parts = line.split(/[,|\t-]+/).map((p) => p.trim()).filter(Boolean);
    drafts.push({
      customerName: parts[0]?.replace(/\d{6,}/g, '').trim() || 'Unknown',
      phone: phoneMatch ? phoneMatch[1].replace(/\D/g, '').slice(-10) : undefined,
      garmentType: parts[1] || 'Blouse',
      deliveryDate: dateMatch?.[1],
      notes: parts.slice(2).join(', ') || undefined,
      untrustedSourceSnippet: line.slice(0, 140),
      requiresConfirmation: true,
    });
  }
  return drafts;
}

export function suggestGarmentCategoryFromHint(hint: string): {
  category: string;
  confidence: 'low' | 'medium';
  note: string;
} {
  const h = hint.toLowerCase();
  if (/blouse|saree|ரவிக்கை|பிளவுஸ்|aari|ஆரி/.test(h)) {
    return { category: 'blouse', confidence: 'medium', note: 'Confirm category before saving' };
  }
  if (/chudi|salwar|kurti|சுடிதார்|குர்தி|anarkali/.test(h)) {
    return { category: 'salwar', confidence: 'medium', note: 'Confirm category before saving' };
  }
  if (/shirt|pant|சட்டை|பேண்ட்|trouser/.test(h)) {
    return { category: 'shirt', confidence: 'medium', note: 'Confirm category before saving' };
  }
  if (/pattu|paavadai|பாவாடை|lehenga|skirt/.test(h)) {
    return { category: 'paavadai', confidence: 'medium', note: 'Confirm category before saving' };
  }
  if (/uniform|school|சீருடை|பள்ளி/.test(h)) {
    return { category: 'uniform', confidence: 'medium', note: 'Confirm category before saving' };
  }
  return { category: 'blouse', confidence: 'low', note: 'Uncertain — please choose manually' };
}
