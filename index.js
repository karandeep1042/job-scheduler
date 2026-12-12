import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bodyParser from 'body-parser';
import jobRoutes from './routes/jobRoutes.js';
import authRoutes from './routes/authRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import connectDB from './config/db.js';
import { startScheduler } from './scheduler/scheduler.js';
import { startWorkerPool } from './workers/workerPool.js';
import { connectRedis, initializeConsumerGroup } from './config/redis.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5174',
    credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(bodyParser.json());

// Routes
app.get('/', (req, res) => {
    res.json({ message: 'Job Scheduler API is running' });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date() });
});

// Job Routes
app.use('/api/auth', authRoutes);
app.use('/jobs', jobRoutes);

// Global Error Handler Middleware
app.use(errorHandler);

// Database connection setup
connectDB();
connectRedis();
initializeConsumerGroup();

// Scheduler start
startScheduler().catch(error => {
    console.error("Scheduler stopped:", error);
});

startWorkerPool();

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

export default app;