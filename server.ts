import 'dotenv/config';
import { startServer } from './server/index.ts';

startServer().catch((error) => {
  console.error('Failed to start VyaparPulse Ops server:', error);
  process.exit(1);
});
