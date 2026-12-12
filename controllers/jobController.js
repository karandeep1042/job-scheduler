import Job from '../models/Job.js';

const jobView = {
  job_name: 1,
  runAt: 1,
  run_at: 1,
  status: 1,
  queued_at: 1,
  queuedAt: 1,
  startedAt: 1,
  completedAt: 1,
  schedulingDelay: 1,
  processingDuration: 1,
  totalLatency: 1,
  result: 1,
  execution: 1,
  attemptCount: 1,
  createdAt: 1,
  updatedAt: 1,
};

function parseExecution(execution) {
  if (!execution || typeof execution !== 'object' || Array.isArray(execution)) {
    throw new Error('Provide HTTP request details.');
  }

  const callbackUrl = execution.callback_url || execution.url;
  if (typeof callbackUrl !== 'string') {
    throw new Error('Provide a request URL.');
  }

  let url;
  try {
    url = new URL(callbackUrl);
  } catch {
    throw new Error('Enter a valid request URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Request URL must use HTTP or HTTPS and cannot contain credentials.');
  }

  const method = String(execution.callback_url_method || execution.method || 'POST').toUpperCase();
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    throw new Error('Choose a supported HTTP method.');
  }

  return {
    callback_url: url.toString(),
    url: url.toString(),
    callback_url_method: method,
    method,
    callback_url_payload: execution.callback_url_payload ?? execution.payload ?? {},
    payload: execution.callback_url_payload ?? execution.payload ?? {},
  };
}

