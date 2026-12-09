'use strict';

const { spawn } = require('node:child_process');

const workerEnabled = process.env.HAL_WORKFLOW_WORKER_ENABLED === 'true';
const port = Number(process.env.PORT || 10000);
const readinessUrl = `http://127.0.0.1:${port}/api/ready`;

let stopping = false;
let server = null;
let worker = null;
let workerRestartTimer = null;
let workerRestartDelayMs = 5000;
let forceStopTimer = null;

function spawnChild(file, label) {
  const child = spawn(process.execPath, [file], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });
  child.on('error', (error) => {
    process.stderr.write(`[HAL supervisor] ${label} process error: ${error.message}\n`);
  });
  return child;
}

function startWorker() {
  if (stopping || !workerEnabled || worker) return;
  worker = spawnChild('dist/orchestration-worker.cjs', 'orchestration worker');
  process.stdout.write('[HAL supervisor] Orchestration worker process started.\n');

  worker.once('exit', (code, signal) => {
    worker = null;
    if (stopping) return;
    process.stderr.write(
      `[HAL supervisor] Orchestration worker exited (code=${code}, signal=${signal}); web service remains available.\n`
    );
    const delay = workerRestartDelayMs;
    workerRestartDelayMs = Math.min(workerRestartDelayMs * 2, 60000);
    workerRestartTimer = setTimeout(() => {
      workerRestartTimer = null;
      startWorker();
    }, delay);
  });

  const thisWorker = worker;
  const stableWorkerTimer = setTimeout(() => {
    if (worker === thisWorker) workerRestartDelayMs = 5000;
  }, 60000);
  stableWorkerTimer.unref();

  worker.once('exit', () => {
    clearTimeout(stableWorkerTimer);
  });
}

async function waitForReadiness() {
  while (!stopping) {
    try {
      const response = await fetch(readinessUrl, {
        signal: AbortSignal.timeout(2500),
        headers: { accept: 'application/json' },
      });
      if (response.ok) return true;
      process.stderr.write(
        `[HAL supervisor] Web readiness returned ${response.status}; worker remains stopped.\n`
      );
    } catch (error) {
      if (!stopping) {
        process.stderr.write(
          `[HAL supervisor] Waiting for web readiness: ${error instanceof Error ? error.name : 'request failed'}.\n`
        );
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
}

function signalChild(child, signal) {
  if (child && child.exitCode === null && child.signalCode === null) {
    try {
      child.kill(signal);
    } catch {
      // The child may exit between the state check and kill.
    }
  }
}

function shutdown(signal, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  process.stdout.write(`[HAL supervisor] Received ${signal}; stopping child processes.\n`);

  if (workerRestartTimer) clearTimeout(workerRestartTimer);
  signalChild(worker, signal);
  signalChild(server, signal);

  forceStopTimer = setTimeout(() => {
    signalChild(worker, 'SIGKILL');
    signalChild(server, 'SIGKILL');
  }, 25000);
  forceStopTimer.unref();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

server = spawnChild('dist/server.cjs', 'web server');
server.once('exit', (code, signal) => {
  if (!stopping) {
    shutdown('SIGTERM', typeof code === 'number' ? code : 1);
  }
  if (forceStopTimer) clearTimeout(forceStopTimer);
  process.stdout.write(
    `[HAL supervisor] Web process stopped (code=${code}, signal=${signal}).\n`
  );
});

(async () => {
  if (!workerEnabled) {
    process.stdout.write('[HAL supervisor] Orchestration worker is disabled by configuration.\n');
    return;
  }
  const ready = await waitForReadiness();
  if (ready && !stopping) startWorker();
})();
