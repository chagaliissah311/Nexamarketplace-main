import { NextResponse } from 'next/server';
import { getPoolStats } from '@/lib/prisma';
import { requireAdmin } from '@/lib/adminAuth';
import logger from '@/lib/logger';

const log = logger.child({ route: '/api/metrics' });

export const dynamic = 'force-dynamic';

function gaugeLine(name, value, labels = {}) {
  const labelStr = Object.keys(labels).length
    ? '{' + Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(',') + '}'
    : '';
  return `${name}${labelStr} ${value}`;
}

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    log.warn({ reason: admin.reason }, 'Blocked metrics access');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const stats = getPoolStats();
  const uptime = process.uptime();
  const mem = process.memoryUsage();

  const lines = [];
  lines.push('# HELP nexa_db_pool_total Total DB pool connections');
  lines.push('# TYPE nexa_db_pool_total gauge');
  lines.push(gaugeLine('nexa_db_pool_total', stats.totalCount || 0));

  lines.push('# HELP nexa_db_pool_idle Idle DB pool connections');
  lines.push('# TYPE nexa_db_pool_idle gauge');
  lines.push(gaugeLine('nexa_db_pool_idle', stats.idleCount || 0));

  lines.push('# HELP nexa_db_pool_waiting Waiting requests for DB connections');
  lines.push('# TYPE nexa_db_pool_waiting gauge');
  lines.push(gaugeLine('nexa_db_pool_waiting', stats.waitingCount || 0));

  lines.push('# HELP process_uptime_seconds Process uptime in seconds');
  lines.push('# TYPE process_uptime_seconds gauge');
  lines.push(gaugeLine('process_uptime_seconds', uptime));

  lines.push('# HELP process_memory_rss_bytes Process RSS memory in bytes');
  lines.push('# TYPE process_memory_rss_bytes gauge');
  lines.push(gaugeLine('process_memory_rss_bytes', mem.rss || 0));

  return new NextResponse(lines.join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'text/plain; version=0.0.4' } });
}
