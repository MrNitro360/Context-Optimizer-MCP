import { FileManager } from "../utils/FileManager.js";
import { AntiHallucinationValidator } from "../utils/AntiHallucinationValidator.js";
import { TokenOptimizer } from "../utils/TokenOptimizer.js";

/**
 * Context Optimizer for Conversation Context Management
 * Handles conversation context analysis, summarization, and optimization
 * Enhanced with anti-hallucination measures and token usage optimization for improved reliability and efficiency
 */
export class ContextOptimizer {
  constructor() {
    this.fileManager = new FileManager();
    this.validator = new AntiHallucinationValidator();
    this.tokenOptimizer = new TokenOptimizer();
    this.stopWords = new Set([
      "the",
      "a",
      "an",
      "and",
      "or",
      "but",
      "in",
      "on",
      "at",
      "to",
      "for",
      "of",
      "with",
      "by",
      "is",
      "are",
      "was",
      "were",
      "be",
      "been",
      "being",
      "have",
      "has",
      "had",
      "do",
      "does",
      "did",
      "will",
      "would",
      "could",
      "should",
    ]);

    // Anti-hallucination configuration
    this.confidenceThreshold = 0.6;
    this.maxExtractionPerSentence = 3;
    this.contextConsistencyWindow = 10; // Number of previous contexts to check for consistency
    this.uncertaintyMarkers = new Set([
      "maybe",
      "perhaps",
      "might",
      "could",
      "possibly",
      "seems",
      "appears",
      "probably",
      "likely",
      "uncertain",
      "unclear",
      "not sure",
      "think",
      "believe",
      "assume",
      "guess",
      "suppose",
    ]);

    // Token optimization configuration
    this.maxContextTokenBudget = 8000; // Total token budget for context
    this.tokenOptimizationEnabled = true;
    this.compressionThreshold = 0.8; // Compress if usage exceeds 80% of budget
  }

  /**
   * Find relevant context based on a query with anti-hallucination validation and token optimization
   */
  async findRelevantContext({
    query,
    contextMemory,
    contextTypes = [],
    maxResults = 10,
    minImportance = 3,
    tokenBudget = null,
  }) {
    try {
      const queryTerms = this.extractKeyTerms(query);
      const allContext = Array.from(contextMemory.values());

      // Filter by type if specified
      let filteredContext =
        contextTypes.length > 0
          ? allContext.filter((ctx) => contextTypes.includes(ctx.type))
          : allContext;

      // Filter by importance
      filteredContext = filteredContext.filter(
        (ctx) => ctx.importance >= minImportance,
      );

      // Apply anti-hallucination validation
      const validatedContext = [];
      for (const ctx of filteredContext) {
        const validation = this.validator.validateExtraction(
          ctx.content,
          ctx.type,
          this.getRecentContextHistory(
            contextMemory,
            this.contextConsistencyWindow,
          ),
        );

        if (
          validation.isValid &&
          validation.confidence >= this.confidenceThreshold
        ) {
          validatedContext.push({
            ...ctx,
            confidence: validation.confidence,
            validationIssues: validation.issues,
            adjustedContent: validation.adjustedContent,
          });
        }
      }

      // Score relevance
      const scoredContext = validatedContext.map((ctx) => ({
        ...ctx,
        relevanceScore: this.calculateRelevanceScore(ctx, queryTerms, query),
      }));

      // Sort by relevance
      const sortedContext = scoredContext.sort(
        (a, b) => b.relevanceScore - a.relevanceScore,
      );

      // Apply token optimization if enabled
      let finalResults = sortedContext.slice(0, maxResults);

      if (this.tokenOptimizationEnabled && tokenBudget) {
        const tokenOptimization =
          await this.tokenOptimizer.optimizeContextTokens(
            finalResults,
            tokenBudget,
          );
        finalResults = tokenOptimization.optimizedItems;

        // Add token optimization metadata
        finalResults.tokenOptimization = {
          originalTokens: this.tokenOptimizer.calculateTotalTokens(
            sortedContext.slice(0, maxResults),
          ),
          finalTokens: this.tokenOptimizer.calculateTotalTokens(finalResults),
          tokensSaved: tokenOptimization.tokensSaved,
          compressionRatio: tokenOptimization.compressionRatio,
          strategy: tokenOptimization.strategy,
        };
      }

      return finalResults;
    } catch (error) {
      throw new Error(`Failed to find relevant context: ${error.message}`);
    }
  }

  /**
   * Summarize conversation for context retention with hallucination prevention
   */
  async summarizeConversation({
    conversationText,
    focusAreas,
    includeCodeContext,
  }) {
    try {
      const segments = this.segmentConversation(conversationText);
      const summary = {
        overview: "",
        keyTopics: [],
        decisions: [],
        actionItems: [],
        questions: [],
        codeReferences: [],
        confidence: 1.0,
        validationIssues: [],
      };

      // Process each focus area with validation
      if (focusAreas?.includes("decisions")) {
        const decisions = await this.extractValidatedDecisions(segments);
        summary.decisions = decisions.filter(
          (d) => d.confidence >= this.confidenceThreshold,
        );
        summary.confidence *= this.calculateAverageConfidence(decisions);
      }

      if (focusAreas?.includes("action_items")) {
        const actionItems = await this.extractValidatedActionItems(segments);
        summary.actionItems = actionItems.filter(
          (a) => a.confidence >= this.confidenceThreshold,
        );
        summary.confidence *= this.calculateAverageConfidence(actionItems);
      }

      if (focusAreas?.includes("questions")) {
        const questions = await this.extractValidatedQuestions(segments);
        summary.questions = questions.filter(
          (q) => q.confidence >= this.confidenceThreshold,
        );
        summary.confidence *= this.calculateAverageConfidence(questions);
      }

      if (includeCodeContext) {
        const codeRefs = await this.extractValidatedCodeReferences(segments);
        summary.codeReferences = codeRefs.filter(
          (c) => c.confidence >= this.confidenceThreshold,
        );
        summary.confidence *= this.calculateAverageConfidence(codeRefs);
      }

      // Generate overview with confidence tracking
      summary.overview = await this.generateValidatedOverview(
        segments,
        summary,
      );

      // Final validation check
      const overallValidation = this.validator.validateExtraction(
        JSON.stringify(summary),
        "summary",
        this.getConversationHistory(conversationText),
      );

      summary.confidence *= overallValidation.confidence;
      summary.validationIssues = overallValidation.issues;

      return summary;
    } catch (error) {
      throw new Error(`Failed to summarize conversation: ${error.message}`);
    }
  }

