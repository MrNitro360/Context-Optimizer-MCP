/**
 * Token Usage Optimizer for Context Management
 * Optimizes token consumption while maintaining context quality and anti-hallucination measures
 */
export class TokenOptimizer {
  constructor() {
    this.maxTokensPerContext = 2000; // Configurable limit per context item
    this.maxTotalContextTokens = 8000; // Total context budget
    this.compressionRatio = 0.7; // Target compression ratio
    this.priorityWeights = {
      importance: 0.4,
      recency: 0.3,
      confidence: 0.2,
      relevance: 0.1,
    };

    // Token estimation constants (approximate)
    this.avgTokensPerWord = 0.75;
    this.avgTokensPerChar = 0.25;

    // Compression strategies
    this.compressionStrategies = {
      summarization: this.createSummarizationStrategy(),
      keyExtraction: this.createKeyExtractionStrategy(),
      redundancyRemoval: this.createRedundancyRemovalStrategy(),
      contextMerging: this.createContextMergingStrategy(),
    };
  }

  /**
   * Estimate token count for text content
   */
  estimateTokens(text) {
    if (!text || typeof text !== "string") return 0;

    // More accurate token estimation
    const wordCount = text.split(/\s+/).length;
    const charCount = text.length;

    // Use word-based estimation for longer texts, char-based for shorter
    if (wordCount > 10) {
      return Math.ceil(wordCount * this.avgTokensPerWord);
    } else {
      return Math.ceil(charCount * this.avgTokensPerChar);
    }
  }

  /**
   * Optimize context items for token efficiency
   */
  async optimizeContextTokens(contextItems, targetTokenBudget = null) {
    const budget = targetTokenBudget || this.maxTotalContextTokens;

    // Calculate current token usage
    const currentTokens = this.calculateTotalTokens(contextItems);

    if (currentTokens <= budget) {
      return {
        optimizedItems: contextItems,
        tokensSaved: 0,
        compressionRatio: 1.0,
        strategy: "no_optimization_needed",
      };
    }

    // Apply optimization strategies in order of efficiency
    const optimizedItems = [...contextItems];
    let tokensSaved = 0;

    // Strategy 1: Remove low-priority items
    const priorityFiltered = await this.filterByPriority(
      optimizedItems,
      budget,
    );
    if (this.calculateTotalTokens(priorityFiltered.items) <= budget) {
      tokensSaved =
        currentTokens - this.calculateTotalTokens(priorityFiltered.items);
      return {
        optimizedItems: priorityFiltered.items,
        tokensSaved,
        compressionRatio:
          this.calculateTotalTokens(priorityFiltered.items) / currentTokens,
        strategy: "priority_filtering",
        details: priorityFiltered.details,
      };
    }

    // Strategy 2: Compress individual items
    const compressed = await this.compressContextItems(optimizedItems, budget);
    if (this.calculateTotalTokens(compressed.items) <= budget) {
      tokensSaved = currentTokens - this.calculateTotalTokens(compressed.items);
      return {
        optimizedItems: compressed.items,
        tokensSaved,
        compressionRatio:
          this.calculateTotalTokens(compressed.items) / currentTokens,
        strategy: "content_compression",
        details: compressed.details,
      };
    }

    // Strategy 3: Merge related contexts
    const merged = await this.mergeRelatedContexts(optimizedItems, budget);
    if (this.calculateTotalTokens(merged.items) <= budget) {
      tokensSaved = currentTokens - this.calculateTotalTokens(merged.items);
      return {
        optimizedItems: merged.items,
        tokensSaved,
        compressionRatio:
          this.calculateTotalTokens(merged.items) / currentTokens,
        strategy: "context_merging",
        details: merged.details,
      };
    }

    // Strategy 4: Aggressive compression
    const aggressivelyCompressed = await this.aggressiveCompression(
      optimizedItems,
      budget,
    );
    tokensSaved =
      currentTokens - this.calculateTotalTokens(aggressivelyCompressed.items);
    return {
      optimizedItems: aggressivelyCompressed.items,
      tokensSaved,
      compressionRatio:
        this.calculateTotalTokens(aggressivelyCompressed.items) / currentTokens,
      strategy: "aggressive_compression",
      details: aggressivelyCompressed.details,
    };
  }

