import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { connectToDatabase } from '@/lib/db/mongodb';
import { Email } from '@/models/email';
import { IntegrationCredential } from '@/models/integration-credential';

/**
 * Read-only aggregate feed for the inbox dashboard.
 *
 * Every number here is derived from fields that actually exist on the Email
 * model. The four buckets are a genuine 2x2 partition of
 * (classification IMPORTANT|SPAM) x (acknowledgedAt null|set), so they always
 * sum to the tenant's total email count — no invented categories.
 */

type BucketRow = { _id: { classification: string; acknowledged: boolean }; count: number };
type SenderRow = { _id: string; count: number; lastAt: Date };
type LatestRow = { receivedAt: Date };
type RecentRow = {
  _id: unknown;
  sender: string;
  senderDomain: string;
  subject: string;
  snippet: string;
  receivedAt: Date;
  classification: string;
  classificationReason: string;
  acknowledgedAt: Date | null;
};

type Facet = {
  buckets: BucketRow[];
  topSenders: SenderRow[];
  latest: LatestRow[];
  recent: RecentRow[];
};

export async function GET() {
  try {
    const actor = await requireActor();
    await connectToDatabase();

    const connected = await IntegrationCredential.exists({
      tenantId: actor.tenantId,
      provider: 'google'
    });

    const results = await Email.aggregate<Facet>([
      { $match: { tenantId: actor.tenantId } },
      {
        $facet: {
          // 2x2 partition: classification x acknowledged
          buckets: [
            {
              $group: {
                _id: {
                  classification: '$classification',
                  acknowledged: { $ne: ['$acknowledgedAt', null] }
                },
                count: { $sum: 1 }
              }
            }
          ],
          // Distinct senders of mail still awaiting review, most recent first
          topSenders: [
            { $match: { classification: 'IMPORTANT', acknowledgedAt: null } },
            { $group: { _id: '$sender', count: { $sum: 1 }, lastAt: { $max: '$receivedAt' } } },
            { $sort: { lastAt: -1 } },
            { $limit: 6 }
          ],
          latest: [{ $sort: { receivedAt: -1 } }, { $limit: 1 }, { $project: { receivedAt: 1 } }],
          // Feed for the "All" tab — every classification, newest first
          recent: [
            { $sort: { receivedAt: -1 } },
            { $limit: 25 },
            {
              $project: {
                sender: 1,
                senderDomain: 1,
                subject: 1,
                snippet: 1,
                receivedAt: 1,
                classification: 1,
                classificationReason: 1,
                acknowledgedAt: 1
              }
            }
          ]
        }
      }
    ]);

    const facet: Facet = results[0] ?? { buckets: [], topSenders: [], latest: [], recent: [] };

    const bucketCount = (classification: string, acknowledged: boolean): number =>
      facet.buckets.find(
        (b) => b._id.classification === classification && b._id.acknowledged === acknowledged
      )?.count ?? 0;

    const needsReview = bucketCount('IMPORTANT', false);
    const cleared = bucketCount('IMPORTANT', true);
    const filtered = bucketCount('SPAM', false);
    const dismissed = bucketCount('SPAM', true);
    const total = needsReview + cleared + filtered + dismissed;

    return NextResponse.json({
      connected: Boolean(connected),
      total,
      buckets: { needsReview, cleared, filtered, dismissed },
      topSenders: facet.topSenders.map((s) => ({ sender: s._id, count: s.count })),
      lastReceivedAt: facet.latest[0]?.receivedAt ?? null,
      recent: facet.recent.map((e) => ({
        id: String(e._id),
        sender: e.sender,
        senderDomain: e.senderDomain,
        subject: e.subject,
        snippet: e.snippet,
        receivedAt: e.receivedAt,
        classification: e.classification,
        classificationReason: e.classificationReason,
        acknowledged: e.acknowledgedAt !== null && e.acknowledgedAt !== undefined
      }))
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[email/stats] error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
