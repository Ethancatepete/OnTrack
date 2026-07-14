import bcrypt from 'bcryptjs';
import { connectToDatabase, disconnectFromDatabase } from '../src/lib/db/mongodb';
import { User } from '../src/models/user';
import { Membership } from '../src/models/membership';

async function main() {
  const [email, newPassword] = process.argv.slice(2);
  if (!email || !newPassword) {
    throw new Error('Usage: tsx scripts/reset-owner-password.ts <email> <newPassword>');
  }
  await connectToDatabase();
  const user = await User.findOne({ email });
  if (!user) throw new Error(`User ${email} not found`);
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  const membership = await Membership.findOne({ userId: user._id.toString(), role: 'owner' });
  console.log(`Reset password for ${email}; tenantId=${membership?.tenantId ?? '(no owner membership)'}`);
  await disconnectFromDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});