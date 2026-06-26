import { getPoolStats } from './prisma';
import logger from './logger';

const log = logger.child({ module: 'circuitBreaker' });

// Determine whether to open circuit based on DB pool waitingCount or env overrides
export function shouldOpenCircuit() {
  try {
    const threshold = parseInt(process.env.DB_POOL_BREAKER_WAITING_COUNT || '20', 10);
    const stats = getPoolStats();
    const waiting = stats && stats.waitingCount ? stats.waitingCount : 0;
    if (waiting >= threshold) {
      return { open: true, reason: `waitingCount:${waiting}>=${threshold}` };
    }
    return { open: false };
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to evaluate circuit breaker');
    return { open: false };
  }
}

const circuitBreaker = { shouldOpenCircuit };
export default circuitBreaker;
