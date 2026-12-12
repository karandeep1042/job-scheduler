import connectDB from '../../config/db.js';
import redisClient, { connectRedis, initializeConsumerGroup } from '../../config/redis.js';
import { startScheduler } from '../../scheduler/scheduler.js';
import { SERVICE_CONFIG } from '../../config/sharedConfig.js';

async function startSchedulerService() {
    console.log(`[Scheduler Service] Starting up (PID: ${process.pid})...`);
    
    await connectDB();
    await connectRedis();
    await initializeConsumerGroup();

    await startScheduler();

    const handleShutdown = async (signal) => {
        console.log(`[Scheduler Service] Received ${signal}. Shutting down...`);
        try {
            const mongoose = await import('mongoose');
            await mongoose.connection.close();
            await redisClient.quit();
            console.log('[Scheduler Service] Clean shutdown completed.');
            process.exit(0);
        } catch (err) {
            console.error('[Scheduler Service] Error during shutdown:', err);
            process.exit(1);
        }
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startSchedulerService().catch(err => {
    console.error('[Scheduler Service] Startup error:', err);
    process.exit(1);
});
