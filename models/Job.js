import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  job_name: {
    type: String,
    required: [true, 'Job name is required'],
    trim: true,
    index: true,
  },
  runAt: {
    type: Date,
    required: [true, 'Run at time is required'],
    index: true,
  },
  run_at: {
    type: Date,
  },
  status: {
    type: String,
    default: 'queued',
    index: true,
    enum: ['queued', 'scheduled', 'running', 'completed', 'failed', 'cancelled'],
  },
  queued_at: {
    type: Date,
    default: Date.now,
  },
  queuedAt: {
    type: Date,
  },
  startedAt: {
    type: Date,
  },
  completedAt: {
    type: Date,
  },
  schedulingDelay: {
    type: Number, // in milliseconds
  },
  processingDuration: {
    type: Number, // in milliseconds
  },
  totalLatency: {
    type: Number, // in milliseconds
  },
  result: {
    type: mongoose.Schema.Types.Mixed,
  },
  execution: {
    callback_url: {
      type: String,
      trim: true,
    },
    url: {
      type: String,
      trim: true,
    },
    callback_url_method: {
      type: String,
      uppercase: true,
      default: 'POST',
    },
    method: {
      type: String,
      uppercase: true,
    },
    callback_url_payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  workerId: {
    type: String,
    default: null,
  },

  leaseExpiresAt: {
    type: Date,
    default: null,
  },

  attemptCount: {
    type: Number,
    default: 0,
  },

  lastHeartbeatAt: {
    type: Date,
    default: null,
  },

  fencingToken: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
});

// Applied requested index
jobSchema.index({
  status: 1,
  runAt: 1
});

jobSchema.index({
  status: 1,
  leaseExpiresAt: 1
});

// Compound index for optimal scheduling range queries and sorting
jobSchema.index({ runAt: 1, job_name: 1 });
jobSchema.index({ ownerId: 1, createdAt: -1 });

const Job = mongoose.model('Job', jobSchema);

Job.createIndexes().catch((err) => {
  console.error('Error creating indexes on jobs collection:', err);
});

export default Job;



