import Job from "../models/Job.js";

import {
    executeHttpRequest
} from "../executors/executor.js";

import {
    claimJob,
    startHeartbeat
} from "./jobLease.js";

import {
    injectFault
} from "../utils/faultInjector.js";

import {
    FAULT_POINTS
} from "../config/faultPoints.js";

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

    const fencingToken = job.fencingToken;

    injectFault(
        FAULT_POINTS.AFTER_LEASE_CLAIM,
        {
            jobId,
            workerId,
            fencingToken
        }
    );

    console.log(
        `[Worker ${workerId}] Processing ${jobId} | ` +
        `Attempt: ${job.attemptCount} | ` +
        `Token: ${fencingToken}`
    );

    console.log(
        `[Worker ${workerId}] Processing ${jobId}`
    );

    const heartbeat = startHeartbeat(
        jobId,
        workerId,
        fencingToken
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

        injectFault(
            FAULT_POINTS.AFTER_HTTP_EXECUTION,
            {
                jobId,
                workerId,
                fencingToken,
                status
            }
        );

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

                fencingToken,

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

            console.warn(
                `[Worker ${workerId}] Stale ownership: ${jobId} | ` +
                `Token: ${fencingToken}`
            );

            return {
                shouldAck: false,
                reason: "ownership_lost"
            };
        }

        injectFault(
            FAULT_POINTS.AFTER_RESULT_PERSISTED,
            {
                jobId,
                workerId,
                fencingToken,
                status
            }
        );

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