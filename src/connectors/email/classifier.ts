import { loadEnv } from '@/lib/env';
import type { FetchedEmail } from './gmail-client';

export type Classification = {
  label: 'IMPORTANT' | 'SPAM';
  reason: string;
};

const ACTION_KEYWORDS = [
  'invoice', 'deadline', 'interview', 'urgent', 'action required', 'action needed',
  'asap', 'time-sensitive', 'expires', 'expiring', 'payment due', 'overdue',
  'respond by', 'reply by', 'rsvp', 'confirm your', 'verify your', 'final notice',
  'last chance', 'offer letter', 'acceptance', 'rejection', 'application status',
  'security alert', 'sign-in attempt', 'password reset'
];

const SKIP_DOMAINS = [
  'newsletter', 'marketing', 'promo', 'noreply', 'no-reply', 'donotreply',
  'notifications.github.com', 'mailchimp', 'sendgrid', 'substack'
];

function redactPii(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]')
    // International phone: +CC followed by 7-15 digits with optional separators
    .replace(/\+\d{1,3}[\s.-]?(?:\(\d+\)[\s.-]?)?(?:\d[\s.-]?){7,14}\b/g, '[PHONE]')
    // US phone: (XXX) XXX-XXXX or XXX-XXX-XXXX or XXX.XXX.XXXX
    .replace(/\(\d{3}\)\s?\d{3}[-.\s]?\d{4}\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[PHONE]')
    // SSN: XXX-XX-XXXX
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]')
    // Credit card: 4 groups of 4 digits with optional separators
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[CARD]');
}

function keywordClassify(email: FetchedEmail): Classification | null {
  const haystack = `${email.subject} ${email.snippet}`.toLowerCase();
  const senderLower = email.sender.toLowerCase();

  for (const skip of SKIP_DOMAINS) {
    if (senderLower.includes(skip)) {
      return { label: 'SPAM', reason: `Sender matches bulk/automated pattern (${skip})` };
    }
  }

  const matchedKeyword = ACTION_KEYWORDS.find((k) => haystack.includes(k));
  if (matchedKeyword) {
    return { label: 'IMPORTANT', reason: `Contains action keyword: "${matchedKeyword}"` };
  }

  return null;
}

export async function classifyEmail(email: FetchedEmail): Promise<Classification> {
  const heuristic = keywordClassify(email);
  if (heuristic) return heuristic;

  const env = loadEnv();
  if (!env.OPENROUTER_API_KEY) {
    // Fail-open: treat unclassified emails as important so the user can manually review.
    return { label: 'IMPORTANT', reason: 'No action keywords; manual review needed' };
  }

  try {
    const redactedSubject = redactPii(email.subject);
    const redactedSnippet = redactPii(email.snippet).slice(0, 500);

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.1-8b-instruct:free',
        messages: [
          {
            role: 'user',
            content: `Classify this email as IMPORTANT or SPAM. IMPORTANT means: from a professor, boss, family member, or requires personal action (reply, payment, deadline, interview, application decision). SPAM means: newsletter, marketing, automated notification, or no action needed.

Sender domain: ${email.senderDomain}
Subject: ${redactedSubject}
Snippet: ${redactedSnippet}

Reply in exactly this format:
LABEL: IMPORTANT or SPAM
REASON: one short sentence (max 80 chars)`
          }
        ],
        max_tokens: 100
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content ?? '';
    const labelMatch = text.match(/LABEL:\s*(IMPORTANT|SPAM)/i);
    const reasonMatch = text.match(/REASON:\s*(.+)/i);

    const label = labelMatch?.[1]?.toUpperCase() === 'IMPORTANT' ? 'IMPORTANT' : 'SPAM';
    const reason = (reasonMatch?.[1] ?? 'LLM classification').trim().slice(0, 200);

    return { label, reason };
  } catch (error) {
    // Fail-open on LLM errors: mark as important so the user can review manually.
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { label: 'IMPORTANT', reason: `LLM error: ${message.slice(0, 100)}` };
  }
}
