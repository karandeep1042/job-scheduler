import { createClient } from "redis";

export const STREAM_KEY = "taskforge:jobs:stream";
export const GROUP_NAME = "taskforge:workers";

const redisClient = createClient({
    url: process.env.REDIS_URL
        || "redis://localhost:6379"
});

redisClient.on("error", (error) => {
    console.error("[Redis] Error:", error);
});

export async function connectRedis() {
    await redisClient.connect();

    console.log("[Redis] Connected");
}

export async function initializeConsumerGroup() {
    try {
        await redisClient.xGroupCreate(
            STREAM_KEY,
            GROUP_NAME,
            "0",
            {
                MKSTREAM: true
            }
        );

        console.log("[Redis] Consumer group created");

    } catch (error) {
        if (error.message.includes("BUSYGROUP")) {
            console.log("[Redis] Consumer group already exists");
            return;
        }

        throw error;
    }
}

export default redisClient;