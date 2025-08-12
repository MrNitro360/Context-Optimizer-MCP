import { FileManager } from "../utils/FileManager.js";
import { DateUtils } from "../utils/DateUtils.js";

/**
 * React Native Component for Code Analysis
 * Provides comprehensive code analysis capabilities
 */
export class CodeAnalyzer {
  constructor() {
    this.fileManager = new FileManager();
  }

  /**
   * Analyze code structure and dependencies
   */
  async analyzeStructure({ filePath, includeMetrics = true, maxDepth = 3 }) {
    try {
      const content = await this.fileManager.readFile(filePath);
      const fileExtension = this.getFileExtension(filePath);
      const language = this.detectLanguage(fileExtension);

      const analysis = {
        filePath,
        language,
        fileSize: content.length,
        lineCount: content.split("\n").length,
        structure: {},
        dependencies: {},
        metrics: {},
        timestamp: DateUtils.getCurrentISOString(),
      };

      // Analyze code structure
      analysis.structure = await this.analyzeCodeStructure(content, language);

      // Analyze dependencies
      analysis.dependencies = await this.analyzeDependencies(
        content,
        language,
        maxDepth,
      );

      // Calculate metrics if requested
      if (includeMetrics) {
        analysis.metrics = this.calculateMetrics(content, language);
      }

      return analysis;
    } catch (error) {
      throw new Error(`Code structure analysis failed: ${error.message}`);
    }
  }

  /**
   * Extract key information from code
   */
  async extractKeyInformation({ filePath, extractionType = "all" }) {
    try {
      const content = await this.fileManager.readFile(filePath);
      const language = this.detectLanguage(this.getFileExtension(filePath));

      const extracted = {
        filePath,
        extractionType,
        timestamp: DateUtils.getCurrentISOString(),
      };

      switch (extractionType) {
        case "functions":
          extracted.functions = this.extractFunctions(content, language);
          break;
        case "classes":
          extracted.classes = this.extractClasses(content, language);
          break;
        case "imports":
          extracted.imports = this.extractImports(content, language);
          break;
        case "exports":
          extracted.exports = this.extractExports(content, language);
          break;
        case "all":
        default:
          extracted.functions = this.extractFunctions(content, language);
          extracted.classes = this.extractClasses(content, language);
          extracted.imports = this.extractImports(content, language);
          extracted.exports = this.extractExports(content, language);
          extracted.variables = this.extractVariables(content, language);
          break;
      }

      return extracted;
    } catch (error) {
      throw new Error(`Key information extraction failed: ${error.message}`);
    }
  }

  /**
   * Suggest refactoring opportunities
   */
  async suggestRefactoring({ filePath, refactoringType = "all" }) {
    try {
      const content = await this.fileManager.readFile(filePath);
      const language = this.detectLanguage(this.getFileExtension(filePath));
      const metrics = this.calculateMetrics(content, language);

      const suggestions = {
        filePath,
        refactoringType,
        timestamp: DateUtils.getCurrentISOString(),
        suggestions: [],
      };

      if (refactoringType === "performance" || refactoringType === "all") {
        suggestions.suggestions.push(
          ...this.getPerformanceSuggestions(content, metrics, language),
        );
      }

      if (refactoringType === "readability" || refactoringType === "all") {
        suggestions.suggestions.push(
          ...this.getReadabilitySuggestions(content, metrics, language),
        );
      }

      if (refactoringType === "maintainability" || refactoringType === "all") {
        suggestions.suggestions.push(
          ...this.getMaintainabilitySuggestions(content, metrics, language),
        );
      }

      return suggestions;
    } catch (error) {
      throw new Error(`Refactoring analysis failed: ${error.message}`);
    }
  }

  /**
   * Generate documentation for code
   */
  async generateDocumentation({
    filePath,
    docType = "jsdoc",
    includeExamples = true,
  }) {
    try {
      const content = await this.fileManager.readFile(filePath);
      const language = this.detectLanguage(this.getFileExtension(filePath));
      const structure = await this.analyzeCodeStructure(content, language);

      let documentation = "";

      switch (docType) {
        case "jsdoc":
          documentation = this.generateJSDoc(structure, includeExamples);
          break;
        case "markdown":
          documentation = this.generateMarkdownDoc(structure, includeExamples);
          break;
        case "inline":
          documentation = this.generateInlineDoc(content, structure, language);
          break;
        case "readme":
          documentation = this.generateReadmeDoc(
            structure,
            filePath,
            includeExamples,
          );
          break;
        default:
          documentation = this.generateJSDoc(structure, includeExamples);
      }

      return documentation;
    } catch (error) {
      throw new Error(`Documentation generation failed: ${error.message}`);
    }
  }