  /**
   * Calculate total tokens across all context items
   */
  calculateTotalTokens(contextItems) {
    return contextItems.reduce((total, item) => {
      const contentTokens = this.estimateTokens(
        item.content || item.adjustedContent || "",
      );
      const metadataTokens = this.estimateTokens(
        JSON.stringify({
          type: item.type,
          importance: item.importance,
          tags: item.tags,
        }),
      );
      return total + contentTokens + metadataTokens;
    }, 0);
  }

  /**
   * Filter context items by priority to meet token budget
   */
  async filterByPriority(contextItems, budget) {
    // Calculate priority score for each item
    const scoredItems = contextItems.map((item) => ({
      ...item,
      priorityScore: this.calculatePriorityScore(item),
      tokenCount: this.estimateTokens(
        item.content || item.adjustedContent || "",
      ),
    }));

    // Sort by priority score (highest first)
    scoredItems.sort((a, b) => b.priorityScore - a.priorityScore);

    // Select items within budget
    const selectedItems = [];
    let currentTokens = 0;
    const removedItems = [];

    for (const item of scoredItems) {
      if (currentTokens + item.tokenCount <= budget) {
        selectedItems.push(item);
        currentTokens += item.tokenCount;
      } else {
        removedItems.push({
          id: item.id,
          reason: "token_budget_exceeded",
          tokens: item.tokenCount,
          priorityScore: item.priorityScore,
        });
      }
    }

    return {
      items: selectedItems,
      details: {
        removedCount: removedItems.length,
        removedItems,
        finalTokens: currentTokens,
      },
    };
  }

  /**
   * Compress individual context items
   */
  async compressContextItems(contextItems, budget) {
    const targetTokensPerItem = Math.floor(budget / contextItems.length);
    const compressedItems = [];
    const compressionDetails = [];

    for (const item of contextItems) {
      const originalTokens = this.estimateTokens(
        item.content || item.adjustedContent || "",
      );

      if (originalTokens <= targetTokensPerItem) {
        compressedItems.push(item);
        continue;
      }

      // Apply compression strategies
      let compressedContent = item.content || item.adjustedContent || "";
      let strategy = "none";

      // Try summarization first
      if (originalTokens > this.maxTokensPerContext) {
        const summarized =
          await this.compressionStrategies.summarization.compress(
            compressedContent,
            targetTokensPerItem,
          );
        compressedContent = summarized.content;
        strategy = "summarization";
      }

      // Try key extraction if still too long
      if (this.estimateTokens(compressedContent) > targetTokensPerItem) {
        const keyExtracted =
          await this.compressionStrategies.keyExtraction.compress(
            compressedContent,
            targetTokensPerItem,
          );
        compressedContent = keyExtracted.content;
        strategy = "key_extraction";
      }

      // Try redundancy removal as last resort
      if (this.estimateTokens(compressedContent) > targetTokensPerItem) {
        const redundancyRemoved =
          await this.compressionStrategies.redundancyRemoval.compress(
            compressedContent,
            targetTokensPerItem,
          );
        compressedContent = redundancyRemoved.content;
        strategy = "redundancy_removal";
      }

      const finalTokens = this.estimateTokens(compressedContent);
      compressedItems.push({
        ...item,
        content: compressedContent,
        originalContent: item.content || item.adjustedContent,
        compressed: true,
        compressionRatio: finalTokens / originalTokens,
      });

      compressionDetails.push({
        id: item.id,
        originalTokens,
        finalTokens,
        strategy,
        compressionRatio: finalTokens / originalTokens,
      });
    }

    return {
      items: compressedItems,
      details: {
        compressionDetails,
        totalOriginalTokens: contextItems.reduce(
          (sum, item) =>
            sum +
            this.estimateTokens(item.content || item.adjustedContent || ""),
          0,
        ),
        totalFinalTokens: this.calculateTotalTokens(compressedItems),
      },
    };
  }

