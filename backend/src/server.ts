import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseConnection, prisma } from './lib/prisma.js';
import {
  clearAllBrigadeSimulations,
} from './services/brigadeSimulator.js';
import {
  clearAllEscalationTimers,
  recoverPendingCountdowns,
} from './services/escalationEngine.js';
import {
  startReminderScheduler,
  stopReminderScheduler,
} from './services/reminderEngine.js';
import { initSocket } from './sockets/index.js';
import { getLocalLanIpv4Addresses } from './utils/network.js';

async function bootstrap(): Promise<void> {
  if (!(await checkDatabaseConnection())) {
    console.error('[db] Cannot connect to database. Run `npm run prisma:migrate` first.');
    process.exit(1);
  }

  const app = createApp();
  const httpServer = createServer(app);
  const io = initSocket(httpServer);

  // Re-hydrate any open 20-second Auto-SOS countdowns & start 60s Medication Reminder scheduler
  await recoverPendingCountdowns();
  startReminderScheduler();

  httpServer.listen(env.PORT, env.HOST, () => {
    const lanAddresses = getLocalLanIpv4Addresses();
    const primaryLan = lanAddresses[0];

    console.log('\n========================================================================');
    console.log(`  ALADA Unified API + Socket.IO Server (${env.NODE_ENV}) — LAN READY`);
    console.log('========================================================================');
    console.log(`  Bound Interface : ${env.HOST}:${env.PORT}`);
    console.log(`  Localhost URL   : http://localhost:${env.PORT}`);
    if (lanAddresses.length > 0) {
      for (const item of lanAddresses) {
        const tag = item === primaryLan ? 'Primary Wi-Fi / LAN' : `LAN (${item.interfaceName})`;
        console.log(`  ${tag.padEnd(19)}: http://${item.address}:${env.PORT}  [${item.interfaceName}]`);
      }
      console.log(`  Mobile/Watch WS : ws://${primaryLan.address}:${env.PORT}`);
    } else {
      console.log('  Wi-Fi / LAN IPv4: (No active external IPv4 interface detected)');
    }
    console.log('========================================================================\n');
  });

  const shutdown = async (signal: string) => {
    console.log(`[alada] ${signal} received, shutting down...`);
    clearAllEscalationTimers();
    clearAllBrigadeSimulations();
    stopReminderScheduler();
    await io.close();
    await prisma.$disconnect();
    setImmediate(() => process.exit(0));
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch(async (err) => {
  console.error('[alada] Fatal startup error:', err);
  clearAllEscalationTimers();
  clearAllBrigadeSimulations();
  stopReminderScheduler();
  await prisma.$disconnect();
  process.exit(1);
});
