import { connectDatabase, disconnectDatabase } from '../config/db.ts';
import { logger } from '../utils/logger.ts';
import { seedDatabase } from './seedData.ts';

async function run() {
  try {
    await connectDatabase();
    const summary = await seedDatabase({ forceReset: true });
    console.log('\nSignet Seed Summary:');
    console.table(summary);
    console.log('Demo Credentials (Password for all: Demo@123):');
    console.log('  - Candidate:      candidate@demo.com');
    console.log('  - HR:             hr@demo.com');
    console.log('  - Company Admin:  company@demo.com');
    console.log('  - Platform Admin: admin@demo.com\n');
  } catch (err) {
    logger.error('Seed failed', { error: err instanceof Error ? err.message : String(err) });
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

run();
