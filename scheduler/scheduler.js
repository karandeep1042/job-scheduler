import Job from "../models/Job.js";
import jobQueue from "../queues/jobQueue.js";
import {
    injectFault
} from "../utils/faultInjector.js";

import {
    FAULT_POINTS
} from "../config/faultPoints.js";

const POLLING_INTERVAL = 1000;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function findDueJob() {
    return await Job.findOneAndUpdate(
        {
            status: "scheduled",
            runAt: {
                $lte: new Date()
            }
        },
        {
            $set: {
                status: "queued",
                queued_at: new Date(),
                queuedAt: new Date()
            }
        },
        {
            returnDocument: 'after',
            sort: {
                runAt: 1
            }
        }
    );
}

export async function startScheduler() {
    console.log("[Scheduler] Started");

    while (true) {
        try {
            // Apply backpressure
            if (await jobQueue.isFull()) {
                await sleep(POLLING_INTERVAL);
                continue;
            }

            const job = await findDueJob();

            if (!job) {
                await sleep(POLLING_INTERVAL);
                continue;
            }

            injectFault(
                FAULT_POINTS.AFTER_SCHEDULER_CLAIM,
                {
                    jobId: job._id.toString()
                }
            );


            // Add job ID to queue
            const messageId = await jobQueue.enqueue(
                job._id.toString()
            );

            if (messageId != null) {

                injectFault(
                    FAULT_POINTS.AFTER_REDIS_PUBLISH,
                    {
                        jobId: job._id.toString(),
                        messageId
                    }
                );
            }

            console.log(
                `[Scheduler] Published job ${job._id}`
            );

            console.log(
                `[Scheduler] Message ID: ${messageId}`
            );

            if (messageId === undefined || messageId === null) {
                await Job.updateOne(
                    {
                        _id: job._id,
                        status: "queued"
                    },
                    {
                        $set: { status: "scheduled" },
                        $unset: { queuedAt: 1 }
                    }
                );

                await sleep(POLLING_INTERVAL);
                continue;
            }

            console.log(
                `[Scheduler] Queued job: ${job._id}`
            );

        } catch (error) {
            console.error("[Scheduler]", error);

            await sleep(POLLING_INTERVAL);
        }
    }
}
