import NextAuth, { type NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';

type SessionUser = {
  id: string;
  name?: string | null;
  email: string;
  tenantId: string;
  role: string;
};

// Providers are opt-in: the app must boot with no OAuth credentials configured,
// in which case only the credentials provider is registered.
function oauthProviders(): NextAuthConfig['providers'] {
  const providers: NextAuthConfig['providers'] = [];

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.push(
      Google({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET
      })
    );
  }

  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    providers.push(
      GitHub({
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET
      })
    );
  }

  return providers;
}

/**
 * Links an OAuth identity to a local user by email, provisioning the
 * user/tenant/membership trio on first sign-in (mirrors scripts/seed-bootstrap-user.ts).
 * Returns null when the identity must not be granted a session.
 */
async function linkOrProvisionOAuthUser(rawEmail: string, rawName?: string | null): Promise<SessionUser | null> {
  // Dynamic imports keep Mongoose (which uses eval/new Function) out of the
  // Edge-runtime bundle that middleware imports this module into.
  const [{ connectToDatabase }, { User }, { Tenant }, { Membership }] = await Promise.all([
    import('@/lib/db/mongodb'),
    import('@/models/user'),
    import('@/models/tenant'),
    import('@/models/membership')
  ]);

  await connectToDatabase();

  const email = rawEmail.toLowerCase().trim();
  const name = rawName?.trim().slice(0, 120) || undefined;

  let user = await User.findOne({ email });
  if (!user) {
    const tenant = await Tenant.create({ name: name ?? email.slice(0, 120) });
    user = await User.create({ email, name });
    await Membership.create({
      tenantId: tenant._id.toString(),
      userId: user._id.toString(),
      role: 'owner'
    });
  }

  const membership = await Membership.findOne({ userId: user._id.toString(), role: 'owner' });
  if (!membership) return null;

  return {
    id: user._id.toString(),
    name: user.name ?? undefined,
    email: user.email,
    tenantId: membership.tenantId,
    role: membership.role
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: Boolean(process.env.AUTH_TRUST_HOST),
  session: { strategy: 'jwt' },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(creds) {
        const email = creds?.email?.toString().toLowerCase().trim();
        const password = creds?.password?.toString();
        if (!email || !password) return null;

        // Dynamic imports keep Mongoose (which uses eval/new Function) out of the
        // Edge-runtime bundle that middleware imports this module into.
        const [{ connectToDatabase }, { User }, { Membership }, bcrypt] = await Promise.all([
          import('@/lib/db/mongodb'),
          import('@/models/user'),
          import('@/models/membership'),
          import('bcryptjs')
        ]);

        await connectToDatabase();
        const user = await User.findOne({ email });
        if (!user || !user.passwordHash) return null;
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;
        const membership = await Membership.findOne({ userId: user._id.toString(), role: 'owner' });
        if (!membership) return null;

        return {
          id: user._id.toString(),
          name: user.name ?? undefined,
          email: user.email,
          tenantId: membership.tenantId,
          role: membership.role
        } as unknown as SessionUser;
      }
    }),
    ...oauthProviders()
  ],
  callbacks: {
    async signIn({ user, account }) {
      // Credentials sign-ins already carry the full SessionUser from authorize().
      if (!account || account.type === 'credentials') return true;

      const email = user.email?.toLowerCase().trim();
      if (!email) return false;

      // Gate only: link or provision the account. Session enrichment happens in
      // the jwt callback, which reads membership straight from the database.
      const sessionUser = await linkOrProvisionOAuthUser(email, user.name);
      return sessionUser !== null;
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = (user as SessionUser).id;
        token.tenantId = (user as SessionUser).tenantId;
        token.role = (user as SessionUser).role;
      }

      // OAuth sign-ins: the provider profile lacks tenantId/role, and the token
      // must carry them for authorized routes. account is only defined on the
      // initial sign-in, so this enriches exactly once per session.
      if (account && account.type !== 'credentials') {
        const email = token.email?.toLowerCase().trim();
        if (email) {
          const [{ connectToDatabase }, { User }, { Membership }] = await Promise.all([
            import('@/lib/db/mongodb'),
            import('@/models/user'),
            import('@/models/membership')
          ]);

          await connectToDatabase();
          const dbUser = await User.findOne({ email });
          const membership = dbUser
            ? await Membership.findOne({ userId: dbUser._id.toString(), role: 'owner' })
            : null;
          if (!dbUser || !membership) {
            // linkOrProvisionOAuthUser ran in signIn; if we land here the account
            // lost its membership between callbacks — refuse a stale token.
            token.tenantId = undefined;
            token.role = undefined;
          } else {
            token.id = dbUser._id.toString();
            token.tenantId = membership.tenantId;
            token.role = membership.role;
          }
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string;
        (session.user as { tenantId?: string }).tenantId = token.tenantId as string;
        (session.user as { role?: string }).role = token.role as string;
      }
      return session;
    }
  }
});
