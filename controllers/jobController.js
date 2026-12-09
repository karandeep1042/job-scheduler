import Job from '../models/Job.js';

export const createJob = async (req, res, next) => {
  try {
    const { job_name, run_at, runAt, execution } = req.body;

    const targetRunAt = runAt || run_at;

    if (!job_name || !targetRunAt || !execution) {
      res.status(400);
      throw new Error('Please provide job_name, runAt/run_at, and execution details.');
    }

    const callbackUrl = execution.callback_url || execution.url;
    if (!callbackUrl) {
      res.status(400);
      throw new Error('Please provide callback_url or url inside execution object.');
    }

    const parsedDate = new Date(targetRunAt);
    if (isNaN(parsedDate.getTime())) {
      res.status(400);
      throw new Error('Invalid runAt date format provided.');
    }
    const utcRunAt = new Date(parsedDate.toISOString());

    const job = await Job.create({
      job_name,
      runAt: utcRunAt,
      run_at: utcRunAt,
      status: 'scheduled',
      execution: {
        callback_url: callbackUrl,
        url: callbackUrl,
        callback_url_method: execution.callback_url_method || execution.method || 'POST',
        method: execution.callback_url_method || execution.method || 'POST',
        callback_url_payload: execution.callback_url_payload || execution.payload || {},
        payload: execution.callback_url_payload || execution.payload || {},
      },
    });

    res.status(201).json({
      success: true,
      message: 'Job created successfully and scheduled',
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

export const getJobs = async (req, res, next) => {
  try {
    const jobs = await Job.find({}).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: jobs.length,
      data: jobs,
    });
  } catch (error) {
    next(error);
  }
};






