import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { startServer } from './dist/server/server/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Ensure we're in the correct directory for database path resolution
process.chdir(__dirname);

startServer().catch((error) => {
  console.error('Failed to start VyaparPulse Ops server:', error);
  process.exit(1);
});