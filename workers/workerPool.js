import { randomUUID } from "node:crypto";
import redisClient from "../config/redis.js";
import jobQueue from "../queues/jobQueue.js";
import { processJob } from "./worker.js";

const CONCURRENCY = 5;
const POLLING_INTERVAL = 1000;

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

    while (true) {
        try {
            const message = await jobQueue.dequeue(
                workerClient,
                consumerName
            );

            if (!message) {
                continue;
            }

            const { messageId, jobId } = message;

            console.log(
                `[Worker ${workerId}] Received ${jobId}`
            );

            const result = await processJob(jobId);

            if (result.shouldAck) {
                await jobQueue.acknowledge(messageId);
                console.log(
                    `[${consumerName}] ACK: ${messageId}`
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
