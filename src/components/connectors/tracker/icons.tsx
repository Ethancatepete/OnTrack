/**
 * Inline SVG icon set for the coding tracker.
 *
 * Kept inline rather than pulling an icon package: the set is small, the marks
 * are platform-specific (LeetCode/Codeforces/GitHub have no generic equivalent),
 * and the app carries no icon dependency.
 */

type SvgProps = {
  size?: number;
  className?: string;
};

function Stroke({
  size = 18,
  strokeWidth = 1.7,
  className,
  children
}: SvgProps & { strokeWidth?: number; children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function LeetCodeIcon({ size = 20, className }: SvgProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" fill="rgba(255,161,22,0.12)" />
      <path
        d="M8.5 9.5L5.5 12l3 2.5M15.5 9.5l3 2.5-3 2.5M13 7l-2 10"
        stroke="#ffa116"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CodeforcesIcon({ size = 20, className }: SvgProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="rgba(26,140,255,0.12)" />
      <rect x="5" y="10" width="4" height="9" rx="1" fill="#1a8cff" />
      <rect x="10" y="5" width="4" height="14" rx="1" fill="#1a8cff" opacity="0.6" />
      <rect x="15" y="7" width="4" height="12" rx="1" fill="#1a8cff" opacity="0.35" />
    </svg>
  );
}

export function GitHubIcon({ size = 20, className }: SvgProps) {
  return (
    <Stroke size={size} className={className}>
      <path
        stroke="#84cc16"
        d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"
      />
    </Stroke>
  );
}

export function FlameIcon({ size = 14, className }: SvgProps) {
  return (
    <Stroke size={size} strokeWidth={1.5} className={className}>
      <path d="M12 2c0 0-3 4-3 7a3 3 0 0 0 6 0c0-3-3-7-3-7z" />
      <path d="M12 14c0 0-2 2-2 3.5A2 2 0 0 0 14 17.5C14 16 12 14 12 14z" />
    </Stroke>
  );
}

export function CheckIcon({ size = 14, className }: SvgProps) {
  return (
    <Stroke size={size} strokeWidth={2.2} className={className}>
      <polyline points="20 6 9 17 4 12" />
    </Stroke>
  );
}

export function TrophyIcon({ size = 16, className }: SvgProps) {
  return (
    <Stroke size={size} strokeWidth={1.6} className={className}>
      <polyline points="8 21 12 17 16 21" />
      <line x1="12" y1="17" x2="12" y2="11" />
      <path d="M5 3H3v4a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V3h-2" />
      <line x1="5" y1="3" x2="19" y2="3" />
    </Stroke>
  );
}

export function CalendarIcon({ size = 14, className }: SvgProps) {
  return (
    <Stroke size={size} strokeWidth={1.6} className={className}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </Stroke>
  );
}

export function TargetIcon({ size = 16, className }: SvgProps) {
  return (
    <Stroke size={size} strokeWidth={1.6} className={className}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </Stroke>
  );
}
