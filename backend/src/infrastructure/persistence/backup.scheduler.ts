import { backupAll } from './backup.ts';

export interface BackupSchedulerOptions {
  intervalMs?: number;
  keep?: number;
  directory?: string;
  onError?: (error: unknown) => void;
}

/**
 * Lightweight in-process backup scheduler (no external cron dependency).
 * Runs backupAll() on a fixed interval and logs a concise summary.
 * Call start() at boot and stop() on shutdown.
 */
export class BackupScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastResult: unknown = null;

  constructor(private readonly options: BackupSchedulerOptions = {}) {}

  start(): void {
    if (this.timer) return;
    const intervalMs = this.effectiveIntervalMs();
    if (intervalMs <= 0) {
      console.log('[backup] scheduler disabled (BACKUP_INTERVAL_MIN=0)');
      return;
    }
    console.log(
      `[backup] scheduler started: every ${Math.round(intervalMs / 60000)} min, keep=${this.options.keep ?? 'default'}`,
    );
    this.tick();
    this.timer = setInterval(() => void this.tick(), intervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getLastResult(): unknown {
    return this.lastResult;
  }

  isRunning(): boolean {
    return this.running;
  }

  private effectiveIntervalMs(): number {
    if (this.options.intervalMs !== undefined) return this.options.intervalMs;
    const minutes = Number(process.env.BACKUP_INTERVAL_MIN ?? 60);
    if (!Number.isFinite(minutes) || minutes < 0) return 0;
    return Math.round(minutes * 60 * 1000);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await backupAll({
        keep: this.options.keep,
        directory: this.options.directory,
      });
      this.lastResult = result;
      if (result.ok) {
        console.log(`[backup] completed: ${JSON.stringify(result)}`);
      } else {
        console.warn(`[backup] failed: ${result.error}`);
      }
    } catch (error) {
      if (this.options.onError) this.options.onError(error);
      else console.error('[backup] scheduler error:', error instanceof Error ? error.message : error);
    } finally {
      this.running = false;
    }
  }
}