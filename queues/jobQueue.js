import redisClient, {
    STREAM_KEY,
    GROUP_NAME
} from "../config/redis.js";
import {
    ACKNOWLEDGE_AND_DELETE_SCRIPT
} from "./scripts/acknowledgeAndDelete.js";

class JobQueue {
    constructor(maxSize = 100) {
        this.streamKey = STREAM_KEY;
        this.groupName = GROUP_NAME;
        this.maxSize = maxSize;
    }

    async enqueue(jobId) {
        return await redisClient.xAdd(
            this.streamKey,
            "*",
            {
                jobId: jobId.toString()
            }
        );
    }

    async dequeue(client, consumerName) {
        const result = await client.xReadGroup(
            this.groupName,
            consumerName,
            {
                key: this.streamKey,
                id: ">"
            },
            {
                COUNT: 1,
                BLOCK: 5000
            }
        );

        if (!result?.length) {
            return null;
        }

        const message = result[0].messages[0];

        if (!message) {
            return null;
        }

        return {
            messageId: message.id,
            jobId: message.message.jobId
        };
    }

    async reclaimPending(
        client,
        consumerName,
        minIdleTime = 30000,
        cursor = "0-0"
    ) {
        const result = await client.xAutoClaim(
            this.streamKey,
            this.groupName,
            consumerName,
            minIdleTime,
            cursor,
            {
                COUNT: 1
            }
        );

        return {
            nextCursor: result.nextId,

            messages: (result.messages || [])
                .filter(message => message?.message?.jobId)
                .map(message => ({
                    messageId: message.id,
                    jobId: message.message.jobId
                }))
        };
    }

    async acknowledge(messageId) {

        const result = await redisClient.eval(
            ACKNOWLEDGE_AND_DELETE_SCRIPT,
            {
                keys: [
                    this.streamKey
                ],

                arguments: [
                    this.groupName,
                    messageId
                ]
            }
        );

        const [acknowledged, deleted] = result;

        if (acknowledged === 1 && deleted === 0) {

            console.warn(
                `[Job Queue] Acknowledged message ` +
                `${messageId}, but payload was already missing`
            );
        }

        return {
            acknowledged,
            deleted
        };
    }

    async getQueueStats() {
        const groups = await redisClient.xInfoGroups(
            this.streamKey
        );

        const group = groups.find(
            group => group.name === this.groupName
        );

        if (!group) {
            throw new Error("Consumer group not found");
        }

        if (group.lag == null) {
            throw new Error("Consumer group lag unavailable");
        }

        return {
            pending: group.pending,
            waiting: group.lag,
            outstanding: group.pending + group.lag,
            consumers: group.consumers
        };
    }

    async size() {
        const stats = await this.getQueueStats();

        return stats.outstanding;
    }

    async isFull() {
        return (await this.size()) >= this.maxSize;
    }
}

const jobQueue = new JobQueue(100);

export default jobQueue;