/**
 * Engine 02 (DSA & SE) — Overlapping Document Chunker & Context Sanitizer
 *
 * Splits long project specs, dispute exhibits, deliverables, and transcripts into
 * deterministic overlapping windows, redacts sensitive PII before indexing/LLM calls,
 * and neutralizes prompt-injection markers inside untrusted retrieved payloads.
 */

import crypto from 'node:crypto';

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

export function redactPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/(?:\+?\d[\s-]?){9,13}\d/g, '[REDACTED_PHONE]');
}

export function sanitizeUntrustedContext(text: string): string {
  return text
    .replace(/<\/?context[^>]*>/gi, '[TAG_ESCAPED]')
    .replace(/<\/?system[^>]*>/gi, '[TAG_ESCAPED]')
    .replace(/<\/?think>/gi, '')
    .trim();
}

export function wrapUntrustedContext(label: string, text: string): string {
  const safeBody = sanitizeUntrustedContext(redactPii(text));
  return `<context source="${label.replace(/"/g, "'")}">\n${safeBody}\n</context>`;
}

export function computeContentHash(content: string, metadataJson = '{}'): string {
  return crypto
    .createHash('sha256')
    .update(`${content}::${metadataJson}`, 'utf8')
    .digest('hex');
}

/**
 * Splits text into sentence/paragraph-aware chunks with overlap so context spans
 * across boundaries cleanly.
 */
export function chunkText(rawText: string, options: ChunkOptions = {}): string[] {
  const maxChars = Math.max(200, options.maxChars ?? 1100);
  const overlapChars = Math.min(Math.floor(maxChars / 2), Math.max(0, options.overlapChars ?? 160));

  const clean = rawText.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < clean.length) {
    let end = Math.min(clean.length, cursor + maxChars);

    if (end < clean.length) {
      const windowSlice = clean.slice(cursor, end);
      const newlineBreak = windowSlice.lastIndexOf('\n');
      const sentenceBreak = Math.max(
        windowSlice.lastIndexOf('. '),
        windowSlice.lastIndexOf('! '),
        windowSlice.lastIndexOf('? ')
      );
      const spaceBreak = windowSlice.lastIndexOf(' ');

      if (newlineBreak > maxChars * 0.55) {
        end = cursor + newlineBreak + 1;
      } else if (sentenceBreak > maxChars * 0.5) {
        end = cursor + sentenceBreak + 2;
      } else if (spaceBreak > maxChars * 0.5) {
        end = cursor + spaceBreak + 1;
      }
    }

    const piece = clean.slice(cursor, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }

    if (end >= clean.length) {
      break;
    }

    const nextCursor = Math.max(cursor + 1, end - overlapChars);
    cursor = nextCursor;
  }

  return chunks;
}