  /**
   * Merge related contexts to reduce token overhead
   */
  async mergeRelatedContexts(contextItems, budget) {
    const merged = [];
    const processed = new Set();
    const mergeDetails = [];

    for (let i = 0; i < contextItems.length; i++) {
      if (processed.has(i)) continue;

      const currentItem = contextItems[i];
      const relatedItems = [currentItem];
      processed.add(i);

      // Find related items to merge
      for (let j = i + 1; j < contextItems.length; j++) {
        if (processed.has(j)) continue;

        const otherItem = contextItems[j];
        if (this.areContextsRelated(currentItem, otherItem)) {
          relatedItems.push(otherItem);
          processed.add(j);
        }
      }

      if (relatedItems.length > 1) {
        // Merge related items
        const mergedItem = await this.mergeContextItems(relatedItems);

        // Check if merged item fits within budget constraints
        const mergedTokens = this.estimateTokens(mergedItem.content);
        const currentTotalTokens =
          this.calculateTotalTokens(merged) + mergedTokens;

        if (currentTotalTokens <= budget) {
          merged.push(mergedItem);

          mergeDetails.push({
            mergedCount: relatedItems.length,
            originalTokens: relatedItems.reduce(
              (sum, item) =>
                sum +
                this.estimateTokens(item.content || item.adjustedContent || ""),
              0,
            ),
            finalTokens: mergedTokens,
            topics: relatedItems.map((item) => item.type).join(", "),
          });
        } else {
          // If merge would exceed budget, keep items separate
          merged.push(...relatedItems);
        }
      } else {
        merged.push(currentItem);
      }
    }

    return {
      items: merged,
      details: {
        mergeOperations: mergeDetails,
        originalCount: contextItems.length,
        finalCount: merged.length,
      },
    };
  }

  /**
   * Aggressive compression as last resort
   */
  async aggressiveCompression(contextItems, budget) {
    const compressionRatio = budget / this.calculateTotalTokens(contextItems);
    const targetTokensPerItem = Math.floor(
      (budget / contextItems.length) * 0.8,
    ); // Leave some buffer

    const aggressivelyCompressed = [];

    for (const item of contextItems) {
      let content = item.content || item.adjustedContent || "";

      // Extract only the most essential information
      const essentialInfo = this.extractEssentialInformation(content);

      // Further compress if needed
      if (this.estimateTokens(essentialInfo) > targetTokensPerItem) {
        content = this.truncateToTokenLimit(essentialInfo, targetTokensPerItem);
      } else {
        content = essentialInfo;
      }

      aggressivelyCompressed.push({
        ...item,
        content,
        originalContent: item.content || item.adjustedContent,
        aggressivelyCompressed: true,
        compressionRatio:
          this.estimateTokens(content) /
          this.estimateTokens(item.content || item.adjustedContent || ""),
      });
    }

    return {
      items: aggressivelyCompressed,
      details: {
        strategy: "aggressive",
        targetCompressionRatio: compressionRatio,
        finalTokens: this.calculateTotalTokens(aggressivelyCompressed),
      },
    };
  }

  /**
   * Calculate priority score for context item
   */
  calculatePriorityScore(item) {
    const now = Date.now();
    const age = now - (item.timestamp || now);
    const daysSinceCreation = age / (1000 * 60 * 60 * 24);

    // Normalize factors (0-1)
    const importanceScore = (item.importance || 5) / 10;
    const recencyScore = Math.max(0, 1 - daysSinceCreation / 30); // Decay over 30 days
    const confidenceScore = item.confidence || 0.5;
    const relevanceScore = item.relevanceScore || 0.5;

    // Weighted priority calculation
    return (
      importanceScore * this.priorityWeights.importance +
      recencyScore * this.priorityWeights.recency +
      confidenceScore * this.priorityWeights.confidence +
      relevanceScore * this.priorityWeights.relevance
    );
  }

