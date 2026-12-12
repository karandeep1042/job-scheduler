import connectDB from '../../config/db.js';
import redisClient, { connectRedis, initializeConsumerGroup } from '../../config/redis.js';
import { startWorkerPool } from '../../workers/workerPool.js';
import { SERVICE_CONFIG } from '../../config/sharedConfig.js';

async function startWorkerService() {
    console.log(`[Worker Service] Starting up (PID: ${process.pid})...`);

    await connectDB();
    await connectRedis();
    await initializeConsumerGroup();

    startWorkerPool();

    const handleShutdown = async (signal) => {
        console.log(`[Worker Service] Received ${signal}. Shutting down worker service...`);
        try {
            const mongoose = await import('mongoose');
            await mongoose.connection.close();
            await redisClient.quit();
            console.log('[Worker Service] Clean shutdown completed.');
            process.exit(0);
        } catch (err) {
            console.error('[Worker Service] Error during shutdown:', err);
            process.exit(1);
        }
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startWorkerService().catch(err => {
    console.error('[Worker Service] Startup error:', err);
    process.exit(1);
});
