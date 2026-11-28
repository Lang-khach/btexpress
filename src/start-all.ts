/**
 * Chạy server và worker trong cùng một container (một service trên Railway).
 * - Server chạy migration rồi khởi động trong tiến trình chính.
 * - Worker chạy ở tiến trình con riêng (Vendure không cho chạy hai cái chung một tiến trình),
 *   tự khởi động lại nếu bị dừng bất thường.
 */
import { bootstrap, runMigrations } from '@vendure/core';
import { ChildProcess, fork } from 'child_process';
import path from 'path';

import { config } from './vendure-config';

let worker: ChildProcess | undefined;
let shuttingDown = false;

function startWorker() {
    const workerFile = path.join(__dirname, 'index-worker.js');
    worker = fork(workerFile, [], { stdio: 'inherit' });
    worker.on('exit', code => {
        if (!shuttingDown) {
            console.error(`[start-all] Worker dừng (mã ${code}), khởi động lại sau 5 giây...`);
            setTimeout(startWorker, 5000);
        }
    });
}

function shutdown(signal: NodeJS.Signals) {
    shuttingDown = true;
    worker?.kill(signal);
    setTimeout(() => process.exit(0), 3000).unref();
}

async function main() {
    await runMigrations(config);
    await bootstrap(config);
    startWorker();
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
