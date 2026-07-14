import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

type SessionUser = {
  id: string;
  name?: string | null;
  email: string;
  tenantId: string;
  role: string;
};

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
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as SessionUser).id;
        token.tenantId = (user as SessionUser).tenantId;
        token.role = (user as SessionUser).role;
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