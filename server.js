import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Change to the correct directory BEFORE importing the server
process.chdir(__dirname);

// Now dynamically import the server using absolute path (after chdir)
async function main() {
  try {
    const serverPath = join(__dirname, 'dist', 'server', 'server', 'index.js');
    const { startServer } = await import(serverPath);
    await startServer();
  } catch (error) {
    console.error('Failed to start VyaparPulse Ops server:', error);
    process.exit(1);
  }
}

main();