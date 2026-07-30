import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { DashboardHeader } from '@/components/shell/dashboard-header';

describe('ToWin dashboard shell', () => {
  // The wordmark navigates home, so it is a link rather than a heading. Each
  // page supplies its own <h1> from its content instead — making the logo the
  // h1 would give every page the same useless title.
  test('renders the ToWin wordmark as a link home', () => {
    render(<DashboardHeader authenticated={false} />);
    expect(screen.getByRole('link', { name: 'ToWin' })).toHaveAttribute('href', '/');
  });

  test('shows a sign-in link when unauthenticated', () => {
    render(<DashboardHeader authenticated={false} />);
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  test('shows a sign-out button when authenticated', () => {
    render(<DashboardHeader authenticated={true} />);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });
});