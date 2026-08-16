import { PricingClient } from './pricing-client';

export const dynamic = 'force-dynamic';

/**
 * Pricing is public marketing — no auth gate. Unauthenticated visitors
 * land here from the nav, so the page renders for everyone.
 */
export default function PricingPage() {
  return <PricingClient />;
}
