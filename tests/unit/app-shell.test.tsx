import { render, screen } from '@testing-library/react';
import HomePage from '@/app/page';

test('renders the ToWin product name', () => {
  render(<HomePage />);

  expect(screen.getByRole('heading', { name: 'ToWin' })).toBeInTheDocument();
});
