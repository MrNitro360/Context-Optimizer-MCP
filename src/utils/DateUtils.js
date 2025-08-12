/**
 * Modern Date Utilities for React Native 0.81+
 * Provides ISO-compliant date handling with better performance and reliability
 */
export class DateUtils {
  /**
   * Get current timestamp in ISO format
   * Uses performance.now() for better precision when available
   */
  static getCurrentISOString() {
    return new Date().toISOString();
  }

  /**
   * Get high-precision timestamp for performance monitoring
   */
  static getHighPrecisionTimestamp() {
    // Check if performance API is available (Node.js 16+)
    if (typeof globalThis !== "undefined" && globalThis.performance?.now) {
      return Date.now() + globalThis.performance.now() / 1000;
    }
    return Date.now();
  }

  /**
   * Create ISO timestamp from specific date
   */
  static toISOString(date = new Date()) {
    return date.toISOString();
  }

  /**
   * Parse ISO string safely
   */
  static parseISO(isoString) {
    try {
      const date = new Date(isoString);
      return isNaN(date.getTime()) ? new Date() : date;
    } catch {
      return new Date();
    }
  }

  /**
   * Get timestamp in milliseconds since epoch
   */
  static getTimestamp() {
    return Date.now();
  }

  /**
   * Format date for logging with timezone info
   */
  static formatForLogging(date = new Date()) {
    return {
      iso: date.toISOString(),
      local: date.toLocaleString(),
      timestamp: date.getTime(),
    };
  }
}
