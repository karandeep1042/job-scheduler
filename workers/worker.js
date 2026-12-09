import Job from '../models/Job.js';
import { executeHttpRequest } from '../executors/executor.js';

export async function processJob(jobId) {

    // Atomically claim a queued job
    const job = await Job.findOneAndUpdate(
        {
            _id: jobId,
            status: "queued"
        },
        {
            $set: {
                status: "running",
                startedAt: new Date()
            }
        },
        {
            returnDocument: "after"
        }
    );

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

    console.log(`[Worker] Processing ${jobId}`);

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
    const startedAt = job.startedAt ? new Date(job.startedAt) : completedAt;
    const runAt = job.runAt ? new Date(job.runAt) : completedAt;

    const schedulingDelay = startedAt.getTime() - runAt.getTime();
    const processingDuration = completedAt.getTime() - startedAt.getTime();
    const totalLatency = completedAt.getTime() - runAt.getTime();

    const updateResult = await Job.updateOne(
        {
            _id: jobId,
            status: "running"
        },
        {
            $set: {
                status,
                result,
                completedAt,
                schedulingDelay,
                processingDuration,
                totalLatency
            }
        }
    );

    if (updateResult.matchedCount !== 1) {
        return {
            shouldAck: false,
            reason: "result_not_persisted"
        };
    }

    console.log(`[Worker] ${jobId}: ${status} | Delay: ${schedulingDelay}ms | Duration: ${processingDuration}ms | Latency: ${totalLatency}ms`);

    return {
        shouldAck: true,
        reason: status
    };

}