  /**
   * Check if two contexts are related and can be merged
   */
  areContextsRelated(context1, context2) {
    // Same type contexts are often related
    if (context1.type === context2.type) {
      // Check for overlapping topics/tags
      const tags1 = new Set(context1.tags || []);
      const tags2 = new Set(context2.tags || []);
      const commonTags = [...tags1].filter((tag) => tags2.has(tag));

      if (commonTags.length > 0) return true;
    }

    // Check content similarity
    const content1 = (
      context1.content ||
      context1.adjustedContent ||
      ""
    ).toLowerCase();
    const content2 = (
      context2.content ||
      context2.adjustedContent ||
      ""
    ).toLowerCase();

    const words1 = new Set(content1.split(/\s+/));
    const words2 = new Set(content2.split(/\s+/));
    const commonWords = [...words1].filter(
      (word) => words2.has(word) && word.length > 3,
    );

    // If more than 20% of words overlap, consider related
    const overlapRatio =
      commonWords.length / Math.min(words1.size, words2.size);
    return overlapRatio > 0.2;
  }

  /**
   * Merge multiple context items into one
   */
  async mergeContextItems(items) {
    const primaryItem = items[0];
    const contents = items.map(
      (item) => item.content || item.adjustedContent || "",
    );
    const allTags = [...new Set(items.flatMap((item) => item.tags || []))];

    // Create merged content
    let mergedContent;
    if (items.every((item) => item.type === primaryItem.type)) {
      // Same type - create structured merge
      mergedContent = this.createStructuredMerge(items, contents);
    } else {
      // Different types - create contextual merge
      mergedContent = this.createContextualMerge(items, contents);
    }

    return {
      id: `merged_${Date.now()}`,
      content: mergedContent,
      type: primaryItem.type,
      importance: Math.max(...items.map((item) => item.importance || 5)),
      confidence: Math.min(...items.map((item) => item.confidence || 1.0)),
      tags: allTags,
      timestamp: Math.max(...items.map((item) => item.timestamp || Date.now())),
      merged: true,
      mergedFrom: items.map((item) => item.id),
      mergedCount: items.length,
    };
  }

  /**
   * Create structured merge for same-type contexts
   */
  createStructuredMerge(items, contents) {
    const type = items[0].type;

    switch (type) {
      case "decision":
        return `Decisions: ${contents
          .map((content, index) => `${index + 1}. ${content}`)
          .join(" ")}`;

      case "action":
        return `Action Items: ${contents
          .map((content, index) => `${index + 1}. ${content}`)
          .join(" ")}`;

      case "fact":
        return `Facts: ${contents.join(" ")}`;

      default:
        return contents.join(" | ");
    }
  }

  /**
   * Create contextual merge for different-type contexts
   */
  createContextualMerge(items, contents) {
    const grouped = {};

    items.forEach((item, index) => {
      const type = item.type;
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(contents[index]);
    });

    return Object.entries(grouped)
      .map(([type, typeContents]) => `${type}: ${typeContents.join(", ")}`)
      .join(" | ");
  }

  /**
   * Extract essential information from content
   */
  extractEssentialInformation(content) {
    // Remove filler words and phrases
    const fillerPatterns = [
      /\b(basically|essentially|generally|typically|mainly|obviously|clearly)\b/gi,
      /\b(I think|I believe|in my opinion|it seems|apparently)\b/gi,
      /\b(you know|you see|as you can see|as mentioned)\b/gi,
    ];

    let essential = content;
    fillerPatterns.forEach((pattern) => {
      essential = essential.replace(pattern, "");
    });

    // Extract key sentences (those with important keywords)
    const sentences = essential
      .split(/[.!?]+/)
      .filter((s) => s.trim().length > 5);
    const importantKeywords = [
      "decision",
      "important",
      "critical",
      "must",
      "required",
      "need",
      "action",
      "task",
      "goal",
      "objective",
      "plan",
      "strategy",
      "problem",
      "issue",
      "solution",
      "result",
      "outcome",
    ];

    const keySentences = sentences.filter((sentence) =>
      importantKeywords.some((keyword) =>
        sentence.toLowerCase().includes(keyword),
      ),
    );

    // If we have key sentences, use them; otherwise use first few sentences
    if (keySentences.length > 0) {
      return `${keySentences.join(". ").trim()}.`;
    } else {
      return `${sentences.slice(0, 2).join(". ").trim()}.`;
    }
  }

