import { NextResponse } from 'next/server';

/**
 * Email/password registration. Mirrors linkOrProvisionOAuthUser's provisioning
 * shape (user + tenant + owner membership) and stores a bcrypt hash, so the
 * credentials provider can authenticate the new account immediately after.
 */
export async function POST(request: Request) {
  let body: { name?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const name = body.name?.toString().trim().slice(0, 120) || undefined;
  const email = body.email?.toString().toLowerCase().trim();
  const password = body.password?.toString() ?? '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'INVALID_EMAIL' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'WEAK_PASSWORD' }, { status: 400 });
  }

  // Dynamic imports: Mongoose + bcrypt stay out of any statically-analyzed
  // edge bundle for this route (same pattern as src/lib/auth.ts).
  const [{ connectToDatabase }, { User }, { Tenant }, { Membership }, bcrypt] =
    await Promise.all([
      import('@/lib/db/mongodb'),
      import('@/models/user'),
      import('@/models/tenant'),
      import('@/models/membership'),
      import('bcryptjs')
    ]);

  await connectToDatabase();

  const existing = await User.findOne({ email });
  if (existing) {
    return NextResponse.json({ error: 'EMAIL_TAKEN' }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const tenant = await Tenant.create({ name: name ?? email.slice(0, 120) });
  const user = await User.create({ email, name, passwordHash });
  await Membership.create({
    tenantId: tenant._id.toString(),
    userId: user._id.toString(),
    role: 'owner'
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