export const createJob = async (req, res, next) => {
  try {
    const body = req.body || {};
    const jobName = typeof body.job_name === 'string' ? body.job_name.trim() : '';
    const targetRunAt = body.runAt || body.run_at;
    if (!jobName || jobName.length > 120 || !targetRunAt) {
      res.status(400);
      throw new Error('Provide a job name (up to 120 characters) and a run time.');
    }

    const parsedDate = new Date(targetRunAt);
    if (isNaN(parsedDate.getTime())) {
      res.status(400);
      throw new Error('Invalid runAt date format provided.');
    }
    const utcRunAt = new Date(parsedDate.toISOString());
    let normalizedExecution;
    try {
      normalizedExecution = parseExecution(body.execution);
    } catch (error) {
      res.status(400);
      throw error;
    }

    const job = await Job.create({
      ownerId: req.user._id,
      job_name: jobName,
      runAt: utcRunAt,
      run_at: utcRunAt,
      status: 'scheduled',
      execution: normalizedExecution,
    });

    res.status(201).json({
      success: true,
      message: 'Job created and scheduled.',
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

export const getJobs = async (req, res, next) => {
  try {
    const filter = { ownerId: req.user._id };
    const status = req.query.status;
    if (typeof status === 'string' && ['queued', 'scheduled', 'running', 'completed', 'failed', 'cancelled'].includes(status)) {
      filter.status = status;
    }
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (query) {
      filter.$or = [
        { job_name: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
        { _id: query.match(/^[a-f\d]{24}$/i) ? query : null },
      ];
    }
    const jobs = await Job.find(filter, jobView).sort({ createdAt: -1 }).lean();

    res.status(200).json({
      success: true,
      count: jobs.length,
      data: jobs,
    });
  } catch (error) {
    next(error);
  }
};

export const getDashboard = async (req, res, next) => {
  try {
    const range = req.query.range;
    const rangeDays = range === '30' ? 30 : range === 'all' ? null : 7;
    const createdAt = rangeDays ? { $gte: new Date(Date.now() - rangeDays * 86400000) } : undefined;
    const filter = { ownerId: req.user._id };
    if (createdAt) filter.createdAt = createdAt;
    const [jobs, upcoming] = await Promise.all([
      Job.find(filter, jobView).sort({ createdAt: -1 }).lean(),
      Job.find({
        ownerId: req.user._id,
        status: { $in: ['scheduled', 'queued'] },
      }, jobView).sort({ runAt: 1 }).limit(5).lean(),
    ]);

    const counts = { scheduled: 0, queued: 0, running: 0, completed: 0, failed: 0, cancelled: 0 };
    for (const job of jobs) counts[job.status] = (counts[job.status] || 0) + 1;
    const finished = counts.completed + counts.failed;
    const durations = jobs
      .filter((job) => job.status === 'completed' && Number.isFinite(job.processingDuration))
      .map((job) => job.processingDuration);
    const days = rangeDays || 7;
    const daily = Array.from({ length: Math.min(days, 30) }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (Math.min(days, 30) - index - 1));
      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);
      const completed = jobs.filter((job) => job.status === 'completed' && job.completedAt >= date && job.completedAt < nextDate).length;
      const failed = jobs.filter((job) => job.status === 'failed' && job.completedAt >= date && job.completedAt < nextDate).length;
      return { date: date.toISOString(), completed, failed };
    });

    res.json({
      success: true,
      data: {
        totals: {
          created: jobs.length,
          pending: counts.scheduled + counts.queued,
          completed: counts.completed,
          failed: counts.failed,
          running: counts.running,
          successRate: finished ? Math.round((counts.completed / finished) * 1000) / 10 : 0,
          averageProcessingMs: durations.length ? Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length) : 0,
        },
        byStatus: counts,
        daily,
        upcoming,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateJob = async (req, res, next) => {
  try {
    const job = await Job.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!job) {
      res.status(404);
      throw new Error('Job not found.');
    }
    if (job.status !== 'scheduled') {
      res.status(409);
      throw new Error('Only scheduled jobs can be edited.');
    }

    const body = req.body || {};
    if (body.job_name !== undefined) {
      const name = typeof body.job_name === 'string' ? body.job_name.trim() : '';
      if (!name || name.length > 120) {
        res.status(400);
        throw new Error('Job name must be between 1 and 120 characters.');
      }
      job.job_name = name;
    }
    if (body.runAt !== undefined || body.run_at !== undefined) {
      const runAt = new Date(body.runAt ?? body.run_at);
      if (isNaN(runAt.getTime())) {
        res.status(400);
        throw new Error('Invalid run time.');
      }
      job.runAt = runAt;
      job.run_at = runAt;
    }
    if (body.execution !== undefined) {
      try {
        job.execution = parseExecution(body.execution);
      } catch (error) {
        res.status(400);
        throw error;
      }
    }
    await job.save();
    res.json({ success: true, message: 'Job updated.', data: { job } });
  } catch (error) {
    next(error);
  }
};

export const cancelJob = async (req, res, next) => {
  try {
    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user._id, status: 'scheduled' },
      { $set: { status: 'cancelled' } },
      { new: true, projection: jobView },
    );
    if (!job) {
      res.status(409);
      throw new Error('This job is no longer scheduled and cannot be cancelled.');
    }
    res.json({ success: true, message: 'Job cancelled.', data: { job } });
  } catch (error) {
    next(error);
  }
};

export const retryJob = async (req, res, next) => {
  try {
    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user._id, status: 'failed' },
      {
        $set: { status: 'scheduled', runAt: new Date(), run_at: new Date(), result: null },
        $unset: { completedAt: 1, startedAt: 1, processingDuration: 1, schedulingDelay: 1, totalLatency: 1 },
      },
      { new: true, projection: jobView },
    );
    if (!job) {
      res.status(409);
      throw new Error('Only failed jobs can be retried.');
    }
    res.json({ success: true, message: 'Job queued for another attempt.', data: { job } });
  } catch (error) {
    next(error);
  }
};

export const deleteJob = async (req, res, next) => {
  try {
    const job = await Job.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!job) {
      res.status(404);
      throw new Error('Job not found.');
    }
    if (['queued', 'running'].includes(job.status)) {
      res.status(409);
      throw new Error('Queued or running jobs cannot be deleted.');
    }
    await job.deleteOne();
    res.json({ success: true, message: 'Job deleted.' });
  } catch (error) {
    next(error);
  }
};





