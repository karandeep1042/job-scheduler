import { randomUUID } from "node:crypto";
import redisClient from "../config/redis.js";
import jobQueue from "../queues/jobQueue.js";
import { processJob } from "./worker.js";
import { WORKER_CONFIG } from "../config/workerConfig.js";
import { injectFault } from "../utils/faultInjector.js";
import { FAULT_POINTS } from "../config/faultPoints.js";

const {
    CONCURRENCY,
    POLLING_INTERVAL,
    RECOVERY_MIN_IDLE,
    RECOVERY_INTERVAL
} = WORKER_CONFIG;

const INSTANCE_ID = randomUUID();

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function startWorker(workerId) {

    const consumerName = `${INSTANCE_ID}-worker-${workerId}`;

    const workerClient = redisClient.duplicate();

    workerClient.on("error", (error) => {
        console.error(
            `[Worker ${workerId}] Redis error:`,
            error
        );
    });

    await workerClient.connect();

    console.log(`[Worker ${workerId}] Started`);

    let recoveryCursor = "0-0";
    let lastRecoveryCheck = 0;

    while (true) {
        try {
            let message = null;

            const now = Date.now();

            if (
                now - lastRecoveryCheck >= RECOVERY_INTERVAL
            ) {

                lastRecoveryCheck = now;

                const recovered = await jobQueue.reclaimPending(
                    workerClient,
                    consumerName,
                    RECOVERY_MIN_IDLE,
                    recoveryCursor
                );

                recoveryCursor = recovered.nextCursor;

                if (recovered.messages.length > 0) {

                    message = recovered.messages[0];

                    console.log(
                        `[Worker ${workerId}] Recovered job:`,
                        message.jobId
                    );
                }
            }

            if (!message) {
                message = await jobQueue.dequeue(
                    workerClient,
                    consumerName
                );
            }

            if (!message) {
                continue;
            }

            const { messageId, jobId } = message;

            injectFault(
                FAULT_POINTS.AFTER_MESSAGE_RECEIVED,
                {
                    jobId,
                    messageId,
                    consumerName
                }
            );

            console.log(
                `[Worker ${workerId}] Received ${jobId}`
            );

            const result = await processJob(jobId, consumerName);

            if (result.shouldAck) {
                const { acknowledged, deleted } =
                    await jobQueue.acknowledge(messageId);

                console.log(
                    `[${consumerName}] Message: ${messageId} | ` +
                    `ACK: ${acknowledged} | ` +
                    `Deleted: ${deleted}`
                );

                injectFault(
                    FAULT_POINTS.AFTER_ACK,
                    {
                        jobId,
                        messageId,
                        consumerName,
                        acknowledged,
                        deleted
                    }
                );
            } else {
                console.warn(
                    `[${consumerName}] Message left pending:`,
                    messageId,
                    result.reason
                );
            }

        } catch (error) {
            console.error(
                `[Worker ${workerId}] Error:`,
                error
            );

            await sleep(POLLING_INTERVAL);
        }
    }
}

export function startWorkerPool() {
    console.log(
        `[Worker Pool] Starting ${CONCURRENCY} workers`
    );

    for (let i = 0; i < CONCURRENCY; i++) {
        startWorker(i + 1).catch(error => {
            console.error("Worker stopped:", error);
        });
    }
}