  /**
   * Extract validated decisions from conversation segments
   */
  async extractValidatedDecisions(segments) {
    const decisions = [];

    for (const segment of segments) {
      const sentences = segment
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 10);

      const extractionFunction = (sentence) => {
        const results = [];
        const decisionPatterns = [
          /\b(?:decided|decide|decision|choose|chose|selected|pick|option)\b/i,
          /\b(?:going with|will use|settled on|opted for)\b/i,
        ];

        decisionPatterns.forEach((pattern) => {
          if (pattern.test(sentence)) {
            const context = this.extractDecisionContext(sentence);
            if (context) {
              results.push({
                content: context,
                original: sentence,
                timestamp: Date.now(),
              });
            }
          }
        });

        return results;
      };

      const validatedDecisions = this.validator.validateAndExtract(
        sentences,
        extractionFunction,
        "decision",
      );

      decisions.push(...validatedDecisions);
    }

    return decisions;
  }

  /**
   * Extract validated action items from conversation segments
   */
  async extractValidatedActionItems(segments) {
    const actionItems = [];

    for (const segment of segments) {
      const sentences = segment
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 10);

      const extractionFunction = (sentence) => {
        const results = [];
        const actionPatterns = [
          /\b(?:need to|should|must|have to|will|plan to|going to)\s+([^.!?]+)/i,
          /\b(?:todo|task|action|next step):\s*([^.!?]+)/i,
          /\b(?:remember to|don't forget to)\s+([^.!?]+)/i,
        ];

        actionPatterns.forEach((pattern) => {
          const match = sentence.match(pattern);
          if (match) {
            results.push({
              content: match[1] || match[0],
              original: sentence,
              priority: this.extractPriority(sentence),
              timestamp: Date.now(),
            });
          }
        });

        return results;
      };

      const validatedActions = this.validator.validateAndExtract(
        sentences,
        extractionFunction,
        "goal",
      );

      actionItems.push(...validatedActions);
    }

    return actionItems;
  }

  /**
   * Extract validated questions from conversation segments
   */
  async extractValidatedQuestions(segments) {
    const questions = [];

    for (const segment of segments) {
      const sentences = segment
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 5);

      const extractionFunction = (sentence) => {
        const results = [];

        if (sentence.trim().endsWith("?")) {
          results.push({
            content: sentence.trim(),
            original: sentence,
            type: this.classifyQuestion(sentence),
            timestamp: Date.now(),
          });
        }

        return results;
      };

      const validatedQuestions = this.validator.validateAndExtract(
        sentences,
        extractionFunction,
        "question",
      );

      questions.push(...validatedQuestions);
    }

    return questions;
  }

  /**
   * Extract validated code references from conversation segments
   */
  async extractValidatedCodeReferences(segments) {
    const codeRefs = [];

    for (const segment of segments) {
      const sentences = segment
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 10);

      const extractionFunction = (sentence) => {
        const results = [];
        const codePatterns = [
          /\b(?:function|class|method|variable|file|component)\s+([a-zA-Z_][a-zA-Z0-9_]*)/i,
          /`([^`]+)`/g,
          /\b([a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*)\b/g,
          /\b([a-zA-Z_][a-zA-Z0-9_]*)\.(js|ts|py|java|cpp|html|css)\b/g,
        ];

        codePatterns.forEach((pattern) => {
          const matches = sentence.match(pattern);
          if (matches) {
            matches.forEach((match) => {
              results.push({
                content: match,
                original: sentence,
                type: "code_reference",
                timestamp: Date.now(),
              });
            });
          }
        });

        return results;
      };

      const validatedCodeRefs = this.validator.validateAndExtract(
        sentences,
        extractionFunction,
        "reference",
      );

      codeRefs.push(...validatedCodeRefs);
    }

    return codeRefs;
  }

  /**
   * Generate validated overview with confidence tracking
   */
  async generateValidatedOverview(segments, summaryData) {
    const keyPoints = [];

    // Extract main topics with validation
    segments.forEach((segment, _index) => {
      const sentences = segment
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 20);
      const topSentences = sentences
        .slice(0, 3) // Limit to prevent hallucination
        .map((sentence) => {
          const validation = this.validator.validateExtraction(
            sentence,
            "fact",
          );
          return validation.isValid ? validation.adjustedContent : null;
        })
        .filter(Boolean);

      if (topSentences.length > 0) {
        keyPoints.push(...topSentences);
      }
    });

    // Create concise overview
    let overview = `Conversation covered ${segments.length} main topics. `;

    if (summaryData.decisions.length > 0) {
      overview += `Made ${summaryData.decisions.length} decision(s). `;
    }

    if (summaryData.actionItems.length > 0) {
      overview += `Identified ${summaryData.actionItems.length} action item(s). `;
    }

    if (summaryData.questions.length > 0) {
      overview += `Raised ${summaryData.questions.length} question(s). `;
    }

    if (keyPoints.length > 0) {
      overview += `Key points: ${keyPoints.slice(0, 3).join("; ")}.`;
    }

    // Validate the generated overview
    const validation = this.validator.validateExtraction(overview, "summary");
    return validation.isValid ? validation.adjustedContent : overview;
  }

  /**
   * Analyze conversation patterns with validation
   */
  async analyzeConversationPatterns({ conversationText, patternTypes = [] }) {
    try {
      const patterns = {
        communicationStyle: null,
        topicProgression: [],
        participantRoles: {},
        conversationFlow: [],
        confidence: 1.0,
        validationIssues: [],
      };

      const segments = this.segmentConversation(conversationText);
      const sentences = conversationText
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 10);

      // Analyze communication style with validation
      if (
        patternTypes.length === 0 ||
        patternTypes.includes("communication_style")
      ) {
        const styleAnalysis =
          await this.analyzeValidatedCommunicationStyle(sentences);
        patterns.communicationStyle = styleAnalysis.style;
        patterns.confidence *= styleAnalysis.confidence;
        patterns.validationIssues.push(...styleAnalysis.issues);
      }

      // Analyze topic progression with validation
      if (
        patternTypes.length === 0 ||
        patternTypes.includes("topic_progression")
      ) {
        const topicAnalysis =
          await this.analyzeValidatedTopicProgression(segments);
        patterns.topicProgression = topicAnalysis.topics;
        patterns.confidence *= topicAnalysis.confidence;
        patterns.validationIssues.push(...topicAnalysis.issues);
      }

      // Analyze participant roles with validation
      if (
        patternTypes.length === 0 ||
        patternTypes.includes("participant_roles")
      ) {
        const roleAnalysis =
          await this.analyzeValidatedParticipantRoles(sentences);
        patterns.participantRoles = roleAnalysis.roles;
        patterns.confidence *= roleAnalysis.confidence;
        patterns.validationIssues.push(...roleAnalysis.issues);
      }

      // Analyze conversation flow with validation
      if (
        patternTypes.length === 0 ||
        patternTypes.includes("conversation_flow")
      ) {
        const flowAnalysis =
          await this.analyzeValidatedConversationFlow(segments);
        patterns.conversationFlow = flowAnalysis.flow;
        patterns.confidence *= flowAnalysis.confidence;
        patterns.validationIssues.push(...flowAnalysis.issues);
      }

      return patterns;
    } catch (error) {
      throw new Error(
        `Failed to analyze conversation patterns: ${error.message}`,
      );
    }
  }

  /**
   * Extract actionable items with validation
   */
  async extractActionableItems({ conversationText, priorityFilter = "all" }) {
    try {
      const segments = this.segmentConversation(conversationText);
      const actionItems = [];

      for (const segment of segments) {
        const sentences = segment
          .split(/[.!?]+/)
          .filter((s) => s.trim().length > 10);

        const extractionFunction = (sentence) => {
          const results = [];
          const actionPatterns = [
            /\b(?:need to|should|must|have to|will|plan to|going to)\s+([^.!?]+)/i,
            /\b(?:todo|task|action|next step):\s*([^.!?]+)/i,
            /\b(?:remember to|don't forget to)\s+([^.!?]+)/i,
            /\b(?:assigned to|responsible for)\s+([^.!?]+)/i,
          ];

          actionPatterns.forEach((pattern) => {
            const match = sentence.match(pattern);
            if (match) {
              const action = match[1] || match[0];
              const priority = this.extractPriority(sentence);
              const assignee = this.extractAssignee(sentence);
              const deadline = this.extractDeadline(sentence);

              results.push({
                content: action.trim(),
                original: sentence,
                priority,
                assignee,
                deadline,
                timestamp: Date.now(),
                category: this.categorizeAction(action),
              });
            }
          });

          return results;
        };

        const validatedActions = this.validator.validateAndExtract(
          sentences,
          extractionFunction,
          "goal",
        );

        actionItems.push(...validatedActions);
      }

      // Filter by priority if specified
      let filteredItems = actionItems;
      if (priorityFilter !== "all") {
        filteredItems = actionItems.filter(
          (item) => item.priority === priorityFilter,
        );
      }

      // Sort by priority and confidence
      filteredItems.sort((a, b) => {
        const priorityWeight = { high: 3, medium: 2, low: 1 };
        const aPriority = priorityWeight[a.priority] || 1;
        const bPriority = priorityWeight[b.priority] || 1;

        if (aPriority !== bPriority) {
          return bPriority - aPriority;
        }

        return b.confidence - a.confidence;
      });

      return filteredItems;
    } catch (error) {
      throw new Error(`Failed to extract actionable items: ${error.message}`);
    }
  }

  /**
   * Optimize context storage with validation and token optimization
   */
  async optimizeContext({
    contextMemory,
    optimizationStrategy = "importance",
    tokenBudget = null,
  }) {
    try {
      const allContext = Array.from(contextMemory.values());
      const optimizationResults = {
        removedCount: 0,
        compressedCount: 0,
        mergedCount: 0,
        validationIssues: [],
        confidence: 1.0,
        tokenOptimization: null,
      };

      // Validate all existing context
      const validatedContext = [];
      for (const ctx of allContext) {
        const validation = this.validator.validateExtraction(
          ctx.content,
          ctx.type,
        );

        if (
          validation.isValid &&
          validation.confidence >= this.confidenceThreshold
        ) {
          validatedContext.push({
            ...ctx,
            confidence: validation.confidence,
            adjustedContent: validation.adjustedContent,
            validationIssues: validation.issues,
          });
        } else {
          optimizationResults.removedCount++;
          optimizationResults.validationIssues.push({
            id: ctx.id,
            reason: "Failed validation",
            issues: validation.issues,
          });
        }
      }

      let optimizedContext = validatedContext;

      // Apply traditional optimization strategies
      switch (optimizationStrategy) {
        case "importance":
          optimizedContext = this.optimizeByImportance(validatedContext);
          break;
        case "recency":
          optimizedContext = this.optimizeByRecency(validatedContext);
          break;
        case "relevance":
          optimizedContext = this.optimizeByRelevance(validatedContext);
          break;
        case "compression": {
          const compressionResult =
            await this.compressContext(validatedContext);
          optimizedContext = compressionResult.compressed;
          optimizationResults.compressedCount =
            compressionResult.compressedCount;
          break;
        }
        case "merging": {
          const mergingResult =
            await this.mergeRelatedContext(validatedContext);
          optimizedContext = mergingResult.merged;
          optimizationResults.mergedCount = mergingResult.mergedCount;
          break;
        }
        case "token_optimization": {
          // Use token optimizer directly
          const budget = tokenBudget || this.maxContextTokenBudget;
          const tokenOptResult =
            await this.tokenOptimizer.optimizeContextTokens(
              validatedContext,
              budget,
            );
          optimizedContext = tokenOptResult.optimizedItems;
          optimizationResults.tokenOptimization = {
            tokensSaved: tokenOptResult.tokensSaved,
            compressionRatio: tokenOptResult.compressionRatio,
            strategy: tokenOptResult.strategy,
            details: tokenOptResult.details,
          };
          break;
        }
      }

      // Always apply token optimization if enabled and budget exceeded
      if (
        this.tokenOptimizationEnabled &&
        optimizationStrategy !== "token_optimization"
      ) {
        const budget = tokenBudget || this.maxContextTokenBudget;
        const currentTokens =
          this.tokenOptimizer.calculateTotalTokens(optimizedContext);

        if (currentTokens > budget * this.compressionThreshold) {
          const tokenOptResult =
            await this.tokenOptimizer.optimizeContextTokens(
              optimizedContext,
              budget,
            );
          optimizedContext = tokenOptResult.optimizedItems;
          optimizationResults.tokenOptimization = {
            tokensSaved: tokenOptResult.tokensSaved,
            compressionRatio: tokenOptResult.compressionRatio,
            strategy: tokenOptResult.strategy,
            details: tokenOptResult.details,
          };
        }
      }

      // Calculate overall confidence
      if (optimizedContext.length > 0) {
        optimizationResults.confidence =
          optimizedContext.reduce((sum, ctx) => sum + ctx.confidence, 0) /
          optimizedContext.length;
      }

      // Update context memory
      contextMemory.clear();
      optimizedContext.forEach((ctx) => contextMemory.set(ctx.id, ctx));

      return optimizationResults;
    } catch (error) {
      throw new Error(`Failed to optimize context: ${error.message}`);
    }
  }

  /**
   * Detect context gaps with validation
   */
  async detectContextGaps({ conversationText, contextMemory }) {
    try {
      const gaps = [];
      const segments = this.segmentConversation(conversationText);
      const existingContext = Array.from(contextMemory.values());

      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i];
        const segmentTopics = this.extractTopics(segment);

        // Check for missing context references
        const missingReferences = this.findMissingReferences(
          segment,
          existingContext,
        );
        if (missingReferences.length > 0) {
          // Validate gap detection to prevent false positives
          const validation = this.validator.validateExtraction(
            JSON.stringify(missingReferences),
            "gap_detection",
          );

          if (
            validation.isValid &&
            validation.confidence >= this.confidenceThreshold
          ) {
            gaps.push({
              type: "missing_references",
              segment: i,
              description: `Missing context for: ${missingReferences.join(", ")}`,
              suggestions: this.generateContextSuggestions(missingReferences),
              confidence: validation.confidence,
              validationIssues: validation.issues,
            });
          }
        }

        // Check for topic discontinuity
        if (i > 0) {
          const prevTopics = this.extractTopics(segments[i - 1]);
          const topicGap = this.detectTopicGap(prevTopics, segmentTopics);

          if (topicGap.hasGap) {
            const validation = this.validator.validateExtraction(
              JSON.stringify(topicGap),
              "topic_transition",
            );

            if (
              validation.isValid &&
              validation.confidence >= this.confidenceThreshold
            ) {
              gaps.push({
                type: "topic_discontinuity",
                segment: i,
                description: `Abrupt topic change from ${topicGap.from} to ${topicGap.to}`,
                suggestions: [
                  "Add transitional context",
                  "Clarify topic relationship",
                ],
                confidence: validation.confidence,
                validationIssues: validation.issues,
              });
            }
          }
        }

        // Check for incomplete information
        const incompleteInfo = this.detectIncompleteInformation(segment);
        if (incompleteInfo.length > 0) {
          const validation = this.validator.validateExtraction(
            JSON.stringify(incompleteInfo),
            "incomplete_information",
          );

          if (
            validation.isValid &&
            validation.confidence >= this.confidenceThreshold
          ) {
            gaps.push({
              type: "incomplete_information",
              segment: i,
              description: `Incomplete information detected`,
              details: incompleteInfo,
              suggestions: this.generateCompletionSuggestions(incompleteInfo),
              confidence: validation.confidence,
              validationIssues: validation.issues,
            });
          }
        }
      }

      return gaps;
    } catch (error) {
      throw new Error(`Failed to detect context gaps: ${error.message}`);
    }
  }

  // Helper methods for anti-hallucination support

  /**
   * Get recent context history for consistency checking
   */
  getRecentContextHistory(contextMemory, windowSize) {
    const allContext = Array.from(contextMemory.values());
    return allContext
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, windowSize);
  }

  /**
   * Get conversation history for temporal validation
   */
  getConversationHistory(conversationText) {
    const segments = this.segmentConversation(conversationText);
    return segments.map((segment, index) => ({
      content: segment,
      index,
      timestamp: Date.now() - (segments.length - index) * 60000, // Approximate timestamps
    }));
  }

  /**
   * Calculate average confidence from validated items
   */
  calculateAverageConfidence(items) {
    if (items.length === 0) return 1.0;
    const totalConfidence = items.reduce(
      (sum, item) => sum + (item.confidence || 1.0),
      0,
    );
    return totalConfidence / items.length;
  }

  /**
   * Analyze validated communication style
   */
  async analyzeValidatedCommunicationStyle(sentences) {
    const indicators = {
      formal: 0,
      casual: 0,
      technical: 0,
      collaborative: 0,
    };

    let totalConfidence = 1.0;
    const issues = [];

    sentences.forEach((sentence) => {
      const validation = this.validator.validateExtraction(
        sentence,
        "communication_style",
      );

      if (validation.isValid) {
        // Analyze style indicators
        if (/\b(please|thank you|would you|could you)\b/i.test(sentence)) {
          indicators.formal += validation.confidence;
        }
        if (/\b(hey|yeah|ok|cool|awesome)\b/i.test(sentence)) {
          indicators.casual += validation.confidence;
        }
        if (/\b(function|class|API|database|algorithm)\b/i.test(sentence)) {
          indicators.technical += validation.confidence;
        }
        if (/\b(we|us|our|together|collaborate)\b/i.test(sentence)) {
          indicators.collaborative += validation.confidence;
        }

        totalConfidence *= validation.confidence;
      } else {
        issues.push(...validation.issues);
      }
    });

    const dominantStyle = Object.keys(indicators).reduce((a, b) =>
      indicators[a] > indicators[b] ? a : b,
    );

    return {
      style: dominantStyle,
      confidence: Math.pow(totalConfidence, 1 / sentences.length),
      issues,
    };
  }

  /**
   * Analyze validated topic progression
   */
  async analyzeValidatedTopicProgression(segments) {
    const topics = [];
    let totalConfidence = 1.0;
    const issues = [];

    segments.forEach((segment, index) => {
      const extractedTopics = this.extractTopics(segment);

      extractedTopics.forEach((topic) => {
        const validation = this.validator.validateExtraction(topic, "topic");

        if (
          validation.isValid &&
          validation.confidence >= this.confidenceThreshold
        ) {
          topics.push({
            topic: validation.adjustedContent,
            segment: index,
            confidence: validation.confidence,
          });
          totalConfidence *= validation.confidence;
        } else {
          issues.push(...validation.issues);
        }
      });
    });

    return {
      topics,
      confidence: Math.pow(totalConfidence, 1 / Math.max(1, topics.length)),
      issues,
    };
  }

  /**
   * Analyze validated participant roles
   */
  async analyzeValidatedParticipantRoles(sentences) {
    const roles = {};
    let totalConfidence = 1.0;
    const issues = [];

    sentences.forEach((sentence) => {
      const roleIndicators = this.extractRoleIndicators(sentence);

      roleIndicators.forEach((indicator) => {
        const validation = this.validator.validateExtraction(
          JSON.stringify(indicator),
          "participant_role",
        );

        if (
          validation.isValid &&
          validation.confidence >= this.confidenceThreshold
        ) {
          if (!roles[indicator.participant]) {
            roles[indicator.participant] = [];
          }
          roles[indicator.participant].push({
            role: indicator.role,
            confidence: validation.confidence,
          });
          totalConfidence *= validation.confidence;
        } else {
          issues.push(...validation.issues);
        }
      });
    });

    return {
      roles,
      confidence: Math.pow(
        totalConfidence,
        1 / Math.max(1, Object.keys(roles).length),
      ),
      issues,
    };
  }

  /**
   * Analyze validated conversation flow
   */
  async analyzeValidatedConversationFlow(segments) {
    const flow = [];
    let totalConfidence = 1.0;
    const issues = [];

    segments.forEach((segment, index) => {
      const flowType = this.classifySegmentFlow(segment);
      const validation = this.validator.validateExtraction(
        flowType,
        "conversation_flow",
      );

      if (
        validation.isValid &&
        validation.confidence >= this.confidenceThreshold
      ) {
        flow.push({
          segment: index,
          type: validation.adjustedContent,
          confidence: validation.confidence,
        });
        totalConfidence *= validation.confidence;
      } else {
        issues.push(...validation.issues);
      }
    });

    return {
      flow,
      confidence: Math.pow(totalConfidence, 1 / Math.max(1, flow.length)),
      issues,
    };
  }

  // Existing helper methods (unchanged)

  extractKeyTerms(text) {
    return text
      .toLowerCase()
      .split(/\s+/)
      .filter((term) => term.length > 2 && !this.stopWords.has(term))
      .map((term) => term.replace(/[^\w]/g, ""));
  }

  calculateRelevanceScore(context, queryTerms, originalQuery) {
    const contextTerms = this.extractKeyTerms(context.content);
    const commonTerms = queryTerms.filter((term) =>
      contextTerms.some(
        (contextTerm) =>
          contextTerm.includes(term) || term.includes(contextTerm),
      ),
    );

    let score = commonTerms.length / Math.max(queryTerms.length, 1);

    // Boost for exact phrase matches
    if (context.content.toLowerCase().includes(originalQuery.toLowerCase())) {
      score += 0.3;
    }

    // Weight by context importance and recency
    score *= context.importance / 10;
    const daysSinceCreation =
      (Date.now() - context.timestamp) / (1000 * 60 * 60 * 24);
    score *= Math.max(0.1, 1 - daysSinceCreation / 30); // Decay over 30 days

    // Factor in confidence if available
    if (context.confidence) {
      score *= context.confidence;
    }

    return Math.min(score, 1);
  }

  segmentConversation(conversationText) {
    // Split conversation into logical segments
    const segments = conversationText
      .split(/\n\s*\n+/)
      .filter((segment) => segment.trim().length > 0);
    return segments.length > 0 ? segments : [conversationText];
  }

  extractDecisionContext(sentence) {
    const decisionMatch = sentence.match(
      /(?:decided|choose|chose|selected|pick|going with|will use|settled on|opted for)\s+(.+?)(?:[.!?]|$)/i,
    );
    return decisionMatch ? decisionMatch[1].trim() : sentence.trim();
  }

  extractPriority(sentence) {
    if (
      /\b(urgent|critical|asap|immediately|high priority)\b/i.test(sentence)
    ) {
      return "high";
    } else if (/\b(important|soon|medium priority)\b/i.test(sentence)) {
      return "medium";
    }
    return "low";
  }

  extractAssignee(sentence) {
    const assigneeMatch = sentence.match(
      /(?:assigned to|responsible for|@(\w+))\s+(\w+)/i,
    );
    return assigneeMatch ? assigneeMatch[2] || assigneeMatch[1] : null;
  }

  extractDeadline(sentence) {
    const deadlineMatch = sentence.match(
      /(?:by|before|due|deadline)\s+([^.!?]+)/i,
    );
    return deadlineMatch ? deadlineMatch[1].trim() : null;
  }

  categorizeAction(action) {
    const categories = {
      development: /\b(code|develop|implement|build|create|fix|debug)\b/i,
      testing: /\b(test|verify|validate|check)\b/i,
      documentation: /\b(document|write|update|readme)\b/i,
      meeting: /\b(meet|discuss|call|review)\b/i,
      research: /\b(research|investigate|explore|analyze)\b/i,
    };

    for (const [category, pattern] of Object.entries(categories)) {
      if (pattern.test(action)) {
        return category;
      }
    }

    return "general";
  }

  classifyQuestion(sentence) {
    if (/^(?:how|what|where|when|why|which|who)\b/i.test(sentence)) {
      return "information";
    } else if (
      /^(?:can|could|would|should|will|do|does|did|is|are)\b/i.test(sentence)
    ) {
      return "confirmation";
    } else if (/\b(?:or|either)\b/i.test(sentence)) {
      return "choice";
    }
    return "general";
  }

  optimizeByImportance(contexts) {
    return contexts
      .sort((a, b) => b.importance - a.importance)
      .slice(0, Math.ceil(contexts.length * 0.8)); // Keep top 80%
  }

  optimizeByRecency(contexts) {
    return contexts
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, Math.ceil(contexts.length * 0.8)); // Keep most recent 80%
  }

  optimizeByRelevance(contexts) {
    const averageImportance =
      contexts.reduce((sum, ctx) => sum + ctx.importance, 0) / contexts.length;
    return contexts.filter((ctx) => ctx.importance >= averageImportance);
  }

  async compressContext(contexts) {
    const compressed = [];
    let compressedCount = 0;

    for (const context of contexts) {
      if (context.content.length > 500) {
        // Compress long content while preserving key information
        const summary = `${context.content.substring(0, 200)}...${context.content.substring(
          context.content.length - 100,
        )}`;
        compressed.push({
          ...context,
          content: summary,
          compressed: true,
        });
        compressedCount++;
      } else {
        compressed.push(context);
      }
    }

    return { compressed, compressedCount };
  }

  async mergeRelatedContext(contexts) {
    const merged = [];
    const processed = new Set();
    let mergedCount = 0;

    for (let i = 0; i < contexts.length; i++) {
      if (processed.has(i)) continue;

      const current = contexts[i];
      const related = [];

      // Find related contexts
      for (let j = i + 1; j < contexts.length; j++) {
        if (processed.has(j)) continue;

        const other = contexts[j];
        if (this.areContextsRelated(current, other)) {
          related.push(other);
          processed.add(j);
        }
      }

      if (related.length > 0) {
        // Merge related contexts
        const mergedContent = [
          current.content,
          ...related.map((r) => r.content),
        ].join(" | ");
        merged.push({
          ...current,
          content: mergedContent,
          merged: true,
          mergedFrom: related.length + 1,
        });
        mergedCount += related.length;
      } else {
        merged.push(current);
      }

      processed.add(i);
    }

    return { merged, mergedCount };
  }

  areContextsRelated(context1, context2) {
    // Simple similarity check - can be enhanced with more sophisticated algorithms
    const terms1 = this.extractKeyTerms(context1.content);
    const terms2 = this.extractKeyTerms(context2.content);
    const commonTerms = terms1.filter((term) => terms2.includes(term));

    return commonTerms.length >= 2 && context1.type === context2.type;
  }

  extractTopics(segment) {
    // Extract main topics from a segment
    const topics = [];
    const sentences = segment
      .split(/[.!?]+/)
      .filter((s) => s.trim().length > 10);

    sentences.forEach((sentence) => {
      const terms = this.extractKeyTerms(sentence);
      if (terms.length > 0) {
        // Use the most significant terms as topics
        topics.push(...terms.slice(0, 2));
      }
    });

    return [...new Set(topics)]; // Remove duplicates
  }

  findMissingReferences(segment, existingContext) {
    const references = [];
    const pronouns =
      segment.match(/\b(this|that|it|they|them|these|those)\b/gi) || [];
    const contextTerms = existingContext.flatMap((ctx) =>
      this.extractKeyTerms(ctx.content),
    );

    pronouns.forEach((pronoun) => {
      // Check if pronoun has clear antecedent in existing context
      const hasAntecedent = contextTerms.some((term) =>
        segment.toLowerCase().includes(term.toLowerCase()),
      );

      if (!hasAntecedent) {
        references.push(pronoun);
      }
    });

    return [...new Set(references)];
  }

  generateContextSuggestions(missingReferences) {
    return missingReferences.map(
      (ref) => `Define what "${ref}" refers to in the conversation context`,
    );
  }

  detectTopicGap(prevTopics, currentTopics) {
    const commonTopics = prevTopics.filter((topic) =>
      currentTopics.includes(topic),
    );
    const hasGap =
      commonTopics.length === 0 &&
      prevTopics.length > 0 &&
      currentTopics.length > 0;

    return {
      hasGap,
      from: prevTopics.join(", "),
      to: currentTopics.join(", "),
    };
  }

  detectIncompleteInformation(segment) {
    const incomplete = [];

    // Check for incomplete sentences
    if (
      /\b(but|however|although|because|since|when|if|unless)\s*$/i.test(segment)
    ) {
      incomplete.push("Incomplete conditional or explanatory statement");
    }

    // Check for unfinished lists
    if (/\b(including|such as|like|for example).*?[,]\s*$/i.test(segment)) {
      incomplete.push("Incomplete list or examples");
    }

    // Check for missing details
    if (/\b(details|specifics|more information|later|soon)\b/i.test(segment)) {
      incomplete.push("References to details not provided");
    }

    return incomplete;
  }

  generateCompletionSuggestions(incompleteInfo) {
    return incompleteInfo.map(
      (info) => `Provide complete information for: ${info}`,
    );
  }

  extractRoleIndicators(sentence) {
    const indicators = [];

    // Look for explicit role mentions
    const rolePatterns = [
      { pattern: /\b(I|me|my)\b/gi, participant: "user", role: "speaker" },
      {
        pattern: /\b(you|your)\b/gi,
        participant: "assistant",
        role: "addressee",
      },
      {
        pattern: /\b(we|us|our)\b/gi,
        participant: "collective",
        role: "collaborator",
      },
    ];

    rolePatterns.forEach(({ pattern, participant, role }) => {
      if (pattern.test(sentence)) {
        indicators.push({ participant, role });
      }
    });

    return indicators;
  }

  classifySegmentFlow(segment) {
    if (/\b(question|ask|wondering|curious)\b/i.test(segment)) {
      return "question";
    } else if (/\b(answer|response|reply|explain)\b/i.test(segment)) {
      return "answer";
    } else if (/\b(suggest|recommend|propose|idea)\b/i.test(segment)) {
      return "suggestion";
    } else if (/\b(agree|disagree|think|believe|opinion)\b/i.test(segment)) {
      return "opinion";
    } else if (/\b(action|task|todo|need to|should)\b/i.test(segment)) {
      return "action";
    }
    return "statement";
  }

  // Token Optimization Methods

  /**
   * Analyze token usage across context items
   */
  async analyzeTokenUsage({ contextMemory }) {
    try {
      const allContext = Array.from(contextMemory.values());
      const stats = this.tokenOptimizer.getTokenUsageStats(allContext);

      // Add optimization recommendations
      const recommendations = [];

      if (stats.totalTokens > this.maxContextTokenBudget) {
        recommendations.push({
          type: "over_budget",
          message: `Context exceeds token budget by ${stats.totalTokens - this.maxContextTokenBudget} tokens`,
          suggestion: "Run token optimization or remove low-priority items",
        });
      }

      if (stats.compressionOpportunities.length > 0) {
        recommendations.push({
          type: "compression_opportunities",
          message: `${stats.compressionOpportunities.length} items can be compressed`,
          potentialSavings: stats.compressionOpportunities.reduce(
            (sum, opp) => sum + opp.potentialSavings,
            0,
          ),
          suggestion: "Apply content compression to reduce token usage",
        });
      }

      // Check for redundancy
      const redundancyAnalysis = await this.analyzeRedundancy(allContext);
      if (redundancyAnalysis.redundantPairs > 0) {
        recommendations.push({
          type: "redundancy_detected",
          message: `${redundancyAnalysis.redundantPairs} redundant context pairs found`,
          potentialSavings: redundancyAnalysis.potentialSavings,
          suggestion: "Merge or remove redundant contexts",
        });
      }

      return {
        ...stats,
        recommendations,
        budgetUsage: stats.totalTokens / this.maxContextTokenBudget,
        needsOptimization:
          stats.totalTokens >
          this.maxContextTokenBudget * this.compressionThreshold,
      };
    } catch (error) {
      throw new Error(`Failed to analyze token usage: ${error.message}`);
    }
  }

  /**
   * Get token-optimized conversation summary
   */
  async summarizeConversationWithTokenOptimization({
    conversationText,
    focusAreas,
    includeCodeContext,
    tokenBudget = 2000,
  }) {
    try {
      // First get regular summary
      const summary = await this.summarizeConversation({
        conversationText,
        focusAreas,
        includeCodeContext,
      });

      // Calculate current token usage
      const summaryTokens = this.tokenOptimizer.estimateTokens(
        JSON.stringify(summary),
      );

      if (summaryTokens <= tokenBudget) {
        return {
          ...summary,
          tokenUsage: {
            tokens: summaryTokens,
            budget: tokenBudget,
            optimized: false,
          },
        };
      }

      // Apply token optimization to summary components
      const optimizedSummary = { ...summary };

      // Optimize overview
      if (summary.overview) {
        optimizedSummary.overview = this.tokenOptimizer.truncateToTokenLimit(
          summary.overview,
          Math.floor(tokenBudget * 0.3),
        );
      }

      // Optimize decisions (keep most confident)
      if (summary.decisions && summary.decisions.length > 0) {
        const decisionBudget = Math.floor(tokenBudget * 0.25);
        optimizedSummary.decisions = await this.optimizeExtractionList(
          summary.decisions,
          decisionBudget,
        );
      }

      // Optimize action items (keep highest priority)
      if (summary.actionItems && summary.actionItems.length > 0) {
        const actionBudget = Math.floor(tokenBudget * 0.25);
        optimizedSummary.actionItems = await this.optimizeExtractionList(
          summary.actionItems,
          actionBudget,
        );
      }

      // Optimize other components
      const remainingBudget = tokenBudget * 0.2;
      ["questions", "codeReferences"].forEach((component) => {
        if (summary[component] && summary[component].length > 0) {
          const componentBudget = Math.floor(remainingBudget / 2);
          optimizedSummary[component] = this.optimizeExtractionList(
            summary[component],
            componentBudget,
          );
        }
      });

      const finalTokens = this.tokenOptimizer.estimateTokens(
        JSON.stringify(optimizedSummary),
      );

      return {
        ...optimizedSummary,
        tokenUsage: {
          originalTokens: summaryTokens,
          finalTokens,
          budget: tokenBudget,
          tokensSaved: summaryTokens - finalTokens,
          compressionRatio: finalTokens / summaryTokens,
          optimized: true,
        },
      };
    } catch (error) {
      throw new Error(
        `Failed to create token-optimized summary: ${error.message}`,
      );
    }
  }

  /**
   * Optimize a list of extractions for token efficiency
   */
  async optimizeExtractionList(extractions, tokenBudget) {
    if (!extractions || extractions.length === 0) return [];

    // Sort by confidence and importance
    const sorted = extractions.sort((a, b) => {
      const aScore = (a.confidence || 0.5) * (a.importance || 5);
      const bScore = (b.confidence || 0.5) * (b.importance || 5);
      return bScore - aScore;
    });

    const optimized = [];
    let currentTokens = 0;

    for (const extraction of sorted) {
      const content = extraction.adjustedContent || extraction.content || "";
      const itemTokens = this.tokenOptimizer.estimateTokens(content);

      if (currentTokens + itemTokens <= tokenBudget) {
        optimized.push(extraction);
        currentTokens += itemTokens;
      } else {
        // Try to compress the item to fit
        const remainingBudget = tokenBudget - currentTokens;
        if (remainingBudget > 50) {
          // Minimum viable content
          const compressed = this.tokenOptimizer.truncateToTokenLimit(
            content,
            remainingBudget,
          );
          optimized.push({
            ...extraction,
            content: compressed,
            adjustedContent: compressed,
            compressed: true,
            originalContent: content,
          });
          break; // No more room
        }
      }
    }

    return optimized;
  }

  /**
   * Analyze redundancy in context items
   */
  async analyzeRedundancy(contextItems) {
    const redundantPairs = [];
    let potentialSavings = 0;

    for (let i = 0; i < contextItems.length; i++) {
      for (let j = i + 1; j < contextItems.length; j++) {
        const item1 = contextItems[i];
        const item2 = contextItems[j];

        const similarity = this.calculateContentSimilarity(item1, item2);

        if (similarity > 0.7) {
          // 70% similarity threshold
          redundantPairs.push({
            items: [item1.id, item2.id],
            similarity,
            potentialSavings: Math.min(
              this.tokenOptimizer.estimateTokens(item1.content || ""),
              this.tokenOptimizer.estimateTokens(item2.content || ""),
            ),
          });

          potentialSavings += Math.min(
            this.tokenOptimizer.estimateTokens(item1.content || ""),
            this.tokenOptimizer.estimateTokens(item2.content || ""),
          );
        }
      }
    }

    return {
      redundantPairs: redundantPairs.length,
      potentialSavings,
      details: redundantPairs,
    };
  }

  /**
   * Calculate content similarity between two context items
   */
  calculateContentSimilarity(item1, item2) {
    const content1 = (
      item1.content ||
      item1.adjustedContent ||
      ""
    ).toLowerCase();
    const content2 = (
      item2.content ||
      item2.adjustedContent ||
      ""
    ).toLowerCase();

    const words1 = new Set(content1.split(/\s+/).filter((w) => w.length > 2));
    const words2 = new Set(content2.split(/\s+/).filter((w) => w.length > 2));

    const intersection = new Set([...words1].filter((w) => words2.has(w)));
    const union = new Set([...words1, ...words2]);

    return union.size > 0 ? intersection.size / union.size : 0;
  }

  /**
   * Get token optimization configuration
   */
  getTokenOptimizationConfig() {
    return {
      maxContextTokenBudget: this.maxContextTokenBudget,
      compressionThreshold: this.compressionThreshold,
      tokenOptimizationEnabled: this.tokenOptimizationEnabled,
      maxTokensPerContext: this.tokenOptimizer.maxTokensPerContext,
      compressionRatio: this.tokenOptimizer.compressionRatio,
    };
  }

  /**
   * Update token optimization configuration
   */
  updateTokenOptimizationConfig(config) {
    if (config.maxContextTokenBudget)
      this.maxContextTokenBudget = config.maxContextTokenBudget;
    if (config.compressionThreshold)
      this.compressionThreshold = config.compressionThreshold;
    if (config.tokenOptimizationEnabled !== undefined)
      this.tokenOptimizationEnabled = config.tokenOptimizationEnabled;
    if (config.maxTokensPerContext)
      this.tokenOptimizer.maxTokensPerContext = config.maxTokensPerContext;
    if (config.compressionRatio)
      this.tokenOptimizer.compressionRatio = config.compressionRatio;
  }
}
