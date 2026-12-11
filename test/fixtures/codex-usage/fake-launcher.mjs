// Stands in for the codex launcher on the PATH where Node lacks process.execve. There the
// launcher starts the real binary as its own child. Like it, this passes SIGINT, SIGTERM and
// SIGHUP on to the child and exits with it. Nothing can pass on SIGKILL. Takes the fake
// server's case name as its one argument.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const server = spawn(process.execPath, [fileURLToPath(new URL('./fake-app-server.mjs', import.meta.url)), process.argv[2]], {
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => process.exit(code ?? 1));
