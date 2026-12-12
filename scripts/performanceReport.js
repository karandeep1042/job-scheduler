import mongoose from "mongoose";
import Job from "../src/models/Job.js";

const batchId = process.argv[2];

if (!batchId) {

    throw new Error(
        "Please provide a load test batch ID"
    );
}

function percentile(values, p) {

    if (!values.length) {
        return null;
    }

    const sorted = [...values].sort((a, b) => a - b);

    const index = Math.max(
        0,
        Math.ceil((p / 100) * sorted.length) - 1
    );

    return sorted[index];
}

function summarize(values) {

    if (!values.length) {
        return null;
    }

    const average =
        values.reduce((sum, value) => sum + value, 0) /
        values.length;

    return {

        average: Math.round(average),

        p50: percentile(values, 50),

        p95: percentile(values, 95),

        p99: percentile(values, 99),

        max: Math.max(...values)
    };
}

async function generateReport() {

    const jobs = await Job.find({

        job_name: {
            $regex: `^load-test-${batchId}-`
        }

    }).lean();

    const terminalJobs = jobs.filter(job =>
        ["completed", "failed"].includes(job.status)
    );

    const statusCounts = {};

    for (const job of jobs) {

        statusCounts[job.status] =
            (statusCounts[job.status] || 0) + 1;
    }

    const schedulingDelays = terminalJobs
        .map(job => job.schedulingDelay)
        .filter(Number.isFinite);

    const processingDurations = terminalJobs
        .map(job => job.processingDuration)
        .filter(Number.isFinite);

    const totalLatencies = terminalJobs
        .map(job => job.totalLatency)
        .filter(Number.isFinite);

    const starts = terminalJobs
        .filter(job => job.startedAt)
        .map(job => new Date(job.startedAt).getTime());

    const ends = terminalJobs
        .filter(job => job.completedAt)
        .map(job => new Date(job.completedAt).getTime());

    let throughput = null;

    if (starts.length && ends.length) {

        const elapsedSeconds =
            (Math.max(...ends) - Math.min(...starts)) /
            1000;

        if (elapsedSeconds > 0) {

            throughput =
                terminalJobs.length / elapsedSeconds;
        }
    }

    console.log("\n--- Job Status ---");

    console.table(statusCounts);

    console.log("\n--- Performance Metrics (ms) ---");

    console.table({

        schedulingDelay: summarize(schedulingDelays),

        processingDuration: summarize(processingDurations),

        totalLatency: summarize(totalLatencies)
    });

    console.log("Total jobs:", jobs.length);

    console.log("Terminal jobs:", terminalJobs.length);

    console.log(
        "Terminal jobs per second:",
        throughput?.toFixed(2) ?? "Unavailable"
    );
}

async function main() {

    try {

        await mongoose.connect(process.env.MONGO_URI);

        await generateReport();

    } finally {

        await mongoose.disconnect();
    }
}

main().catch(console.error);