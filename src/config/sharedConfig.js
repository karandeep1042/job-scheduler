// ============================================
// Shared Configuration for TaskForge
// ============================================
// Centralized constants used by API, Scheduler, and Worker services.
// This ensures consistency across all independent processes.

export const SERVICE_CONFIG = {
    // MongoDB settings (shared)
    MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/job-scheduler',
    
    // Redis settings (shared)
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    STREAM_KEY: 'taskforge:jobs:stream',
    GROUP_NAME: 'taskforge:workers',
    
    // Scheduler settings
    SCHEDULER_POLLING_INTERVAL: 1000,
    
    // Worker settings
    WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY) || 5,
    WORKER_RECOVERY_MIN_IDLE: 30000,
    WORKER_RECOVERY_INTERVAL: 5000,
    WORKER_LEASE_DURATION: 30000,
    WORKER_HEARTBEAT_INTERVAL: 5000,
    
    // Shutdown settings
    SHUTDOWN_TIMEOUT: 10000, // 10 seconds to gracefully shutdown
}