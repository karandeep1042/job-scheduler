import Job from "../models/Job.js";

import {
    executeHttpRequest
} from "../executors/executor.js";

import {
    claimJob,
    startHeartbeat
} from "./jobLease.js";

export async function processJob(jobId, workerId) {

    const job = await claimJob(jobId, workerId);

    if (!job) {

        const existingJob = await Job.findById(jobId);

        if (!existingJob) {
            return {
                shouldAck: false,
                reason: "job_not_found"
            };
        }

        if (
            existingJob.status === "completed" ||
            existingJob.status === "failed"
        ) {
            return {
                shouldAck: true,
                reason: "already_processed"
            };
        }

        return {
            shouldAck: false,
            reason: `job_is_${existingJob.status}`
        };
    }

    console.log(
        `[Worker ${workerId}] Processing ${jobId}`
    );

    const heartbeat = startHeartbeat(
        jobId,
        workerId,
        job.attemptCount
    );

    try {

        let status;
        let result;

        try {

            const response = await executeHttpRequest(
                job.execution
            );

            status = "completed";

            result = {
                statusCode: response.statusCode
            };

        } catch (error) {

            status = "failed";

            result = {
                statusCode: error.response?.status,
                error: error.message
            };
        }

        // Check whether heartbeat detected ownership loss
        if (heartbeat.hasLostOwnership()) {

            console.warn(
                `[Worker ${workerId}] Ownership lost: ${jobId}`
            );

            return {
                shouldAck: false,
                reason: "ownership_lost"
            };
        }

        const completedAt = new Date();

        const startedAt = job.startedAt
            ? new Date(job.startedAt)
            : completedAt;

        const runAt = job.runAt
            ? new Date(job.runAt)
            : completedAt;

        const schedulingDelay =
            startedAt.getTime() - runAt.getTime();

        const processingDuration =
            completedAt.getTime() - startedAt.getTime();

        const totalLatency =
            completedAt.getTime() - runAt.getTime();

        const updateResult = await Job.updateOne(
            {
                _id: jobId,

                status: "running",

                workerId,

                attemptCount: job.attemptCount,

                leaseExpiresAt: {
                    $gt: new Date()
                }
            },
            {
                $set: {
                    status,
                    result,
                    completedAt,
                    schedulingDelay,
                    processingDuration,
                    totalLatency,
                    leaseExpiresAt: null
                }
            }
        );

        if (updateResult.matchedCount !== 1) {

            return {
                shouldAck: false,
                reason: "ownership_lost"
            };
        }

        console.log(
            `[Worker] ${jobId}: ${status} | ` +
            `Delay: ${schedulingDelay}ms | ` +
            `Duration: ${processingDuration}ms | ` +
            `Latency: ${totalLatency}ms`
        );

        return {
            shouldAck: true,
            reason: status
        };

    } finally {

        heartbeat.stop();
    }
}