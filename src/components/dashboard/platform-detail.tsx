'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Disclosure } from '@/components/ui/disclosure';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { ContributionGraph } from '@/components/connectors/contribution-graph';
import { GitHubConfig } from '@/components/connectors/github-config';
import { RatingChart } from '@/components/connectors/rating-chart';
import { CodeforcesActivitySection } from '@/components/connectors/codeforces-activity';
import { CodeforcesUpcomingContests } from '@/components/connectors/codeforces-upcoming-contests';
import { CodeforcesConfig } from '@/components/connectors/codeforces-config';
import { LeetcodeRatingChart } from '@/components/connectors/leetcode-rating-chart';
import { LeetcodeActivitySection } from '@/components/connectors/leetcode-activity';
import { LeetcodeConfig } from '@/components/connectors/leetcode-config';

type Platform = 'github' | 'codeforces' | 'leetcode';

const PLATFORM_OPTIONS = [
  { value: 'github', label: 'GitHub' },
  { value: 'codeforces', label: 'Codeforces' },
  { value: 'leetcode', label: 'LeetCode' }
] as const;

/** Accent per platform, matching the tokens the tracker cards already use. */
const ACCENTS: Record<Platform, string> = {
  github: '#84cc16',
  codeforces: '#1a8cff',
  leetcode: '#ffa116'
};

/**
 * Per-platform detail, one platform at a time.
 *
 * The dashboard previously stacked every platform's chart, activity feed and
 * connector form as separate top-level panels — eight of them, about four
 * screens of scrolling, with GitHub's settings nowhere near GitHub's graph.
 * Grouping by platform behind a toggle puts related things together and gets
 * the page to roughly one screen.
 *
 * All three panels mount on first render and inactive ones are hidden with the
 * `hidden` attribute rather than unmounted. Every chart in here fetches inside
 * a `useEffect` on mount, so conditional rendering would refire those requests
 * on each toggle and throw away loaded state. `hidden` also drops the subtree
 * from the accessibility tree, which is what keeps the radiogroup honest — no
 * offscreen focusable controls for keyboard users to fall into.
 */
export function PlatformDetail() {
  const [platform, setPlatform] = useState<Platform>('github');

  return (
    <section aria-label="Platform detail">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase">
          By platform
        </h2>
        <SegmentedToggle
          options={PLATFORM_OPTIONS}
          value={platform}
          onChange={setPlatform}
          label="Choose a platform"
        />
      </div>

      <PlatformPanel active={platform === 'github'} accent={ACCENTS.github} config={<GitHubConfig />}>
        <ContributionGraph />
      </PlatformPanel>

      <PlatformPanel
        active={platform === 'codeforces'}
        accent={ACCENTS.codeforces}
        config={<CodeforcesConfig />}
      >
        <RatingChart />
        <CodeforcesActivitySection />
        <CodeforcesUpcomingContests />
      </PlatformPanel>

      <PlatformPanel
        active={platform === 'leetcode'}
        accent={ACCENTS.leetcode}
        config={<LeetcodeConfig />}
      >
        <LeetcodeRatingChart />
        <LeetcodeActivitySection />
      </PlatformPanel>
    </section>
  );
}

/**
 * One platform's surface: its visualisations, then its connector form tucked
 * into a disclosure so settings stay reachable without competing with data.
 */
function PlatformPanel({
  active,
  accent,
  config,
  children
}: {
  active: boolean;
  accent: string;
  config: ReactNode;
  children: ReactNode;
}) {
  return (
    <div hidden={!active}>
      <Card accent={accent} className="flex flex-col gap-6 p-5">
        {children}

        <div className="border-t border-[var(--border-subtle)] pt-4">
          <Disclosure summary="Connector settings">{config}</Disclosure>
        </div>
      </Card>
    </div>
  );
}