  // Helper methods for code analysis
  getFileExtension(filePath) {
    return filePath.split(".").pop().toLowerCase();
  }

  detectLanguage(extension) {
    const languageMap = {
      js: "javascript",
      jsx: "javascript",
      ts: "typescript",
      tsx: "typescript",
      py: "python",
      java: "java",
      cs: "csharp",
      cpp: "cpp",
      c: "c",
      rb: "ruby",
      go: "go",
      rs: "rust",
      php: "php",
      swift: "swift",
      kt: "kotlin",
    };

    return languageMap[extension] || "unknown";
  }

  async analyzeCodeStructure(content, language) {
    const lines = content.split("\n");
    const structure = {
      functions: [],
      classes: [],
      interfaces: [],
      imports: [],
      exports: [],
      variables: [],
      comments: [],
      complexity: 0,
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      const lineNumber = index + 1;

      // Analyze different code constructs
      if (this.isFunctionDefinition(trimmed, language)) {
        structure.functions.push({
          name: this.extractFunctionName(trimmed, language),
          line: lineNumber,
          signature: trimmed,
          complexity: this.calculateLineComplexity(trimmed),
        });
      } else if (this.isClassDefinition(trimmed, language)) {
        structure.classes.push({
          name: this.extractClassName(trimmed, language),
          line: lineNumber,
          signature: trimmed,
        });
      } else if (this.isImportLine(trimmed, language)) {
        structure.imports.push({
          statement: trimmed,
          line: lineNumber,
          module: this.extractModuleName(trimmed, language),
        });
      } else if (this.isExportLine(trimmed, language)) {
        structure.exports.push({
          statement: trimmed,
          line: lineNumber,
          name: this.extractExportName(trimmed, language),
        });
      }

      // Calculate complexity
      structure.complexity += this.calculateLineComplexity(trimmed);
    });

