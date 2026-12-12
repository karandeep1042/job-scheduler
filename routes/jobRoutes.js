import express from 'express';
import authenticate from '../middleware/authenticate.js';
import {
  cancelJob,
  createJob,
  deleteJob,
  getDashboard,
  getJobs,
  retryJob,
  updateJob,
} from '../controllers/jobController.js';

const router = express.Router();

router.use(authenticate);
router.get('/dashboard', getDashboard);
router.post('/create-job', createJob);
router.get('/', getJobs);
router.patch('/:id/cancel', cancelJob);
router.post('/:id/retry', retryJob);
router.patch('/:id', updateJob);
router.delete('/:id', deleteJob);

export default router;


