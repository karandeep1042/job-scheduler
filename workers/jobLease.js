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
                leaseExpiresAt,
                lastHeartbeatAt: now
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

export async function renewLease(
    jobId,
    workerId,
    attemptCount
) {

    const now = new Date();

    const leaseExpiresAt = new Date(
        now.getTime() + WORKER_CONFIG.LEASE_DURATION
    );

    const result = await Job.updateOne(
        {
            _id: jobId,

            status: "running",

            workerId,

            attemptCount,

            leaseExpiresAt: {
                $gt: now
            }
        },
        {
            $set: {
                lastHeartbeatAt: now,
                leaseExpiresAt
            }
        }
    );

    return result.matchedCount === 1;
}

export function startHeartbeat(
    jobId,
    workerId,
    attemptCount
) {

    let timer;

    let stopped = false;

    let ownershipLost = false;

    async function heartbeat() {

        if (stopped) {
            return;
        }

        try {

            const renewed = await renewLease(
                jobId,
                workerId,
                attemptCount
            );

            if (!renewed) {

                ownershipLost = true;
                stopped = true;

                console.warn(
                    `[Heartbeat] Ownership lost: ${jobId}`
                );

                return;
            }

            console.log(
                `[Heartbeat] Lease renewed: ${jobId}`
            );

        } catch (error) {

            ownershipLost = true;
            stopped = true;

            console.error(
                `[Heartbeat] Renewal failed: ${jobId}`,
                error
            );

            return;
        }

        if (!stopped) {

            timer = setTimeout(
                heartbeat,
                WORKER_CONFIG.HEARTBEAT_INTERVAL
            );
        }
    }

    timer = setTimeout(
        heartbeat,
        WORKER_CONFIG.HEARTBEAT_INTERVAL
    );

    return {

        stop() {

            stopped = true;

            clearTimeout(timer);
        },

        hasLostOwnership() {

            return ownershipLost;
        }
    };
}