  /**
   * Truncate content to fit within token limit
   */
  truncateToTokenLimit(content, tokenLimit) {
    const words = content.split(/\s+/);
    const wordsPerToken = 1 / this.avgTokensPerWord;
    const maxWords = Math.floor(tokenLimit * wordsPerToken);

    if (words.length <= maxWords) return content;

    // Try to truncate at sentence boundaries
    const sentences = content.split(/[.!?]+/);
    let truncated = "";
    let wordCount = 0;

    for (const sentence of sentences) {
      const sentenceWords = sentence.trim().split(/\s+/).length;
      if (wordCount + sentenceWords <= maxWords) {
        truncated += `${sentence.trim()}. `;
        wordCount += sentenceWords;
      } else {
        break;
      }
    }

    if (truncated.trim()) {
      return truncated.trim();
    } else {
      // Fallback: just take first N words
      return `${words.slice(0, maxWords).join(" ")}...`;
    }
  }

  // Compression strategy implementations
  createSummarizationStrategy() {
    return {
      compress: async (content, targetTokens) => {
        // Simple extractive summarization
        const sentences = content
          .split(/[.!?]+/)
          .filter((s) => s.trim().length > 10);
        const scores = sentences.map((sentence) =>
          this.scoreSentenceImportance(sentence),
        );

        // Sort by importance and take top sentences that fit
        const rankedSentences = sentences
          .map((sentence, index) => ({ sentence, score: scores[index] }))
          .sort((a, b) => b.score - a.score);

        let summary = "";
        let currentTokens = 0;

        for (const { sentence } of rankedSentences) {
          const sentenceTokens = this.estimateTokens(sentence);
          if (currentTokens + sentenceTokens <= targetTokens) {
            summary += `${sentence.trim()}. `;
            currentTokens += sentenceTokens;
          }
        }

        return {
          content: summary.trim(),
          compressionRatio: currentTokens / this.estimateTokens(content),
        };
      },
    };
  }

  createKeyExtractionStrategy() {
    return {
      compress: async (content, targetTokens) => {
        // Extract key phrases and concepts
        const keyPhrases = this.extractKeyPhrases(content);
        const concepts = this.extractConcepts(content);
        const numbers = content.match(/\b\d+(?:\.\d+)?\b/g) || [];
        const dates = content.match(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g) || [];

        let compressed = "";
        let currentTokens = 0;

        // Add most important elements first
        const elements = [
          ...keyPhrases.slice(0, 3),
          ...concepts.slice(0, 3),
          ...numbers.slice(0, 2),
          ...dates.slice(0, 2),
        ];

        for (const element of elements) {
          const elementTokens = this.estimateTokens(`${element} `);
          if (currentTokens + elementTokens <= targetTokens) {
            compressed += `${element} `;
            currentTokens += elementTokens;
          }
        }

        return {
          content: compressed.trim(),
          compressionRatio: currentTokens / this.estimateTokens(content),
        };
      },
    };
  }

