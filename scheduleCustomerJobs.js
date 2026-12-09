import connectDB from './config/db.js';
import Job from './models/Job.js';

async function scheduleJobs() {
    await connectDB();

    // Schedule 2 minutes from now
    const runAtDate = new Date(Date.now() + 2 * 60 * 1000);

    console.log(`Scheduling 20 jobs to run at ${runAtDate.toISOString()}...`);

    const jobs = [];
    for (let i = 1; i <= 20; i++) {
        jobs.push({
            job_name: `customer-job-future-${i}`,
            run_at: runAtDate,
            runAt: runAtDate,
            status: 'scheduled',
            execution: {
                url: 'http://localhost:6000/send-email',
                callback_url: 'http://localhost:6000/send-email',
                method: 'POST',
                callback_url_method: 'POST',
                payload: { jobIndex: i, message: `Hello from future customer job #${i}` },
                callback_url_payload: { jobIndex: i, message: `Hello from future customer job #${i}` }
            }
        });
    }

    const createdJobs = await Job.insertMany(jobs);
    console.log(`Successfully scheduled ${createdJobs.length} jobs to run at ${runAtDate.toISOString()}!`);
    
    process.exit(0);
}

scheduleJobs().catch(err => {
    console.error("Error scheduling jobs:", err);
    process.exit(1);
});







