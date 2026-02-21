import { ConsoleLogger, Injectable, LogLevel } from '@nestjs/common';

@Injectable()
export class JsonLoggerService extends ConsoleLogger {
  constructor() {
    super('App', {
      logLevels: ['log', 'error', 'warn', 'debug', 'verbose', 'fatal'] as LogLevel[],
    });
  }

  override log(message: unknown, context?: string): void {
    this.writeEntry('info', message, context);
  }

  override error(message: unknown, context?: string): void {
    this.writeEntry('error', message, context);
  }

  override warn(message: unknown, context?: string): void {
    this.writeEntry('warn', message, context);
  }

  override debug(message: unknown, context?: string): void {
    this.writeEntry('debug', message, context);
  }

  override verbose(message: unknown, context?: string): void {
    this.writeEntry('verbose', message, context);
  }

  override fatal(message: unknown, context?: string): void {
    this.writeEntry('fatal', message, context);
  }

  private writeEntry(level: string, message: unknown, context?: string): void {
    const payload: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      context: context ?? 'App',
    };

    if (typeof message === 'string') {
      payload.message = message;
    } else if (message && typeof message === 'object' && !Array.isArray(message)) {
      Object.assign(payload, message as Record<string, unknown>);
    } else {
      payload.message = String(message);
    }

    const serialized = JSON.stringify(payload);
    if (level === 'error' || level === 'fatal') {
      process.stderr.write(`${serialized}\n`);
      return;
    }

    process.stdout.write(`${serialized}\n`);
  }
}