    return structure;
  }

  async analyzeDependencies(content, language, maxDepth) {
    const dependencies = {
      internal: [],
      external: [],
      circular: [],
      depth: 0,
    };

    const imports = this.extractImports(content, language);

    imports.forEach((imp) => {
      if (this.isInternalDependency(imp.module)) {
        dependencies.internal.push(imp);
      } else {
        dependencies.external.push(imp);
      }
    });

    // Basic circular dependency detection (simplified)
    dependencies.circular = this.detectCircularDependencies(
      dependencies.internal,
    );
    dependencies.depth = Math.min(maxDepth, dependencies.internal.length);

    return dependencies;
  }

  calculateMetrics(content, language) {
    const lines = content.split("\n");
    const metrics = {
      linesOfCode: lines.filter((line) => line.trim().length > 0).length,
      commentLines: lines.filter((line) =>
        this.isComment(line.trim(), language),
      ).length,
      functionCount: 0,
      classCount: 0,
      cyclomaticComplexity: 0,
      maintainabilityIndex: 0,
      codeToCommentRatio: 0,
    };

    lines.forEach((line) => {
      const trimmed = line.trim();

      if (this.isFunctionDefinition(trimmed, language)) {
        metrics.functionCount++;
      }

      if (this.isClassDefinition(trimmed, language)) {
        metrics.classCount++;
      }

      metrics.cyclomaticComplexity += this.calculateLineComplexity(trimmed);
    });

    metrics.codeToCommentRatio =
      metrics.commentLines > 0
        ? metrics.linesOfCode / metrics.commentLines
        : metrics.linesOfCode;

    metrics.maintainabilityIndex = this.calculateMaintainabilityIndex(metrics);

    return metrics;
  }

  // Extraction methods
  extractFunctions(content, language) {
    const lines = content.split("\n");
    const functions = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (this.isFunctionDefinition(trimmed, language)) {
        functions.push({
          name: this.extractFunctionName(trimmed, language),
          line: index + 1,
          signature: trimmed,
          parameters: this.extractFunctionParameters(trimmed, language),
        });
      }
    });

    return functions;
  }

  extractClasses(content, language) {
    const lines = content.split("\n");
    const classes = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (this.isClassDefinition(trimmed, language)) {
        classes.push({
          name: this.extractClassName(trimmed, language),
          line: index + 1,
          signature: trimmed,
          extends: this.extractClassExtends(trimmed, language),
        });
      }
    });

    return classes;
  }

  extractImports(content, language) {
    const lines = content.split("\n");
    const imports = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (this.isImportLine(trimmed, language)) {
        imports.push({
          statement: trimmed,
          line: index + 1,
          module: this.extractModuleName(trimmed, language),
          items: this.extractImportItems(trimmed, language),
        });
      }
    });

    return imports;
  }

  extractExports(content, language) {
    const lines = content.split("\n");
    const exports = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (this.isExportLine(trimmed, language)) {
        exports.push({
          statement: trimmed,
          line: index + 1,
          name: this.extractExportName(trimmed, language),
          type: this.extractExportType(trimmed, language),
        });
      }
    });

    return exports;
  }

  extractVariables(content, language) {
    const lines = content.split("\n");
    const variables = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (this.isVariableDeclaration(trimmed, language)) {
        variables.push({
          name: this.extractVariableName(trimmed, language),
          line: index + 1,
          statement: trimmed,
          type: this.extractVariableType(trimmed, language),
        });
      }
    });

    return variables;
  }

  // Pattern matching methods (simplified implementations)
  isFunctionDefinition(line, language) {
    const patterns = {
      javascript: /^(function|const.*=.*=>|async\s+function|\w+\s*\(.*\)\s*{)/,
      typescript: /^(function|const.*=.*=>|async\s+function|\w+\s*\(.*\)\s*{)/,
      python: /^def\s+\w+\s*\(/,
      java: /^(public|private|protected).*\w+\s*\(/,
    };
    return patterns[language]?.test(line) || false;
  }

  isClassDefinition(line, language) {
    const patterns = {
      javascript: /^class\s+\w+/,
      typescript: /^(class|interface)\s+\w+/,
      python: /^class\s+\w+/,
      java: /^(public\s+)?(class|interface)\s+\w+/,
    };
    return patterns[language]?.test(line) || false;
  }

  isImportLine(line, language) {
    const patterns = {
      javascript: /^(import|const.*=.*require)/,
      typescript: /^(import|const.*=.*require)/,
      python: /^(import|from.*import)/,
      java: /^import/,
    };
    return patterns[language]?.test(line) || false;
  }

  isExportLine(line, language) {
    const patterns = {
      javascript: /^export/,
      typescript: /^export/,
      python: /^__all__/,
    };
    return patterns[language]?.test(line) || false;
  }

  isVariableDeclaration(line, language) {
    const patterns = {
      javascript: /^(let|const|var)\s+\w+/,
      typescript: /^(let|const|var)\s+\w+/,
      python: /^\w+\s*=/,
    };
    return patterns[language]?.test(line) || false;
  }

  isComment(line, language) {
    const commentPatterns = {
      javascript: /^(\s*)?(\/\/|\/\*|\*)/,
      typescript: /^(\s*)?(\/\/|\/\*|\*)/,
      python: /^(\s*)?(#|'''|"""|\/\/)/,
      java: /^(\s*)?(\/\/|\/\*|\*)/,
      csharp: /^(\s*)?(\/\/|\/\*|\*)/,
      cpp: /^(\s*)?(\/\/|\/\*|\*)/,
      c: /^(\s*)?(\/\/|\/\*|\*)/,
      php: /^(\s*)?(\/\/|\/\*|\*|#)/,
      ruby: /^(\s*)?(#|=begin)/,
      go: /^(\s*)?(\/\/|\/\*|\*)/,
      rust: /^(\s*)?(\/\/|\/\*|\*)/,
      html: /^(\s*)?<!--/,
      css: /^(\s*)?\/\*/,
      sql: /^(\s*)?(--|\/\*|\*)/,
      shell: /^(\s*)?#/,
      bash: /^(\s*)?#/,
      powershell: /^(\s*)?#/,
    };
    
    const pattern = commentPatterns[language?.toLowerCase()] || commentPatterns.javascript;
    return pattern.test(line.trim());
  }

  // Name extraction methods (language-specific)
  extractFunctionName(line, language) {
    const patterns = {
      javascript: /(?:function\s+|const\s+|let\s+|var\s+)?(\w+)(?:\s*=|\s*\()/,
      typescript: /(?:function\s+|const\s+|let\s+|var\s+)?(\w+)(?:\s*=|\s*\(|:\s*\()/,
      python: /def\s+(\w+)\s*\(/,
      java: /(?:public|private|protected|static)?\s*(?:\w+\s+)*(\w+)\s*\(/,
      csharp: /(?:public|private|protected|static|virtual|override)?\s*(?:\w+\s+)*(\w+)\s*\(/,
      cpp: /(?:\w+\s+)*(\w+)\s*\(/,
      c: /(?:\w+\s+)*(\w+)\s*\(/,
      php: /function\s+(\w+)\s*\(/,
      ruby: /def\s+(\w+)/,
      go: /func\s+(\w+)\s*\(/,
      rust: /fn\s+(\w+)\s*\(/,
      kotlin: /fun\s+(\w+)\s*\(/,
      swift: /func\s+(\w+)\s*\(/,
    };
    
    const pattern = patterns[language?.toLowerCase()] || patterns.javascript;
    const match = line.match(pattern);
    return match ? match[1] : "anonymous";
  }

  extractClassName(line, language) {
    const patterns = {
      javascript: /(?:class|interface)\s+(\w+)/,
      typescript: /(?:class|interface|type)\s+(\w+)/,
      python: /class\s+(\w+)(?:\s*\(|:)/,
      java: /(?:public|private|protected)?\s*(?:abstract|final)?\s*class\s+(\w+)/,
      csharp: /(?:public|private|protected|internal)?\s*(?:abstract|sealed|static)?\s*class\s+(\w+)/,
      cpp: /(?:class|struct)\s+(\w+)/,
      c: /(?:struct|typedef\s+struct)\s+(\w+)/,
      php: /class\s+(\w+)/,
      ruby: /class\s+(\w+)/,
      go: /type\s+(\w+)\s+struct/,
      rust: /(?:struct|enum)\s+(\w+)/,
      kotlin: /(?:class|interface|object)\s+(\w+)/,
      swift: /(?:class|struct|protocol)\s+(\w+)/,
    };
    
    const pattern = patterns[language?.toLowerCase()] || patterns.javascript;
    const match = line.match(pattern);
    return match ? match[1] : "unknown";
  }

  extractModuleName(line, language) {
    const patterns = {
      javascript: /from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]|require\(['"]([^'"]+)['"]\)/,
      typescript: /from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]|require\(['"]([^'"]+)['"]\)/,
      python: /from\s+(\w+(?:\.\w+)*)|import\s+(\w+(?:\.\w+)*)/,
      java: /import\s+([\w.]+)/,
      csharp: /using\s+([\w.]+)/,
      cpp: /#include\s*[<"]([^>"]+)[>"]/,
      c: /#include\s*[<"]([^>"]+)[>"]/,
      php: /(?:require|include)(?:_once)?\s*\(?['"]([^'"]+)['"]\)?/,
      ruby: /require\s*['"]([^'"]+)['"]|load\s*['"]([^'"]+)['"]/,
      go: /import\s*(?:['"]([^'"]+)['"]|\([\s\S]*?['"]([^'"]+)['"])/,
      rust: /use\s+([\w:]+)/,
      kotlin: /import\s+([\w.]+)/,
      swift: /import\s+(\w+)/,
    };
    
    const pattern = patterns[language?.toLowerCase()] || patterns.javascript;
    const match = line.match(pattern);
    return match ? (match[1] || match[2] || match[3]) : "unknown";
  }

  extractExportName(line, language) {
    switch (language.toLowerCase()) {
      case 'javascript':
      case 'typescript':
      case 'jsx':
      case 'tsx': {
        const jsMatch = line.match(/export\s+(?:default\s+)?(?:class|function|const|let|var|interface|type|enum)\s+(\w+)/);
        if (jsMatch) return jsMatch[1];
        const namedMatch = line.match(/export\s*{\s*(\w+)/);
        return namedMatch ? namedMatch[1] : null;
      }
      
      case 'python': {
        const pyDefMatch = line.match(/__all__\s*=\s*\[.*["'](\w+)["']/);
        if (pyDefMatch) return pyDefMatch[1];
        const pyClassMatch = line.match(/^class\s+(\w+):/);
        if (pyClassMatch && !line.startsWith(' ')) return pyClassMatch[1];
        const pyFuncMatch = line.match(/^def\s+(\w+)/);
        return pyFuncMatch && !line.startsWith(' ') ? pyFuncMatch[1] : null;
      }
      
      case 'java':
      case 'kotlin': {
        const javaMatch = line.match(/public\s+(?:static\s+)?(?:class|interface|enum)\s+(\w+)/);
        return javaMatch ? javaMatch[1] : null;
      }
      
      case 'csharp': {
        const csMatch = line.match(/public\s+(?:static\s+)?(?:class|interface|struct|enum)\s+(\w+)/);
        return csMatch ? csMatch[1] : null;
      }
      
      case 'cpp':
      case 'c': {
        const cppMatch = line.match(/(?:extern\s+)?(?:class|struct)\s+(\w+)/);
        return cppMatch ? cppMatch[1] : null;
      }
      
      case 'go': {
        const goMatch = line.match(/(?:type\s+(\w+)|func\s+(\w+))/);
        return goMatch ? (goMatch[1] || goMatch[2]) : null;
      }
      
      case 'rust': {
        const rustMatch = line.match(/pub\s+(?:fn\s+(\w+)|struct\s+(\w+)|enum\s+(\w+)|trait\s+(\w+))/);
        return rustMatch ? (rustMatch[1] || rustMatch[2] || rustMatch[3] || rustMatch[4]) : null;
      }
      
      case 'php': {
        const phpMatch = line.match(/(?:public\s+)?(?:class|interface|trait)\s+(\w+)/);
        return phpMatch ? phpMatch[1] : null;
      }
      
      case 'ruby': {
        const rubyMatch = line.match(/(?:class|module)\s+(\w+)/);
        return rubyMatch ? rubyMatch[1] : null;
      }
      
      case 'swift': {
        const swiftMatch = line.match(/(?:public\s+)?(?:class|struct|enum|protocol)\s+(\w+)/);
        return swiftMatch ? swiftMatch[1] : null;
      }
      
      default: {
        const match = line.match(
          /export\s+(?:default\s+)?(?:function\s+|class\s+|const\s+|let\s+)?(\w+)/,
        );
        return match ? match[1] : "default";
      }
    }
  }

  // Additional helper methods
  extractFunctionParameters(line, _language) {
    const match = line.match(/\(([^)]*)\)/);
    return match
      ? match[1]
          .split(",")
          .map((p) => p.trim())
          .filter((p) => p)
      : [];
  }

  extractClassExtends(line, _language) {
    const match = line.match(/extends\s+(\w+)/);
    return match ? match[1] : null;
  }

  extractImportItems(line, _language) {
    const match = line.match(/import\s+{([^}]*)}/);
    return match
      ? match[1]
          .split(",")
          .map((i) => i.trim())
          .filter((i) => i)
      : [];
  }

  extractExportType(line, _language) {
    if (line.includes("export default")) return "default";
    if (line.includes("export function")) return "function";
    if (line.includes("export class")) return "class";
    if (line.includes("export const")) return "const";
    return "unknown";
  }

  extractVariableName(line, _language) {
    const match = line.match(/(?:let|const|var)\s+(\w+)/);
    return match ? match[1] : "unknown";
  }

  extractVariableType(line, _language) {
    if (line.includes("const")) return "const";
    if (line.includes("let")) return "let";
    if (line.includes("var")) return "var";
    return "unknown";
  }

  // Complexity calculation
  calculateLineComplexity(line) {
    let complexity = 0;

    // Control flow statements increase complexity
    if (/\b(if|else|while|for|switch|case|catch|try)\b/.test(line)) {
      complexity += 1;
    }

    // Logical operators increase complexity
    const logicalOperators = (line.match(/&&|\|\|/g) || []).length;
    complexity += logicalOperators;

    return complexity;
  }

  calculateMaintainabilityIndex(metrics) {
    // Simplified maintainability index calculation
    const halsteadVolume = Math.log2(metrics.linesOfCode) * metrics.linesOfCode;
    const cyclomaticComplexity = metrics.cyclomaticComplexity;
    const linesOfCode = metrics.linesOfCode;

    return Math.max(
      0,
      171 -
        5.2 * Math.log(halsteadVolume) -
        0.23 * cyclomaticComplexity -
        16.2 * Math.log(linesOfCode),
    );
  }

  // Dependency analysis helpers
  isInternalDependency(moduleName) {
    return (
      moduleName.startsWith("./") ||
      moduleName.startsWith("../") ||
      !moduleName.includes("/")
    );
  }

  detectCircularDependencies(_internalDeps) {
    // Simplified circular dependency detection
    return [];
  }

  // Refactoring suggestions
  getPerformanceSuggestions(content, metrics, _language) {
    const suggestions = [];

    if (metrics.cyclomaticComplexity > 10) {
      suggestions.push({
        type: "performance",
        priority: "high",
        title: "Reduce Cyclomatic Complexity",
        description:
          "Consider breaking down complex functions into smaller, more manageable pieces",
        line: null,
      });
    }

    return suggestions;
  }

  getReadabilitySuggestions(content, metrics, _language) {
    const suggestions = [];

    if (metrics.codeToCommentRatio > 10) {
      suggestions.push({
        type: "readability",
        priority: "medium",
        title: "Add More Comments",
        description:
          "Consider adding more comments to improve code readability",
        line: null,
      });
    }

    return suggestions;
  }

  getMaintainabilitySuggestions(content, metrics, _language) {
    const suggestions = [];

    if (metrics.maintainabilityIndex < 50) {
      suggestions.push({
        type: "maintainability",
        priority: "high",
        title: "Improve Maintainability",
        description: "Consider refactoring to improve overall maintainability",
        line: null,
      });
    }

    return suggestions;
  }

  // Documentation generation
  generateJSDoc(structure, includeExamples) {
    let doc = "/**\n * Generated JSDoc Documentation\n */\n\n";

    structure.functions.forEach((func) => {
      doc += `/**\n * ${func.name}\n`;
      func.parameters.forEach((param) => {
        doc += ` * @param {*} ${param}\n`;
      });
      doc += " * @returns {*}\n";
      if (includeExamples) {
        doc += ` * @example\n * ${func.name}()\n`;
      }
      doc += " */\n\n";
    });

    return doc;
  }

  generateMarkdownDoc(structure, includeExamples) {
    let doc = "# Code Documentation\n\n";

    if (structure.functions.length > 0) {
      doc += "## Functions\n\n";
      structure.functions.forEach((func) => {
        doc += `### ${func.name}\n\n`;
        doc += `- **Line:** ${func.line}\n`;
        doc += `- **Parameters:** ${func.parameters.join(", ") || "None"}\n\n`;
        if (includeExamples) {
          doc += "**Example:**\n```javascript\n";
          doc += `${func.name}()\n`;
          doc += "```\n\n";
        }
      });
    }

    return doc;
  }

  generateInlineDoc(content, structure, language) {
    // Add inline documentation to the original content
    const lines = content.split("\n");
    const documented = [];

    lines.forEach((line, index) => {
      documented.push(line);

      // Add documentation after function definitions
      if (this.isFunctionDefinition(line.trim(), language)) {
        documented.push(`  // Function documented at line ${index + 1}`);
      }
    });

    return documented.join("\n");
  }

  generateReadmeDoc(structure, filePath, includeExamples) {
    let doc = `# ${filePath.split("/").pop()}\n\n`;
    doc += "Auto-generated documentation\n\n";

    doc += "## Overview\n\n";
    doc += `- Functions: ${structure.functions.length}\n`;
    doc += `- Classes: ${structure.classes.length}\n`;
    doc += `- Imports: ${structure.imports.length}\n`;
    doc += `- Exports: ${structure.exports.length}\n\n`;

    if (includeExamples && structure.functions.length > 0) {
      doc += "## Usage Examples\n\n";
      doc += "```javascript\n";
      structure.functions.slice(0, 3).forEach((func) => {
        doc += `${func.name}();\n`;
      });
      doc += "```\n";
    }

    return doc;
  }
}
