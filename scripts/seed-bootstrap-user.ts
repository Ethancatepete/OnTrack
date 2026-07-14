import bcrypt from 'bcryptjs';
import { connectToDatabase, disconnectFromDatabase } from '../src/lib/db/mongodb';
import { Tenant } from '../src/models/tenant';
import { User } from '../src/models/user';
import { Membership } from '../src/models/membership';
import { loadEnv } from '../src/lib/env';

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) {
    throw new Error('Usage: npm exec tsx scripts/seed-bootstrap-user.ts <email> <password>');
  }
  loadEnv();
  await connectToDatabase();
  const tenant = await Tenant.create({ name: 'Personal' });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ email, passwordHash });
  await Membership.create({ tenantId: tenant._id.toString(), userId: user._id.toString(), role: 'owner' });
  console.log(`Seeded owner ${email} for tenant ${tenant._id}`);
  await disconnectFromDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});