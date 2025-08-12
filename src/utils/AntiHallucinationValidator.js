/**
 * Anti-Hallucination Utilities for Context Optimization
 * Provides validation, fact-checking, and confidence scoring to reduce hallucinations
 */
export class AntiHallucinationValidator {
  constructor() {
    this.confidenceThreshold = 0.6;
    this.maxExtractionPerSentence = 3;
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

    this.validationRules = this.initializeValidationRules();
    this.factCheckers = this.initializeFactCheckers();
    this.contextConsistencyCache = new Map();
  }

  /**
   * Initialize validation rules to prevent hallucinations
   */
  initializeValidationRules() {
    return {
      decision: {
        requiredPatterns: [
          /\b(decided|decide|decision|choose|chose|selected|pick|option)\b/i,
        ],
        forbiddenPatterns: [
          /\b(might|maybe|perhaps|possibly|could)\b.*\b(decide|choose)\b/i,
        ],
        minConfidence: 0.7,
      },
      preference: {
        requiredPatterns: [
          /\b(prefer|like|want|dislike|hate|love|favor)\b/i,
          /\b(better|worse|best|worst)\b/i,
        ],
        forbiddenPatterns: [/\b(not sure|uncertain|unclear)\b/i],
        minConfidence: 0.6,
      },
      fact: {
        requiredPatterns: [/\b(is|are|was|were|will be|has|have|had)\b/i],
        forbiddenPatterns: [
          /\b(maybe|perhaps|might|could|possibly|seems|appears|probably)\b/i,
          /\b(think|believe|assume|guess|suppose)\b/i,
        ],
        minConfidence: 0.8,
      },
      goal: {
        requiredPatterns: [
          /\b(want to|need to|plan to|goal|objective|aim|target)\b/i,
          /\b(trying to|working on|focusing on)\b/i,
        ],
        forbiddenPatterns: [/\b(might want|could want|maybe want)\b/i],
        minConfidence: 0.7,
      },
      constraint: {
        requiredPatterns: [
          /\b(can't|cannot|unable|won't|will not|must not|mustn't)\b/i,
          /\b(limited|constraint|restriction|requirement|deadline)\b/i,
        ],
        forbiddenPatterns: [/\b(might not|probably not|possibly not)\b/i],
        minConfidence: 0.8,
      },
    };
  }

  /**
   * Initialize fact checkers for different content types
   */
  initializeFactCheckers() {
    return {
      temporal: this.createTemporalFactChecker(),
      logical: this.createLogicalFactChecker(),
      consistency: this.createConsistencyFactChecker(),
      specificity: this.createSpecificityFactChecker(),
    };
  }

  createTemporalFactChecker() {
    return {
      validate: (content) => {
        const timeReferences =
          content.match(
            /\b(yesterday|today|tomorrow|last week|next week|now|then|before|after)\b/gi,
          ) || [];
        const conflicts = this.detectTemporalConflicts(timeReferences, content);
        return {
          isValid: conflicts.length === 0,
          confidence:
            conflicts.length === 0
              ? 1.0
              : Math.max(0.1, 1.0 - conflicts.length * 0.2),
          issues: conflicts,
        };
      },
    };
  }

  createLogicalFactChecker() {
    return {
      validate: (content) => {
        const contradictions = this.detectLogicalContradictions(content);
        return {
          isValid: contradictions.length === 0,
          confidence:
            contradictions.length === 0
              ? 1.0
              : Math.max(0.1, 1.0 - contradictions.length * 0.3),
          issues: contradictions,
        };
      },
    };
  }

  createConsistencyFactChecker() {
    return {
      validate: (content, contextHistory = []) => {
        const inconsistencies = this.detectContextInconsistencies(
          content,
          contextHistory,
        );
        return {
          isValid: inconsistencies.length === 0,
          confidence:
            inconsistencies.length === 0
              ? 1.0
              : Math.max(0.2, 1.0 - inconsistencies.length * 0.25),
          issues: inconsistencies,
        };
      },
    };
  }

  createSpecificityFactChecker() {
    return {
      validate: (content) => {
        const vagueIndicators = this.detectVagueness(content);
        const specificityScore = this.calculateSpecificityScore(content);
        return {
          isValid: specificityScore > 0.4,
          confidence: specificityScore,
          issues: vagueIndicators,
        };
      },
    };
  }

  /**
   * Validate extracted content against hallucination patterns
   */
  validateExtraction(content, type, contextHistory = []) {
    const results = {
      isValid: true,
      confidence: 1.0,
      issues: [],
      adjustedContent: content,
    };

    // Apply validation rules for the specific type
    if (this.validationRules[type]) {
      const typeValidation = this.validateAgainstRules(
        content,
        this.validationRules[type],
      );
      results.confidence *= typeValidation.confidence;
      results.issues.push(...typeValidation.issues);
      results.isValid = results.isValid && typeValidation.isValid;
    }

    // Run fact checkers
    Object.entries(this.factCheckers).forEach(([name, checker]) => {
      const checkResult = checker.validate(content, contextHistory);
      results.confidence *= checkResult.confidence;
      results.issues.push(
        ...checkResult.issues.map((issue) => ({ checker: name, ...issue })),
      );
      results.isValid = results.isValid && checkResult.isValid;
    });

    // Check for uncertainty markers
    const uncertaintyCheck = this.checkUncertaintyMarkers(content);
    results.confidence *= uncertaintyCheck.confidence;
    if (uncertaintyCheck.hasUncertainty) {
      results.issues.push({
        type: "uncertainty",
        message: "Content contains uncertainty markers",
        markers: uncertaintyCheck.markers,
      });
    }

    // Apply minimum confidence threshold
    if (results.confidence < this.confidenceThreshold) {
      results.isValid = false;
      results.issues.push({
        type: "low_confidence",
        message: `Confidence ${results.confidence.toFixed(2)} below threshold ${this.confidenceThreshold}`,
      });
    }

    // Clean and adjust content if needed
    if (results.isValid) {
      results.adjustedContent = this.cleanAndAdjustContent(
        content,
        results.issues,
      );
    }

    return results;
  }

  validateAgainstRules(content, rules) {
    const result = {
      isValid: true,
      confidence: 1.0,
      issues: [],
    };

    // Check required patterns
    const hasRequiredPattern = rules.requiredPatterns.some((pattern) =>
      pattern.test(content),
    );
    if (!hasRequiredPattern) {
      result.isValid = false;
      result.confidence *= 0.3;
      result.issues.push({
        type: "missing_required_pattern",
        message: "Content does not match required patterns for this type",
      });
    }

    // Check forbidden patterns
    const hasForbiddenPattern = rules.forbiddenPatterns.some((pattern) =>
      pattern.test(content),
    );
    if (hasForbiddenPattern) {
      result.isValid = false;
      result.confidence *= 0.2;
      result.issues.push({
        type: "forbidden_pattern",
        message: "Content contains patterns that indicate uncertainty",
      });
    }

    // Apply minimum confidence for this type
    if (result.confidence < rules.minConfidence) {
      result.isValid = false;
      result.issues.push({
        type: "type_confidence_threshold",
        message: `Confidence below type threshold ${rules.minConfidence}`,
      });
    }

    return result;
  }

  detectTemporalConflicts(timeReferences, content) {
    const conflicts = [];

    // Check for contradictory time references
    if (
      timeReferences.includes("yesterday") &&
      timeReferences.includes("tomorrow")
    ) {
      conflicts.push({
        type: "temporal_contradiction",
        message: "Content references both past and future in conflicting way",
      });
    }

    // Check for impossible temporal sequences
    const pastMarkers =
      content.match(/\b(was|were|had|did|yesterday|last)\b/gi) || [];
    const futureMarkers =
      content.match(/\b(will|shall|tomorrow|next|going to)\b/gi) || [];

    if (pastMarkers.length > 0 && futureMarkers.length > 0) {
      const pastIndex = content.indexOf(pastMarkers[0]);
      const futureIndex = content.indexOf(futureMarkers[0]);

      if (
        pastIndex < futureIndex &&
        /\b(but|however|then)\b/i.test(
          content.substring(pastIndex, futureIndex),
        )
      ) {
        // This might be a valid temporal sequence
      } else if (pastIndex > futureIndex) {
        conflicts.push({
          type: "temporal_sequence_error",
          message: "Temporal sequence appears illogical",
        });
      }
    }

    return conflicts;
  }

  detectLogicalContradictions(content) {
    const contradictions = [];

    // Check for direct contradictions
    const contradictionPatterns = [
      { positive: /\bis\b/gi, negative: /\bis not\b/gi },
      { positive: /\bcan\b/gi, negative: /\bcannot\b/gi },
      { positive: /\bwill\b/gi, negative: /\bwill not\b/gi },
      { positive: /\blike\b/gi, negative: /\bdislike\b/gi },
      { positive: /\bwant\b/gi, negative: /\bdon't want\b/gi },
    ];

    contradictionPatterns.forEach(({ positive, negative }) => {
      if (positive.test(content) && negative.test(content)) {
        contradictions.push({
          type: "logical_contradiction",
          message: "Content contains contradictory statements",
        });
      }
    });

    // Check for impossible combinations
    if (/\balways\b/i.test(content) && /\bnever\b/i.test(content)) {
      contradictions.push({
        type: "absolute_contradiction",
        message: "Content contains contradictory absolutes",
      });
    }

    return contradictions;
  }

  detectContextInconsistencies(content, contextHistory) {
    const inconsistencies = [];

    if (contextHistory.length === 0) return inconsistencies;

    // Extract key entities and statements from current content
    const currentEntities = this.extractEntities(content);
    const currentStatements = this.extractStatements(content);

    // Check against historical context
    contextHistory.forEach((historicalItem, index) => {
      const historicalEntities = this.extractEntities(historicalItem.content);
      const historicalStatements = this.extractStatements(
        historicalItem.content,
      );

      // Check for entity conflicts
      currentEntities.forEach((entity) => {
        const conflictingHistorical = historicalEntities.find((historical) =>
          this.entitiesConflict(entity, historical),
        );

        if (conflictingHistorical) {
          inconsistencies.push({
            type: "entity_conflict",
            message: `Current entity conflicts with historical context`,
            current: entity,
            historical: conflictingHistorical,
            historicalIndex: index,
          });
        }
      });

      // Check for statement conflicts
      currentStatements.forEach((statement) => {
        const conflictingStatement = historicalStatements.find((historical) =>
          this.statementsConflict(statement, historical),
        );

        if (conflictingStatement) {
          inconsistencies.push({
            type: "statement_conflict",
            message: `Current statement conflicts with historical context`,
            current: statement,
            historical: conflictingStatement,
            historicalIndex: index,
          });
        }
      });
    });

    return inconsistencies;
  }

  detectVagueness(content) {
    const vagueIndicators = [];

    // Check for vague quantifiers
    const vagueQuantifiers =
      content.match(
        /\b(some|many|few|several|various|multiple|different)\b/gi,
      ) || [];
    if (vagueQuantifiers.length > 2) {
      vagueIndicators.push({
        type: "vague_quantifiers",
        message: "Excessive use of vague quantifiers",
        count: vagueQuantifiers.length,
      });
    }

    // Check for vague temporal references
    const vagueTime =
      content.match(/\b(soon|later|recently|sometime|often|usually)\b/gi) || [];
    if (vagueTime.length > 1) {
      vagueIndicators.push({
        type: "vague_temporal",
        message: "Vague temporal references",
        count: vagueTime.length,
      });
    }

    // Check for filler words
    const fillerWords =
      content.match(
        /\b(basically|essentially|generally|typically|mainly)\b/gi,
      ) || [];
    if (fillerWords.length > 2) {
      vagueIndicators.push({
        type: "filler_words",
        message: "Excessive filler words indicating vagueness",
        count: fillerWords.length,
      });
    }

    return vagueIndicators;
  }

  calculateSpecificityScore(content) {
    let score = 0.5; // Base score

    // Boost for specific numbers, dates, names
    const specifics = [
      /\b\d+\b/g, // Numbers
      /\b[A-Z][a-z]+\s[A-Z][a-z]+\b/g, // Proper names
      /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, // Dates
      /\b\w+\.(com|org|net|js|py|html)\b/g, // Technical references
    ];

    specifics.forEach((pattern) => {
      const matches = content.match(pattern) || [];
      score += matches.length * 0.1;
    });

    // Reduce for vague words
    const vagueWords =
      content.match(
        /\b(thing|stuff|something|anything|whatever|somehow)\b/gi,
      ) || [];
    score -= vagueWords.length * 0.1;

    return Math.max(0, Math.min(1, score));
  }

  checkUncertaintyMarkers(content) {
    const markers = [];
    const lowerContent = content.toLowerCase();

    this.uncertaintyMarkers.forEach((marker) => {
      if (lowerContent.includes(marker)) {
        markers.push(marker);
      }
    });

    return {
      hasUncertainty: markers.length > 0,
      markers,
      confidence: Math.max(0.1, 1.0 - markers.length * 0.2),
    };
  }

  extractEntities(content) {
    // Simple entity extraction - can be enhanced with NLP libraries
    const entities = [];

    // Extract names (capitalized words)
    const names = content.match(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)*\b/g) || [];
    names.forEach((name) => entities.push({ type: "name", value: name }));

    // Extract numbers
    const numbers = content.match(/\b\d+(?:\.\d+)?\b/g) || [];
    numbers.forEach((number) =>
      entities.push({ type: "number", value: number }),
    );

    // Extract dates
    const dates = content.match(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g) || [];
    dates.forEach((date) => entities.push({ type: "date", value: date }));

    return entities;
  }

  extractStatements(content) {
    // Extract factual statements
    const statements = [];
    const sentences = content
      .split(/[.!?]+/)
      .filter((s) => s.trim().length > 10);

    sentences.forEach((sentence) => {
      const trimmed = sentence.trim();
      if (/\b(is|are|was|were|has|have|had|will|can|cannot)\b/i.test(trimmed)) {
        statements.push({
          type: "factual",
          content: trimmed,
          subject: this.extractSubject(trimmed),
          predicate: this.extractPredicate(trimmed),
        });
      }
    });

    return statements;
  }

  extractSubject(sentence) {
    // Simple subject extraction
    const match = sentence.match(
      /^([^,]+?)(?:\s+(?:is|are|was|were|has|have|had|will|can))/i,
    );
    return match ? match[1].trim() : null;
  }

  extractPredicate(sentence) {
    // Simple predicate extraction
    const match = sentence.match(
      /(?:is|are|was|were|has|have|had|will|can)\s+(.+)$/i,
    );
    return match ? match[1].trim() : null;
  }

  entitiesConflict(entity1, entity2) {
    if (entity1.type !== entity2.type) return false;

    // Check for conflicting values of the same entity type
    if (entity1.type === "name" && entity1.value === entity2.value) {
      return false; // Same entity, no conflict
    }

    if (entity1.type === "number") {
      const val1 = parseFloat(entity1.value);
      const val2 = parseFloat(entity2.value);
      return Math.abs(val1 - val2) > Math.max(val1, val2) * 0.1; // 10% difference threshold
    }

    return false;
  }

  statementsConflict(stmt1, stmt2) {
    if (stmt1.subject !== stmt2.subject) return false;

    // Check for contradictory predicates
    const pred1 = stmt1.predicate?.toLowerCase() || "";
    const pred2 = stmt2.predicate?.toLowerCase() || "";

    // Simple contradiction detection
    const contradictions = [
      ["is", "is not"],
      ["can", "cannot"],
      ["will", "will not"],
      ["like", "dislike"],
      ["want", "don't want"],
    ];

    return contradictions.some(
      ([pos, neg]) =>
        (pred1.includes(pos) && pred2.includes(neg)) ||
        (pred1.includes(neg) && pred2.includes(pos)),
    );
  }

  cleanAndAdjustContent(content, issues) {
    let adjusted = content;

    // Add confidence indicators for uncertain content
    const uncertaintyIssues = issues.filter(
      (issue) => issue.type === "uncertainty",
    );
    if (uncertaintyIssues.length > 0) {
      adjusted = `[Uncertain] ${adjusted}`;
    }

    // Add validation warnings for low confidence
    const lowConfidenceIssues = issues.filter(
      (issue) => issue.type === "low_confidence",
    );
    if (lowConfidenceIssues.length > 0) {
      adjusted = `[Low Confidence] ${adjusted}`;
    }

    return adjusted;
  }

  /**
   * Enhanced extraction with anti-hallucination validation
   */
  validateAndExtract(sentences, extractionFunction, type, contextHistory = []) {
    const validatedExtractions = [];
    let extractionCount = 0;

    for (const sentence of sentences) {
      if (extractionCount >= this.maxExtractionPerSentence) break;

      const extractions = extractionFunction(sentence);

      for (const extraction of extractions) {
        if (extractionCount >= this.maxExtractionPerSentence) break;

        const validation = this.validateExtraction(
          extraction.content,
          type,
          contextHistory,
        );

        if (
          validation.isValid &&
          validation.confidence >= this.confidenceThreshold
        ) {
          validatedExtractions.push({
            ...extraction,
            confidence: validation.confidence,
            validationIssues: validation.issues,
            adjustedContent: validation.adjustedContent,
          });
          extractionCount++;

          // Cache for consistency checking
          this.contextConsistencyCache.set(extraction.content, {
            type,
            timestamp: Date.now(),
            confidence: validation.confidence,
          });
        }
      }
    }

    return validatedExtractions;
  }
}