  createRedundancyRemovalStrategy() {
    return {
      compress: async (content, targetTokens) => {
        // Remove redundant phrases and repetitive content
        let compressed = content;

        // Remove repeated phrases
        const phrases = compressed.match(/\b\w+(?:\s+\w+){1,3}\b/g) || [];
        const phraseCounts = {};

        phrases.forEach((phrase) => {
          phraseCounts[phrase] = (phraseCounts[phrase] || 0) + 1;
        });

        // Remove duplicate phrases (keep first occurrence)
        Object.entries(phraseCounts).forEach(([phrase, count]) => {
          if (count > 1) {
            const regex = new RegExp(
              `\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
              "gi",
            );
            const matches = [...compressed.matchAll(regex)];

            // Remove all but first occurrence
            for (let i = matches.length - 1; i > 0; i--) {
              const match = matches[i];
              compressed =
                compressed.slice(0, match.index) +
                compressed.slice(match.index + match[0].length);
            }
          }
        });

        // Truncate if still too long
        if (this.estimateTokens(compressed) > targetTokens) {
          compressed = this.truncateToTokenLimit(compressed, targetTokens);
        }

        return {
          content: compressed,
          compressionRatio:
            this.estimateTokens(compressed) / this.estimateTokens(content),
        };
      },
    };
  }

  createContextMergingStrategy() {
    return {
      compress: async (content, _targetTokens) => {
        // This is handled by the main merging logic
        return { content, compressionRatio: 1.0 };
      },
    };
  }

  /**
   * Score sentence importance for summarization
   */
  scoreSentenceImportance(sentence) {
    let score = 0;

    // Keywords that indicate importance
    const importantKeywords = [
      "decision",
      "important",
      "critical",
      "must",
      "required",
      "key",
      "main",
      "primary",
      "essential",
      "necessary",
      "vital",
      "crucial",
    ];

    const actionKeywords = [
      "need",
      "should",
      "will",
      "plan",
      "action",
      "task",
      "goal",
    ];

    const factKeywords = [
      "is",
      "are",
      "was",
      "were",
      "has",
      "have",
      "result",
      "outcome",
    ];

    // Score based on keyword presence
    importantKeywords.forEach((keyword) => {
      if (sentence.toLowerCase().includes(keyword)) score += 3;
    });

    actionKeywords.forEach((keyword) => {
      if (sentence.toLowerCase().includes(keyword)) score += 2;
    });

    factKeywords.forEach((keyword) => {
      if (sentence.toLowerCase().includes(keyword)) score += 1;
    });

    // Bonus for numbers and specific information
    if (/\b\d+\b/.test(sentence)) score += 1;
    if (/\b[A-Z][a-z]+\s[A-Z][a-z]+\b/.test(sentence)) score += 1; // Proper nouns

    // Penalty for very short or very long sentences
    const words = sentence.split(/\s+/).length;
    if (words < 3 || words > 30) score -= 1;

    return Math.max(0, score);
  }

  /**
   * Extract key phrases from content
   */
  extractKeyPhrases(content) {
    // Simple key phrase extraction
    const phrases = [];

    // Extract noun phrases (simplified)
    const nounPhrases = content.match(/\b(?:[A-Z][a-z]*\s*){1,3}\b/g) || [];
    phrases.push(...nounPhrases.slice(0, 5));

    // Extract technical terms
    const technicalTerms =
      content.match(/\b[A-Z]{2,}\b|\b\w+(?:\.[a-z]+)+\b/g) || [];
    phrases.push(...technicalTerms);

    return [...new Set(phrases)]; // Remove duplicates
  }

  /**
   * Extract key concepts from content
   */
  extractConcepts(content) {
    const concepts = [];

    // Extract quoted content
    const quotes = content.match(/"([^"]*)"/g) || [];
    concepts.push(...quotes);

    // Extract parenthetical content
    const parenthetical = content.match(/\(([^)]*)\)/g) || [];
    concepts.push(...parenthetical);

    // Extract emphasized content (capitalized words)
    const emphasized = content.match(/\b[A-Z]{2,}\b/g) || [];
    concepts.push(...emphasized);

    return concepts;
  }

  /**
   * Get token usage statistics
   */
  getTokenUsageStats(contextItems) {
    const stats = {
      totalItems: contextItems.length,
      totalTokens: this.calculateTotalTokens(contextItems),
      averageTokensPerItem: 0,
      tokensByType: {},
      compressionOpportunities: [],
    };

    stats.averageTokensPerItem = stats.totalTokens / stats.totalItems;

    // Analyze by type
    contextItems.forEach((item) => {
      const type = item.type || "unknown";
      if (!stats.tokensByType[type]) {
        stats.tokensByType[type] = { count: 0, tokens: 0 };
      }

      const tokens = this.estimateTokens(
        item.content || item.adjustedContent || "",
      );
      stats.tokensByType[type].count++;
      stats.tokensByType[type].tokens += tokens;

      // Identify compression opportunities
      if (tokens > this.maxTokensPerContext) {
        stats.compressionOpportunities.push({
          id: item.id,
          type: item.type,
          currentTokens: tokens,
          recommendedAction: "compress",
          potentialSavings: tokens - this.maxTokensPerContext,
        });
      }
    });

    return stats;
  }
}
