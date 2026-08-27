import redis, { hasRedis } from './redisClient';
import logger from './logger';

const log = logger.child({ module: 'jobQueue' });

// Job states
export const JOB_STATES = {
  PENDING: 'pending',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  FAILED: 'failed',
  DELAYED: 'delayed',
};

// Job priorities
export const JOB_PRIORITY = {
  LOW: 10,
  NORMAL: 5,
  HIGH: 1,
  CRITICAL: 0,
};

/**
 * Lightweight job queue using Redis
 * Supports:
 * - Async task processing
 * - Retries with exponential backoff
 * - Priority-based execution
 * - Job tracking and state management
 */
class JobQueue {
  constructor() {
    this.handlers = new Map();
    this.isProcessing = false;
  }

  /**
   * Register a job handler
   */
  register(jobType, handler, options = {}) {
    const { maxRetries = 3, timeout = 30000 } = options;
    this.handlers.set(jobType, { handler, maxRetries, timeout });
    log.info({ jobType, maxRetries }, 'Job handler registered');
  }

  /**
   * Add a job to the queue
   */
  async addJob(jobType, data = {}, options = {}) {
    if (!hasRedis) {
      throw new Error('Job queue unavailable');
    }

    const { priority = JOB_PRIORITY.NORMAL, delay = 0, jobId = `${jobType}:${Date.now()}:${Math.random()}` } = options;

    const job = {
      id: jobId,
      type: jobType,
      data,
      state: delay > 0 ? JOB_STATES.DELAYED : JOB_STATES.PENDING,
      priority,
      attempts: 0,
      createdAt: new Date().toISOString(),
      delayUntil: delay > 0 ? new Date(Date.now() + delay).toISOString() : null,
    };

    try {
      // Store job metadata
      await redis.hset(`job:${job.id}`, job);
      
      // Add to queue by priority
      const score = priority - (delay > 0 ? 1000 : 0);
      await redis.zadd(`queue:${jobType}`, { score, member: job.id });
      
      // Track in index
      await redis.lpush(`jobs:${jobType}:list`, job.id);
      
      log.info({ jobId: job.id, jobType }, 'Job added to queue');
      return job.id;
    } catch (err) {
      log.error({ err: err.message, jobType }, 'Failed to add job');
      throw err;
    }
  }

  /**
   * Process jobs for a specific type (call this in a worker/cron)
   */
  async processJobs(jobType, concurrency = 1) {
    if (!hasRedis) return;
    if (this.isProcessing) return;

    this.isProcessing = true;

    try {
      const handler = this.handlers.get(jobType);
      if (!handler) {
        log.warn({ jobType }, 'No handler registered for job type');
        return;
      }

      const maxJobs = concurrency;
      let processed = 0;

      while (processed < maxJobs) {
        // Atomically claim the next job so separate workers cannot execute it twice.
        const claimed = await redis.zpopmin(`queue:${jobType}`, 1);
        if (!claimed || claimed.length === 0) break;
        const first = claimed[0];
        const jobId = typeof first === 'string' ? first : first?.member;
        if (!jobId) break;

        try {
          const jobData = await redis.hgetall(`job:${jobId}`);
          if (!jobData || !jobData.type) {
            // Job doesn't exist, remove from queue
            continue;
          }

          // Check if delay has passed
          if (jobData.delayUntil) {
            const delayUntil = new Date(jobData.delayUntil);
            if (delayUntil > new Date()) {
              await redis.zadd(`queue:${jobType}`, { score: delayUntil.getTime(), member: jobId });
              break;
            }
          }

          // Update job state
          jobData.state = JOB_STATES.ACTIVE;
          jobData.attempts = (parseInt(jobData.attempts) || 0) + 1;
          await redis.hset(`job:${jobId}`, jobData);

          log.info({ jobId, jobType, attempt: jobData.attempts }, 'Processing job');

          // Execute handler with timeout
          const result = await this._executeWithTimeout(
            handler.handler(JSON.parse(jobData.data || '{}')),
            handler.timeout
          );

          // Mark as completed
          jobData.state = JOB_STATES.COMPLETED;
          jobData.completedAt = new Date().toISOString();
          jobData.result = JSON.stringify(result || {});
          await redis.hset(`job:${jobId}`, jobData);
          await redis.zrem(`queue:${jobType}`, jobId);

          log.info({ jobId, jobType }, 'Job completed');
          processed++;
        } catch (err) {
          log.error({ err: err.message, jobId, jobType }, 'Job execution failed');

          // Update attempts
          const jobData = await redis.hgetall(`job:${jobId}`);
          jobData.attempts = (parseInt(jobData.attempts) || 0) + 1;
          jobData.lastError = err.message;

          if (jobData.attempts >= handler.maxRetries) {
            // Mark as failed
            jobData.state = JOB_STATES.FAILED;
            jobData.failedAt = new Date().toISOString();
            await redis.hset(`job:${jobId}`, jobData);
            await redis.zrem(`queue:${jobType}`, jobId);
            
            log.error({ jobId, jobType, attempts: jobData.attempts }, 'Job permanently failed');
          } else {
            // Re-queue with exponential backoff
            const backoffMs = Math.pow(2, jobData.attempts) * 1000;
            jobData.state = JOB_STATES.DELAYED;
            jobData.delayUntil = new Date(Date.now() + backoffMs).toISOString();
            await redis.hset(`job:${jobId}`, jobData);
            
            const newScore = Date.now() + backoffMs;
            await redis.zadd(`queue:${jobType}`, { score: newScore, member: jobId });

            log.info({ jobId, jobType, attempts: jobData.attempts, backoffMs }, 'Job re-queued with backoff');
          }

          processed++;
        }
      }

      log.info({ jobType, processed }, 'Job batch processing complete');
    } catch (err) {
      log.error({ err: err.message }, 'Job processing error');
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId) {
    if (!hasRedis) return null;

    try {
      const job = await redis.hgetall(`job:${jobId}`);
      if (!job || !job.type) return null;
      return {
        ...job,
        data: job.data ? JSON.parse(job.data) : {},
        result: job.result ? JSON.parse(job.result) : null,
      };
    } catch (err) {
      log.error({ err: err.message, jobId }, 'Failed to get job status');
      return null;
    }
  }

  /**
   * Get queue stats
   */
  async getQueueStats(jobType) {
    if (!hasRedis) return null;

    try {
      const pending = await redis.zcard(`queue:${jobType}`);
      const jobs = await redis.lrange(`jobs:${jobType}:list`, 0, 9);
      
      let completed = 0, failed = 0;
      for (const jobId of jobs) {
        const job = await redis.hgetall(`job:${jobId}`);
        if (job.state === JOB_STATES.COMPLETED) completed++;
        if (job.state === JOB_STATES.FAILED) failed++;
      }

      return { pending, completed, failed, recentJobs: jobs.length };
    } catch (err) {
      log.error({ err: err.message, jobType }, 'Failed to get queue stats');
      return null;
    }
  }

  /**
   * Execute function with timeout
   */
  _executeWithTimeout(promise, timeoutMs) {
    return Promise.race([
      promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Job timeout after ${timeoutMs}ms`)), timeoutMs)
      ),
    ]);
  }
}

// Singleton instance
let queue = null;

export function getJobQueue() {
  if (!queue) {
    queue = new JobQueue();
  }
  return queue;
}

export default getJobQueue();
