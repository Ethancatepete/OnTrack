import { describe, expect, test } from 'vitest';
import type { gmail_v1 } from 'googleapis';
import { extractBodyText } from '@/connectors/email/gmail-client';

/**
 * Unit tests for the pure MIME-walking body extractor. No mocks needed —
 * extractBodyText is synchronous and side-effect free; the tests build
 * Gmail-style payload trees by hand.
 */

type Part = gmail_v1.Schema$MessagePart;

function b64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

function textPart(mimeType: 'text/plain' | 'text/html', text: string): Part {
  return { mimeType, body: { data: b64(text) } };
}

function multipart(mimeType: string, ...parts: Part[]): Part {
  return { mimeType, parts };
}

describe('extractBodyText', () => {
  test('prefers the first text/plain part of a multipart/alternative', () => {
    const payload = multipart(
      'multipart/alternative',
      textPart('text/plain', 'Deadline moved to Friday'),
      textPart('text/html', '<p>Deadline <b>moved</b> to Friday</p>')
    );

    expect(extractBodyText(payload)).toBe('Deadline moved to Friday');
  });

  test('falls back to text/html with tags stripped and whitespace collapsed', () => {
    const payload = multipart(
      'multipart/alternative',
      textPart('text/html', '<p>Hello   <b>world</b></p>\n\n<p>Again</p>')
    );

    expect(extractBodyText(payload)).toBe('Hello world Again');
  });

  test('walks nested multipart trees depth-first to the first text/plain', () => {
    // multipart/mixed → [ attachment-ish part, multipart/alternative → [html, plain] ]
    const payload = multipart(
      'multipart/mixed',
      multipart(
        'multipart/alternative',
        textPart('text/html', '<p>html version</p>'),
        textPart('text/plain', 'plain version deep in the tree')
      ),
      textPart('text/plain', 'a second plain part that must NOT win')
    );

    expect(extractBodyText(payload)).toBe('plain version deep in the tree');
  });

  test('returns the first plain part when several exist', () => {
    const payload = multipart(
      'multipart/mixed',
      textPart('text/plain', 'first plain'),
      textPart('text/plain', 'second plain')
    );

    expect(extractBodyText(payload)).toBe('first plain');
  });

  test('decodes base64url-encoded part data (what Gmail actually sends)', () => {
    // Replace the standard base64 alphabet chars with their URL-safe forms.
    const data = Buffer.from('payload with +/ chars →', 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const payload: Part = { mimeType: 'text/plain', body: { data } };

    expect(extractBodyText(payload)).toBe('payload with +/ chars →');
  });

  test('returns empty string for missing payload or no decodable parts', () => {
    expect(extractBodyText(undefined)).toBe('');
    expect(extractBodyText({ mimeType: 'text/plain' })).toBe('');
    expect(
      extractBodyText(multipart('multipart/alternative', { mimeType: 'text/plain', body: {} }))
    ).toBe('');
    expect(
      extractBodyText(
        multipart('multipart/mixed', { mimeType: 'application/pdf', body: { data: b64('%PDF-1.4') } })
      )
    ).toBe('');
  });

  test('caps the returned text at 50k chars', () => {
    const payload = multipart('multipart/alternative', textPart('text/plain', 'a'.repeat(60000)));

    const result = extractBodyText(payload);

    expect(result).toHaveLength(50000);
  });
});
