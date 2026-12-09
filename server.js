import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Change to the correct directory BEFORE importing the server
process.chdir(__dirname);

// Now dynamically import the server (after chdir)
async function main() {
  try {
    const { startServer } = await import('./dist/server/server/index.js');
    await startServer();
  } catch (error) {
    console.error('Failed to start VyaparPulse Ops server:', error);
    process.exit(1);
  }
}

main();