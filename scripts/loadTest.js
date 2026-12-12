import axios from "axios";
import { randomUUID } from "node:crypto";

const API_URL =
    process.env.TASKFORGE_API_URL ||
    "http://localhost:5000/jobs/create-job";

const CUSTOMER_URL =
    "http://localhost:6000";

const TOTAL_JOBS =
    Number(process.env.TOTAL_JOBS || 100);

const JOB_DELAY =
    Number(process.env.JOB_DELAY || 2000);

const REGISTRATION_CONCURRENCY = 10;

const BATCH_ID = randomUUID();

const RUN_AT = new Date(Date.now() + 30000);

let registered = 0;
let failed = 0;
let nextIndex = 0;

async function registerJob(index) {

    const testId = `${BATCH_ID}-${index}`;

    const payload = {

        job_name: `load-test-${testId}`,

        run_at: RUN_AT.toISOString(),

        execution: {

            callback_url:
                `${CUSTOMER_URL}/load-test/${testId}` +
                `?delay=${JOB_DELAY}`,

            callback_url_method: "POST",

            callback_url_payload: {
                testId
            }
        }
    };

    try {

        await axios.post(API_URL, payload, {
            timeout: 10000
        });

        registered++;

    } catch (error) {

        failed++;

        console.error(
            `[Registration Failed] Job ${index}:`,
            error.response?.data || error.message
        );
    }
}

async function registrationWorker() {

    while (nextIndex < TOTAL_JOBS) {

        const index = nextIndex++;

        await registerJob(index);
    }
}

async function main() {

    console.log("Batch ID:", BATCH_ID);
    console.log("Total jobs:", TOTAL_JOBS);
    console.log("Execution time:", JOB_DELAY, "ms");
    console.log("Scheduled for:", RUN_AT);

    const startTime = Date.now();

    await Promise.all(

        Array.from(
            { length: REGISTRATION_CONCURRENCY },

            () => registrationWorker()
        )
    );

    console.log("\n--- Registration Report ---");

    console.log("Registered:", registered);
    console.log("Failed:", failed);

    console.log(
        "Registration duration:",
        Date.now() - startTime,
        "ms"
    );

    console.log("Batch ID:", BATCH_ID);
}

main().catch(console.error);