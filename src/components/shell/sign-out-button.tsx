'use client';

import { signOut } from 'next-auth/react';

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: '/welcome' })}
      className="text-slate-700 hover:text-slate-900"
    >
      Sign out
    </button>
  );
}