import bcrypt from 'bcryptjs';
import { validateEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';

const SEED_USERS = [
  {
    name: 'Demo Admin',
    email: 'admin@krikbuzz.live',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    role: 'admin',
  },
  {
    name: 'Demo Fan',
    email: 'fan@krikbuzz.live',
    password: process.env.SEED_FAN_PASSWORD || 'Fan@1234',
    role: 'fan',
  },
];

async function seed() {
  validateEnv({ requireMongo: true, requireJwt: false });
  await connectDatabase();

  for (const account of SEED_USERS) {
    const passwordHash = await bcrypt.hash(account.password, 10);
    const existing = await User.findOne({ email: account.email });

    if (existing) {
      existing.name = account.name;
      existing.role = account.role;
      existing.passwordHash = passwordHash;
      await existing.save();
      console.log(`[seed] Updated ${account.role} user: ${account.email}`);
    } else {
      await User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
      });
      console.log(`[seed] Created ${account.role} user: ${account.email}`);
    }
  }

  const demoMatch = await Match.findOne({ matchId: 'demo' });
  if (!demoMatch) {
    await Match.create({
      matchId: 'demo',
      title: 'IND vs AUS — Live T5 Demo',
      teamA: 'IND',
      teamB: 'AUS',
      teams: ['IND', 'AUS'],
      status: 'live',
      currentInnings: 1,
      currentOver: 1,
      lastSeq: 0,
      loopCount: 0,
    });
    console.log('[seed] Created demo match: matchId="demo"');
  } else {
    console.log('[seed] Demo match already exists (preserved current state)');
  }

  console.log('[seed] Seeding complete');
}

seed()
  .catch((error) => {
    console.error('[seed] Failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
