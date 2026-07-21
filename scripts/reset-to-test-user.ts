import bcrypt from 'bcryptjs';
import { connectToDatabase, disconnectFromDatabase } from '../src/lib/db/mongodb';
import { User } from '../src/models/user';
import { Membership } from '../src/models/membership';
import { Tenant } from '../src/models/tenant';
import { loadEnv } from '../src/lib/env';

async function main() {
  loadEnv();
  await connectToDatabase();

  const email = 'test@towin.local';
  const password = 'test';
  const passwordHash = await bcrypt.hash(password, 10);

  // Try to find existing user
  let user = await User.findOne({ email });

  if (user) {
    // Update existing user's password
    user.passwordHash = passwordHash;
    await user.save();
    console.log(`Updated password for existing user: ${email}`);
  } else {
    // Create new user
    user = await User.create({ email, passwordHash });
    console.log(`Created new user: ${email}`);

    // Check if user already has a membership
    const existingMembership = await Membership.findOne({ userId: user._id.toString() });
    if (!existingMembership) {
      // Create tenant and membership
      const tenant = await Tenant.create({ name: 'Test Tenant' });
      await Membership.create({
        tenantId: tenant._id.toString(),
        userId: user._id.toString(),
        role: 'owner'
      });
      console.log(`Created tenant ${tenant._id} and membership for ${email}`);
    } else {
      console.log(`User already has membership, skipping tenant creation`);
    }
  }

  console.log(`\nLogin credentials:`);
  console.log(`  Email: ${email}`);
  console.log(`  Password: ${password}`);

  await disconnectFromDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
