import { promises as fs } from "fs";
import path from "path";

/**
 * File Manager utility for MCP server
 * Handles file operations with proper error handling
 */
export class FileManager {
  constructor() {
    this.cache = new Map();
    this.cacheTimeout = 30000; // 30 seconds
  }

  /**
   * Read file content with caching
   */
  async readFile(filePath) {
    try {
      // Check cache first
      const cacheKey = this.normalizePath(filePath);
      const cached = this.cache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.content;
      }

      // Read from file system
      const absolutePath = path.resolve(filePath);
      const content = await fs.readFile(absolutePath, "utf8");

      // Cache the content
      this.cache.set(cacheKey, {
        content,
        timestamp: Date.now(),
      });

      return content;
    } catch (error) {
      throw new Error(`Failed to read file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Write file content
   */
  async writeFile(filePath, content) {
    try {
      const absolutePath = path.resolve(filePath);
      const dir = path.dirname(absolutePath);

      // Ensure directory exists
      await fs.mkdir(dir, { recursive: true });

      // Write file
      await fs.writeFile(absolutePath, content, "utf8");

      // Update cache
      const cacheKey = this.normalizePath(filePath);
      this.cache.set(cacheKey, {
        content,
        timestamp: Date.now(),
      });

      return true;
    } catch (error) {
      throw new Error(`Failed to write file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Check if file exists
   */
  async fileExists(filePath) {
    try {
      const absolutePath = path.resolve(filePath);
      await fs.access(absolutePath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get file statistics
   */
  async getFileStats(filePath) {
    try {
      const absolutePath = path.resolve(filePath);
      const stats = await fs.stat(absolutePath);

      return {
        size: stats.size,
        created: stats.birthtime,
        modified: stats.mtime,
        accessed: stats.atime,
        isDirectory: stats.isDirectory(),
        isFile: stats.isFile(),
      };
    } catch (error) {
      throw new Error(
        `Failed to get file stats for ${filePath}: ${error.message}`,
      );
    }
  }

  /**
   * List directory contents
   */
  async listDirectory(dirPath, options = {}) {
    try {
      const absolutePath = path.resolve(dirPath);
      const items = await fs.readdir(absolutePath, { withFileTypes: true });

      const result = [];

      for (const item of items) {
        const itemPath = path.join(absolutePath, item.name);
        const itemInfo = {
          name: item.name,
          path: itemPath,
          isDirectory: item.isDirectory(),
          isFile: item.isFile(),
        };

        // Add file stats if requested
        if (options.includeStats) {
          try {
            const stats = await this.getFileStats(itemPath);
            itemInfo.stats = stats;
          } catch {
            itemInfo.stats = null;
          }
        }

        // Filter by file extensions if specified
        if (options.extensions && item.isFile()) {
          const ext = path.extname(item.name).toLowerCase();
          if (!options.extensions.includes(ext)) {
            continue;
          }
        }

        result.push(itemInfo);
      }

      // Sort results
      if (options.sort) {
        result.sort((a, b) => {
          if (options.sort === "name") {
            return a.name.localeCompare(b.name);
          } else if (options.sort === "modified" && a.stats && b.stats) {
            return b.stats.modified - a.stats.modified;
          } else if (options.sort === "size" && a.stats && b.stats) {
            return b.stats.size - a.stats.size;
          }
          return 0;
        });
      }

      return result;
    } catch (error) {
      throw new Error(`Failed to list directory ${dirPath}: ${error.message}`);
    }
  }

  /**
   * Find files matching a pattern
   */
  async findFiles(dirPath, pattern, options = {}) {
    try {
      const results = [];
      const maxDepth = options.maxDepth || 10;

      await this.findFilesRecursive(
        dirPath,
        pattern,
        results,
        0,
        maxDepth,
        options,
      );

      return results;
    } catch (error) {
      throw new Error(`Failed to find files in ${dirPath}: ${error.message}`);
    }
  }

  /**
   * Recursive file finder helper
   */
  async findFilesRecursive(
    dirPath,
    pattern,
    results,
    currentDepth,
    maxDepth,
    options,
  ) {
    if (currentDepth >= maxDepth) {
      return;
    }

    try {
      const items = await this.listDirectory(dirPath, { includeStats: true });

      for (const item of items) {
        if (item.isFile) {
          // Check if file matches pattern
          if (this.matchesPattern(item.name, pattern)) {
            results.push({
              path: item.path,
              name: item.name,
              stats: item.stats,
              depth: currentDepth,
            });
          }
        } else if (
          item.isDirectory &&
          !this.isIgnoredDirectory(item.name, options)
        ) {
          // Recursively search subdirectories
          await this.findFilesRecursive(
            item.path,
            pattern,
            results,
            currentDepth + 1,
            maxDepth,
            options,
          );
        }
      }
    } catch (error) {
      // Skip directories we can't read
      console.warn(
        `Warning: Could not read directory ${dirPath}: ${error.message}`,
      );
    }
  }

  /**
   * Check if filename matches pattern
   */
  matchesPattern(filename, pattern) {
    if (typeof pattern === "string") {
      // Simple glob pattern matching
      const regexPattern = pattern
        .replace(/\./g, "\\.")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".");

      const regex = new RegExp(`^${regexPattern}$`, "i");
      return regex.test(filename);
    } else if (pattern instanceof RegExp) {
      return pattern.test(filename);
    }

    return false;
  }

  /**
   * Check if directory should be ignored
   */
  isIgnoredDirectory(dirName, options) {
    const defaultIgnored = [
      "node_modules",
      ".git",
      ".svn",
      ".hg",
      "dist",
      "build",
      "coverage",
      ".nyc_output",
      ".tmp",
      "temp",
      ".cache",
    ];

    const ignored = options.ignoreDirectories || defaultIgnored;
    return ignored.includes(dirName) || dirName.startsWith(".");
  }

  /**
   * Copy file
   */
  async copyFile(sourcePath, destPath) {
    try {
      const absoluteSource = path.resolve(sourcePath);
      const absoluteDest = path.resolve(destPath);

      // Ensure destination directory exists
      const destDir = path.dirname(absoluteDest);
      await fs.mkdir(destDir, { recursive: true });

      // Copy file
      await fs.copyFile(absoluteSource, absoluteDest);

      return true;
    } catch (error) {
      throw new Error(
        `Failed to copy file from ${sourcePath} to ${destPath}: ${error.message}`,
      );
    }
  }

  /**
   * Move/rename file
   */
  async moveFile(sourcePath, destPath) {
    try {
      const absoluteSource = path.resolve(sourcePath);
      const absoluteDest = path.resolve(destPath);

      // Ensure destination directory exists
      const destDir = path.dirname(absoluteDest);
      await fs.mkdir(destDir, { recursive: true });

      // Move file
      await fs.rename(absoluteSource, absoluteDest);

      // Update cache
      const sourceCacheKey = this.normalizePath(sourcePath);
      const destCacheKey = this.normalizePath(destPath);

      if (this.cache.has(sourceCacheKey)) {
        const cached = this.cache.get(sourceCacheKey);
        this.cache.set(destCacheKey, cached);
        this.cache.delete(sourceCacheKey);
      }

      return true;
    } catch (error) {
      throw new Error(
        `Failed to move file from ${sourcePath} to ${destPath}: ${error.message}`,
      );
    }
  }

  /**
   * Delete file
   */
  async deleteFile(filePath) {
    try {
      const absolutePath = path.resolve(filePath);
      await fs.unlink(absolutePath);

      // Remove from cache
      const cacheKey = this.normalizePath(filePath);
      this.cache.delete(cacheKey);

      return true;
    } catch (error) {
      throw new Error(`Failed to delete file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Create directory
   */
  async createDirectory(dirPath) {
    try {
      const absolutePath = path.resolve(dirPath);
      await fs.mkdir(absolutePath, { recursive: true });
      return true;
    } catch (error) {
      throw new Error(
        `Failed to create directory ${dirPath}: ${error.message}`,
      );
    }
  }

  /**
   * Delete directory
   */
  async deleteDirectory(dirPath, options = {}) {
    try {
      const absolutePath = path.resolve(dirPath);
      await fs.rmdir(absolutePath, {
        recursive: options.recursive || false,
        force: options.force || false,
      });
      return true;
    } catch (error) {
      throw new Error(
        `Failed to delete directory ${dirPath}: ${error.message}`,
      );
    }
  }

  /**
   * Watch file for changes
   */
  watchFile(filePath, callback) {
    try {
      const absolutePath = path.resolve(filePath);
      const watcher = fs.watch(absolutePath, (eventType, filename) => {
        // Clear cache on file change
        const cacheKey = this.normalizePath(filePath);
        this.cache.delete(cacheKey);

        callback(eventType, filename);
      });

      return watcher;
    } catch (error) {
      throw new Error(`Failed to watch file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Get file content as stream
   */
  createReadStream(filePath, options = {}) {
    try {
      const absolutePath = path.resolve(filePath);
      return fs.createReadStream(absolutePath, options);
    } catch (error) {
      throw new Error(
        `Failed to create read stream for ${filePath}: ${error.message}`,
      );
    }
  }

  /**
   * Create write stream
   */
  createWriteStream(filePath, options = {}) {
    try {
      const absolutePath = path.resolve(filePath);

      // Ensure directory exists
      const dir = path.dirname(absolutePath);
      fs.mkdir(dir, { recursive: true });

      return fs.createWriteStream(absolutePath, options);
    } catch (error) {
      throw new Error(
        `Failed to create write stream for ${filePath}: ${error.message}`,
      );
    }
  }

  /**
   * Normalize file path for caching
   */
  normalizePath(filePath) {
    return path.resolve(filePath).replace(/\\/g, "/");
  }

  /**
   * Clear file cache
   */
  clearCache() {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      memoryUsage: this.estimateCacheMemoryUsage(),
    };
  }

  /**
   * Estimate cache memory usage
   */
  estimateCacheMemoryUsage() {
    let totalBytes = 0;

    for (const [key, value] of this.cache.entries()) {
      totalBytes += Buffer.byteLength(key, "utf8");
      totalBytes += Buffer.byteLength(value.content, "utf8");
      totalBytes += 8; // timestamp
    }

    return totalBytes;
  }

  /**
   * Clean expired cache entries
   */
  cleanCache() {
    const now = Date.now();
    const keysToDelete = [];

    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > this.cacheTimeout) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach((key) => this.cache.delete(key));

    return keysToDelete.length;
  }

  /**
   * Get relative path from base directory
   */
  getRelativePath(filePath, basePath = import.meta.dirname || ".") {
    return path.relative(basePath, filePath);
  }

  /**
   * Join paths safely
   */
  joinPaths(...paths) {
    return path.join(...paths);
  }

  /**
   * Get file extension
   */
  getExtension(filePath) {
    return path.extname(filePath).toLowerCase();
  }

  /**
   * Get filename without extension
   */
  getBasename(filePath, ext) {
    return path.basename(filePath, ext);
  }

  /**
   * Get directory name
   */
  getDirname(filePath) {
    return path.dirname(filePath);
  }
}
