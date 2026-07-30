'use client';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { CheckIcon, MailIcon } from './icons';
import { formatReceivedAt, senderDisplayName, senderInitial, type RecentEmail } from './types';

type EmailListProps = {
  emails: RecentEmail[];
  /** Ids currently mid-acknowledge, for per-row button state. */
  pending: Set<string>;
  onAcknowledge: (id: string) => void;
  emptyMessage: string;
};

/**
 * The mail list. Rows show sender, subject, snippet and the classifier's stated
 * reason, plus an Acknowledge action for anything still awaiting review.
 */
export function EmailList({ emails, pending, onAcknowledge, emptyMessage }: EmailListProps) {
  if (emails.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-2 p-8 text-center">
        <span className="text-ash">
          <MailIcon size={22} />
        </span>
        <p className="text-sm text-ash">{emptyMessage}</p>
      </Card>
    );
  }

  return (
    <ul className="flex flex-col gap-2" aria-label="Emails">
      {emails.map((email) => {
        const isPending = pending.has(email.id);
        const spam = email.classification === 'SPAM';

        return (
          <li key={email.id}>
            <Card
              interactive
              className={cn('p-4', email.acknowledged && 'opacity-60')}
            >
              <div className="flex items-start gap-3">
                {/* Sender chip */}
                <div
                  title={email.sender}
                  className={cn(
                    'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                    'font-mono text-xs font-semibold',
                    spam ? 'bg-white/5 text-ash' : 'bg-blood/12 text-blood'
                  )}
                >
                  {senderInitial(email.sender)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-bone">{email.subject}</p>
                      <p className="mt-0.5 truncate text-xs text-ash">
                        {senderDisplayName(email.sender)}
                        <span className="text-ash/60"> @{email.senderDomain}</span>
                        {' · '}
                        {formatReceivedAt(email.receivedAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide',
                          spam
                            ? 'bg-white/5 text-ash'
                            : email.acknowledged
                              ? 'bg-success/12 text-success'
                              : 'bg-blood/12 text-blood'
                        )}
                      >
                        {spam ? 'filtered' : email.acknowledged ? 'cleared' : 'review'}
                      </span>

                      {!email.acknowledged ? (
                        <button
                          type="button"
                          onClick={() => onAcknowledge(email.id)}
                          disabled={isPending}
                          aria-label={`Acknowledge: ${email.subject}`}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded-md border',
                            'border-[var(--border-subtle)] px-2.5 py-1 text-xs text-ash',
                            'transition-colors duration-150 hover:border-bone/30 hover:text-bone',
                            'disabled:cursor-not-allowed disabled:opacity-50',
                            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood'
                          )}
                        >
                          <CheckIcon size={12} />
                          {isPending ? 'Saving…' : 'Ack'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs text-ash/85">{email.snippet}</p>

                  {email.classificationReason ? (
                    <p className="mt-1.5 truncate text-[11px] text-bronze/70 italic">
                      {email.classificationReason}
                    </p>
                  ) : null}
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
