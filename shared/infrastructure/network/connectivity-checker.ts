/**
 * Connectivity Checker
 * Monitors internet connectivity for offline-capable notification system
 */
import dns from 'dns';
import { EventEmitter } from 'events';
import type { IConnectivityChecker } from '@shared/core/interfaces/notification.interface';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

/**
 * Default DNS hosts to check for connectivity
 */
const DEFAULT_CHECK_HOSTS = ['8.8.8.8', '1.1.1.1', 'dns.google'];

/**
 * Default check interval (30 seconds)
 */
const DEFAULT_CHECK_INTERVAL_MS = 30000;

/**
 * Connectivity Checker Implementation
 * Uses DNS resolution to detect internet connectivity
 */
export class ConnectivityChecker extends EventEmitter implements IConnectivityChecker {
  private lastStatus: boolean = true;
  private checkInterval: NodeJS.Timeout | null = null;
  private isMonitoring: boolean = false;

  constructor(
    private readonly checkHosts: string[] = DEFAULT_CHECK_HOSTS,
    private readonly defaultIntervalMs: number = DEFAULT_CHECK_INTERVAL_MS
  ) {
    super();
  }

  /**
   * Check if internet is available by resolving DNS
   */
  async isOnline(): Promise<boolean> {
    for (const host of this.checkHosts) {
      try {
        await this.resolveHost(host);
        this.updateStatus(true);
        return true;
      } catch {
        // Try next host
        continue;
      }
    }

    this.updateStatus(false);
    return false;
  }

  /**
   * Get last known connectivity status (synchronous)
   */
  getLastKnownStatus(): boolean {
    return this.lastStatus;
  }

  /**
   * Start monitoring connectivity at regular intervals
   */
  startMonitoring(intervalMs: number = this.defaultIntervalMs): void {
    if (this.isMonitoring) {
      logger.debug('Connectivity monitoring already active');
      return;
    }

    this.isMonitoring = true;
    logger.info('Starting connectivity monitoring', { intervalMs });

    // Do initial check
    this.isOnline().catch((error) => {
      logger.error('Initial connectivity check failed', { error });
    });

    // Set up periodic checks
    this.checkInterval = setInterval(async () => {
      try {
        await this.isOnline();
      } catch (error) {
        logger.error('Connectivity check failed', { error });
      }
    }, intervalMs);
  }

  /**
   * Stop monitoring connectivity
   */
  stopMonitoring(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.isMonitoring = false;
    logger.info('Stopped connectivity monitoring');
  }

  /**
   * Subscribe to connectivity changes
   */
  on(event: 'online' | 'offline', listener: () => void): this {
    return super.on(event, listener);
  }

  /**
   * Unsubscribe from connectivity changes
   */
  off(event: 'online' | 'offline', listener: () => void): this {
    return super.off(event, listener);
  }

  /**
   * Resolve a hostname using DNS
   */
  private resolveHost(host: string): Promise<void> {
    return new Promise((resolve, reject) => {
      dns.resolve(host, (error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Update connectivity status and emit events if changed
   */
  private updateStatus(online: boolean): void {
    if (online !== this.lastStatus) {
      this.lastStatus = online;
      const event = online ? 'online' : 'offline';
      logger.info(`Connectivity status changed: ${event}`);
      this.emit(event);
    }
  }
}

/**
 * Singleton instance
 */
let connectivityCheckerInstance: ConnectivityChecker | null = null;

/**
 * Get the connectivity checker instance (singleton)
 */
export function getConnectivityChecker(): ConnectivityChecker {
  if (!connectivityCheckerInstance) {
    connectivityCheckerInstance = new ConnectivityChecker();
  }
  return connectivityCheckerInstance;
}

/**
 * Reset the connectivity checker instance (for testing)
 */
export function resetConnectivityChecker(): void {
  if (connectivityCheckerInstance) {
    connectivityCheckerInstance.stopMonitoring();
    connectivityCheckerInstance = null;
  }
}
