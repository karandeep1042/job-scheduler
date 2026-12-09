import Job from "../models/Job.js";

import {
    WORKER_CONFIG
} from "../config/workerConfig.js";

export async function claimJob(jobId, workerId) {

    const now = new Date();

    const leaseExpiresAt = new Date(
        now.getTime() + WORKER_CONFIG.LEASE_DURATION
    );

    return await Job.findOneAndUpdate(
        {
            _id: jobId,

            $or: [
                {
                    status: "queued"
                },
                {
                    status: "running",

                    leaseExpiresAt: {
                        $lte: now
                    }
                }
            ]
        },
        {
            $set: {
                status: "running",
                workerId,
                startedAt: now,
                leaseExpiresAt
            },

            $inc: {
                attemptCount: 1
            }
        },
        {
            returnDocument: "after"
        }
    );
}