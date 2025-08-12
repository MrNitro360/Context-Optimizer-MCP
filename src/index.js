#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { ContextOptimizer } from "./components/ContextOptimizerEnhanced.js";
import { FileManager } from "./utils/FileManager.js";
import { DateUtils } from "./utils/DateUtils.js";

/**
 * MCP Server for Conversation Context Optimization
 * Helps Claude better retain and utilize conversation context across interactions
 */
class ContextOptimizerServer {
  constructor() {
    console.error("Creating ContextOptimizerServer...");
    this.server = new Server(
      {
        name: "context-optimizer-mcp",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      },
    );

    console.error("Initializing components...");
    this.contextOptimizer = new ContextOptimizer();
    this.fileManager = new FileManager();

    // Context management state
    this.conversationHistory = [];
    this.contextMemory = new Map();
    this.keyInsights = [];
    this.activeTopics = new Set();

    console.error("Setting up tool handlers...");
    this.setupToolHandlers();
    console.error("ContextOptimizerServer constructor complete");
  }

  setupToolHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "store_conversation_context",
            description:
              "Store important conversation context for future reference",
            inputSchema: {
              type: "object",
              properties: {
                contextType: {
                  type: "string",
                  enum: [
                    "decision",
                    "preference",
                    "fact",
                    "goal",
                    "constraint",
                    "insight",
                  ],
                  description: "Type of context being stored",
                },
                content: {
                  type: "string",
                  description: "The contextual information to store",
                },
                importance: {
                  type: "number",
                  minimum: 1,
                  maximum: 10,
                  description: "Importance level (1-10)",
                  default: 5,
                },
                tags: {
                  type: "array",
                  items: { type: "string" },
                  description: "Tags for categorizing and retrieving context",
                  default: [],
                },
                expiresAfter: {
                  type: "string",
                  description:
                    'When this context should expire (e.g., "session", "1day", "1week", "permanent")',
                  default: "session",
                },
              },
              required: ["contextType", "content"],
            },
          },
          {
            name: "retrieve_relevant_context",
            description:
              "Retrieve stored context relevant to the current conversation",
            inputSchema: {
              type: "object",
              properties: {
                query: {
                  type: "string",
                  description:
                    "Current topic or question to find relevant context for",
                },
                contextTypes: {
                  type: "array",
                  items: {
                    type: "string",
                    enum: [
                      "decision",
                      "preference",
                      "fact",
                      "goal",
                      "constraint",
                      "insight",
                    ],
                  },
                  description: "Types of context to search for",
                  default: [],
                },
                maxResults: {
                  type: "number",
                  minimum: 1,
                  maximum: 20,
                  description: "Maximum number of context items to return",
                  default: 10,
                },
                minImportance: {
                  type: "number",
                  minimum: 1,
                  maximum: 10,
                  description: "Minimum importance level to include",
                  default: 3,
                },
                tokenBudget: {
                  type: "number",
                  description: "Token budget for retrieved context",
                  default: 2000,
                },
              },
              required: ["query"],
            },
          },
          {
            name: "summarize_conversation",
            description:
              "Create a summary of the current conversation for context retention",
            inputSchema: {
              type: "object",
              properties: {
                conversationText: {
                  type: "string",
                  description: "The conversation text to summarize",
                },
                focusAreas: {
                  type: "array",
                  items: { type: "string" },
                  description: "Specific areas to focus on in the summary",
                  default: ["decisions", "preferences", "goals", "constraints"],
                },
                includeCodeContext: {
                  type: "boolean",
                  description: "Include technical/code context in summary",
                  default: true,
                },
                tokenBudget: {
                  type: "number",
                  description: "Token budget for summary output",
                  default: 2000,
                },
              },
              required: ["conversationText"],
            },
          },
          {
            name: "track_conversation_flow",
            description:
              "Track the flow and evolution of topics in the conversation",
            inputSchema: {
              type: "object",
              properties: {
                currentMessage: {
                  type: "string",
                  description: "Current message or topic",
                },
                messageType: {
                  type: "string",
                  enum: [
                    "question",
                    "answer",
                    "request",
                    "clarification",
                    "decision",
                    "feedback",
                  ],
                  description: "Type of the current message",
                },
                topicShift: {
                  type: "boolean",
                  description: "Whether this represents a shift to a new topic",
                  default: false,
                },
              },
              required: ["currentMessage", "messageType"],
            },
          },
          {
            name: "extract_actionable_items",
            description:
              "Extract actionable items and next steps from conversation",
            inputSchema: {
              type: "object",
              properties: {
                conversationText: {
                  type: "string",
                  description:
                    "Conversation text to analyze for actionable items",
                },
                itemTypes: {
                  type: "array",
                  items: {
                    type: "string",
                    enum: [
                      "todo",
                      "decision_needed",
                      "follow_up",
                      "research",
                      "implementation",
                    ],
                  },
                  description: "Types of actionable items to extract",
                  default: ["todo", "decision_needed", "follow_up"],
                },
              },
              required: ["conversationText"],
            },
          },
          {
            name: "optimize_context_for_continuation",
            description:
              "Optimize and compress context for efficient conversation continuation",
            inputSchema: {
              type: "object",
              properties: {
                fullContext: {
                  type: "string",
                  description: "Full conversation context to optimize",
                },
                targetLength: {
                  type: "number",
                  description:
                    "Target length for optimized context (in tokens/words)",
                  default: 2000,
                },
                preserveTypes: {
                  type: "array",
                  items: { type: "string" },
                  description:
                    "Types of information to preserve during optimization",
                  default: [
                    "decisions",
                    "preferences",
                    "current_goals",
                    "constraints",
                  ],
                },
                tokenBudget: {
                  type: "number",
                  description: "Token budget for optimization",
                  default: 5000,
                },
              },
              required: ["fullContext"],
            },
          },
          {
            name: "detect_context_gaps",
            description:
              "Detect missing context that might be needed for better assistance",
            inputSchema: {
              type: "object",
              properties: {
                currentRequest: {
                  type: "string",
                  description: "Current user request or question",
                },
                availableContext: {
                  type: "string",
                  description: "Currently available context",
                },
                domain: {
                  type: "string",
                  description:
                    'Domain or area of the request (e.g., "coding", "planning", "analysis")',
                },
              },
              required: ["currentRequest"],
            },
          },
          {
            name: "get_token_usage_stats",
            description:
              "Get detailed token usage statistics and optimization recommendations",
            inputSchema: {
              type: "object",
              properties: {
                includeRecommendations: {
                  type: "boolean",
                  description: "Include optimization recommendations",
                  default: true,
                },
                analyzeRedundancy: {
                  type: "boolean",
                  description: "Analyze for redundant content",
                  default: true,
                },
              },
            },
          },
          {
            name: "optimize_tokens",
            description:
              "Apply token optimization to stored context using various compression strategies",
            inputSchema: {
              type: "object",
              properties: {
                strategy: {
                  type: "string",
                  enum: [
                    "priority_filtering",
                    "content_compression",
                    "context_merging",
                    "aggressive_compression",
                  ],
                  description: "Token optimization strategy to apply",
                  default: "priority_filtering",
                },
                targetReduction: {
                  type: "number",
                  description: "Target token reduction percentage (0-50)",
                  minimum: 0,
                  maximum: 50,
                  default: 20,
                },
                preserveImportant: {
                  type: "boolean",
                  description: "Preserve high-importance items",
                  default: true,
                },
              },
            },
          },
          {
            name: "set_token_budget",
            description: "Configure token budgets and optimization settings",
            inputSchema: {
              type: "object",
              properties: {
                maxContextTokenBudget: {
                  type: "number",
                  description: "Maximum tokens for all context",
                  default: 8000,
                },
                compressionThreshold: {
                  type: "number",
                  description: "Threshold for auto-compression (0-1)",
                  default: 0.8,
                },
                tokenOptimizationEnabled: {
                  type: "boolean",
                  description: "Enable automatic token optimization",
                  default: true,
                },
                maxTokensPerContext: {
                  type: "number",
                  description: "Maximum tokens per context item",
                  default: 1000,
                },
              },
            },
          },
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case "store_conversation_context":
            return await this.handleStoreConversationContext(args);

          case "retrieve_relevant_context":
            return await this.handleRetrieveRelevantContext(args);

          case "summarize_conversation":
            return await this.handleSummarizeConversation(args);

          case "track_conversation_flow":
            return await this.handleTrackConversationFlow(args);

          case "extract_actionable_items":
            return await this.handleExtractActionableItems(args);

          case "optimize_context_for_continuation":
            return await this.handleOptimizeContextForContinuation(args);

          case "detect_context_gaps":
            return await this.handleDetectContextGaps(args);

          case "get_token_usage_stats":
            return await this.handleGetTokenUsageStats(args);

          case "optimize_tokens":
            return await this.handleOptimizeTokens(args);

          case "set_token_budget":
            return await this.handleSetTokenBudget(args);

          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`,
            );
        }
      } catch (error) {
        throw new McpError(
          ErrorCode.InternalError,
          `Error executing tool ${name}: ${error.message}`,
        );
      }
    });
  }

  async handleStoreConversationContext(args) {
    const {
      contextType,
      content,
      importance = 5,
      tags = [],
      expiresAfter = "session",
    } = args;

    const contextId = `ctx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const contextItem = {
      id: contextId,
      type: contextType,
      content,
      importance,
      tags,
      timestamp: DateUtils.getCurrentISOString(),
      expiresAfter,
      accessCount: 0,
      lastAccessed: null,
    };

    // Store in memory
    this.contextMemory.set(contextId, contextItem);

    // Update active topics
    tags.forEach((tag) => this.activeTopics.add(tag));

    // Store persistently if requested
    if (expiresAfter === "permanent") {
      await this.fileManager.writeFile(
        `./context_storage/${contextId}.json`,
        JSON.stringify(contextItem, null, 2),
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              success: true,
              contextId,
              message: `Stored ${contextType} context with importance ${importance}`,
              tags,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleRetrieveRelevantContext(args) {
    const {
      query,
      contextTypes = [],
      maxResults = 10,
      minImportance = 3,
      tokenBudget = 2000,
    } = args;

    const relevantContext = await this.contextOptimizer.findRelevantContext({
      query,
      contextMemory: this.contextMemory,
      contextTypes,
      maxResults,
      minImportance,
      tokenBudget,
    });

    // Update access counts
    relevantContext.forEach((ctx) => {
      if (this.contextMemory.has(ctx.id)) {
        const item = this.contextMemory.get(ctx.id);
        item.accessCount++;
        item.lastAccessed = DateUtils.getCurrentISOString();
      }
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              query,
              foundContext: relevantContext,
              totalResults: relevantContext.length,
              tokenUsage: relevantContext.reduce(
                (sum, item) => sum + (item.estimatedTokens || 0),
                0,
              ),
              budgetUsed:
                relevantContext.reduce(
                  (sum, item) => sum + (item.estimatedTokens || 0),
                  0,
                ) / tokenBudget,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleSummarizeConversation(args) {
    const {
      conversationText,
      focusAreas = ["decisions", "preferences", "goals", "constraints"],
      includeCodeContext = true,
      tokenBudget = 2000,
    } = args;

    const summary =
      await this.contextOptimizer.summarizeConversationWithTokenOptimization({
        conversationText,
        focusAreas,
        includeCodeContext,
        tokenBudget,
      });

    // Store the summary as context
    const summaryId = await this.storeContextItem(
      "insight",
      summary.summary || JSON.stringify(summary),
      8,
      ["summary", "conversation"],
      "session",
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              summary: summary.summary || summary,
              keyPoints: summary.keyPoints,
              actionItems: summary.actionItems,
              tokenUsage: summary.tokenUsage,
              contextId: summaryId,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleTrackConversationFlow(args) {
    const { currentMessage, messageType, topicShift = false } = args;

    const flowEntry = {
      timestamp: DateUtils.getCurrentISOString(),
      message: currentMessage,
      type: messageType,
      topicShift,
    };

    this.conversationHistory.push(flowEntry);

    // Analyze conversation patterns
    const patterns = this.contextOptimizer.analyzeConversationPatterns(
      this.conversationHistory,
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              tracked: true,
              currentFlow: patterns,
              historyLength: this.conversationHistory.length,
              recentTopics: Array.from(this.activeTopics).slice(-5),
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleExtractActionableItems(args) {
    const {
      conversationText,
      itemTypes = ["todo", "decision_needed", "follow_up"],
    } = args;

    const actionableItems = await this.contextOptimizer.extractActionableItems({
      conversationText,
      itemTypes,
    });

    // Store each actionable item as context
    for (const item of actionableItems) {
      await this.storeContextItem(
        "goal",
        item.description,
        item.priority,
        ["actionable", item.type],
        "session",
      );
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              actionableItems,
              totalItems: actionableItems.length,
              byType: this.groupBy(actionableItems, "type"),
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleOptimizeContextForContinuation(args) {
    const {
      fullContext,
      preserveTypes = [
        "decisions",
        "preferences",
        "current_goals",
        "constraints",
      ],
      tokenBudget = 5000,
    } = args;

    const optimized = await this.contextOptimizer.optimizeContext({
      strategy: "token_optimization",
      contextMemory: this.contextMemory,
      tokenBudget,
      preserveTypes,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              optimizedContext: optimized.optimizedItems,
              originalLength: fullContext.length,
              optimizedLength: JSON.stringify(optimized.optimizedItems).length,
              compressionRatio: optimized.compressionRatio,
              preservedElements: optimized.preservedElements,
              tokenUsage: optimized.tokenUsage,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleDetectContextGaps(args) {
    const { currentRequest, availableContext = "", domain } = args;

    const gaps = await this.contextOptimizer.detectContextGaps({
      currentRequest,
      availableContext,
      domain,
      contextMemory: this.contextMemory,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              detectedGaps: gaps,
              suggestions: gaps.map((gap) => ({
                gap: gap.type,
                question: gap.suggestedQuestion,
                priority: gap.priority,
              })),
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleGetTokenUsageStats(args) {
    const { includeRecommendations = true, analyzeRedundancy = true } = args;

    const stats = await this.contextOptimizer.analyzeTokenUsage({
      contextMemory: this.contextMemory,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              tokenStats: stats,
              includeRecommendations,
              analyzeRedundancy,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleOptimizeTokens(args) {
    const {
      strategy = "priority_filtering",
      targetReduction = 20,
      preserveImportant = true,
    } = args;

    const beforeStats = await this.contextOptimizer.analyzeTokenUsage({
      contextMemory: this.contextMemory,
    });

    // Convert Map to Array
    const contextArray = Array.from(this.contextMemory.values());

    // Apply token optimization
    const optimized =
      await this.contextOptimizer.tokenOptimizer.optimizeContextTokens(
        contextArray,
        this.contextOptimizer.maxContextTokenBudget,
      );

    // Update context memory with optimized items
    this.contextMemory.clear();
    optimized.optimizedItems.forEach((item) => {
      this.contextMemory.set(item.id, item);
    });

    const afterStats = await this.contextOptimizer.analyzeTokenUsage({
      contextMemory: this.contextMemory,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              strategy,
              targetReduction,
              preserveImportant,
              beforeStats: beforeStats.totalTokens,
              afterStats: afterStats.totalTokens,
              tokensSaved: optimized.tokensSaved,
              compressionRatio: optimized.compressionRatio,
              actualReduction:
                ((beforeStats.totalTokens - afterStats.totalTokens) /
                  beforeStats.totalTokens) *
                100,
              optimizedItems: optimized.optimizedItems.length,
              strategy_used: optimized.strategy,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  async handleSetTokenBudget(args) {
    const {
      maxContextTokenBudget = 8000,
      compressionThreshold = 0.8,
      tokenOptimizationEnabled = true,
      maxTokensPerContext = 1000,
    } = args;

    // Update configuration
    this.contextOptimizer.updateTokenOptimizationConfig({
      maxContextTokenBudget,
      compressionThreshold,
      tokenOptimizationEnabled,
      maxTokensPerContext,
    });

    const currentConfig = this.contextOptimizer.getTokenOptimizationConfig();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              message: "Token budget configuration updated successfully",
              newConfiguration: currentConfig,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  // Helper methods
  async storeContextItem(type, content, importance, tags, expiresAfter) {
    const contextId = `ctx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const contextItem = {
      id: contextId,
      type,
      content,
      importance,
      tags,
      timestamp: DateUtils.getCurrentISOString(),
      expiresAfter,
      accessCount: 0,
      lastAccessed: null,
    };

    this.contextMemory.set(contextId, contextItem);
    return contextId;
  }

  groupBy(array, key) {
    return array.reduce((result, item) => {
      const group = item[key];
      if (!result[group]) result[group] = [];
      result[group].push(item);
      return result;
    }, {});
  }

  async run() {
    const transport = new StdioServerTransport();
    
    // Handle process cleanup gracefully
    let isShuttingDown = false;
    
    const shutdown = async () => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.error("Context Optimizer MCP server shutting down...");
      try {
        await this.server.close();
      } catch (error) {
        console.error("Error during shutdown:", error);
      }
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    process.on('SIGPIPE', shutdown);

    try {
      await this.server.connect(transport);
      console.error("Context Optimizer MCP server running on stdio");
    } catch (error) {
      console.error("Failed to connect MCP server:", error);
      process.exit(1);
    }
  }
}

// Start the server
console.error("Script starting...");
const server = new ContextOptimizerServer();
server.run().catch(console.error);

export { ContextOptimizerServer };
