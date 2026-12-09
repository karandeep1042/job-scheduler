import Job from "../models/Job.js";

import {
    executeHttpRequest
} from "../executors/executor.js";

import {
    claimJob
} from "./jobLease.js";

export async function processJob(jobId, workerId) {

    // Atomically acquire execution lease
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

    console.log(
        `[Worker ${workerId}] Attempt: ${job.attemptCount}`
    );

    console.log(
        `[Worker ${workerId}] Lease expires: ${job.leaseExpiresAt}`
    );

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

            leaseExpiresAt: {
                $eq: job.leaseExpiresAt,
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

        console.warn(
            `[Worker ${workerId}] Execution ownership lost`
        );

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
}