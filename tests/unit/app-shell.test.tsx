import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { DashboardHeader } from '@/components/shell/dashboard-header';

describe('ToWin dashboard shell', () => {
  test('renders the ToWin product name in the dashboard header', () => {
    render(<DashboardHeader authenticated={false} />);
    expect(screen.getByRole('heading', { name: 'ToWin' })).toBeInTheDocument();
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