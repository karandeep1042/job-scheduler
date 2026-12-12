import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bodyParser from 'body-parser';
import jobRoutes from '../../routes/jobRoutes.js';
import errorHandler from '../../middleware/errorHandler.js';
import connectDB from '../../config/db.js';
import { SERVICE_CONFIG } from '../../config/sharedConfig.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(bodyParser.json());

app.get('/', (req, res) => {
    res.json({ message: 'TaskForge API Service is running (Phase 6.1)' });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date(), service: 'api' });
});

app.use('/jobs', jobRoutes);
app.use(errorHandler);

async function startAPIService() {
    await connectDB();
    
    const server = app.listen(PORT, () => {
        console.log(`[API Service] Running on port ${PORT} (PID: ${process.pid})`);
    });

    // Graceful Shutdown handling for API
    const handleShutdown = async (signal) => {
        console.log(`[API Service] Received ${signal}. Starting graceful shutdown...`);
        
        server.close(async () => {
            console.log('[API Service] HTTP server closed.');
            try {
                const mongoose = await import('mongoose');
                await mongoose.connection.close();
                console.log('[API Service] MongoDB connection closed.');
                process.exit(0);
            } catch (err) {
                console.error('[API Service] Error during shutdown:', err);
                process.exit(1);
            }
        });

        setTimeout(() => {
            console.error('[API Service] Forced shutdown due to timeout.');
            process.exit(1);
        }, SERVICE_CONFIG.SHUTDOWN_TIMEOUT);
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startAPIService().catch(err => {
    console.error('[API Service] Startup error:', err);
    process.exit(1);
});
