'use client';

import { signOut } from 'next-auth/react';

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: '/welcome' })}
      className="text-ash transition-colors duration-150 hover:text-bone"
    >
      Sign out
    </button>
  );
}