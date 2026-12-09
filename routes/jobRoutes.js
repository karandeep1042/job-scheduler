import express from 'express';
import { createJob, getJobs } from '../controllers/jobController.js';

const router = express.Router();

// Route: /jobs/create-job
router.post('/create-job', createJob);

// Route: /jobs (Retrieve jobs)
router.get('/', getJobs);

export default router;


