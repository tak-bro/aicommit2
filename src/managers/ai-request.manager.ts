import { ReactiveListChoice } from 'inquirer-reactive-list-prompt';
import { Observable, catchError, from, mergeMap, switchMap } from 'rxjs';

import { AIServiceFactory } from '../services/ai/ai-service.factory.js';
import { StructuredRequest } from '../services/ai/ai.service.js';
import { ProviderRegistry, createErrorChoice, withProviderMetadata } from '../services/ai/provider-registry.js';
import { ModelName, ValidConfig } from '../utils/config.js';
import { DiffCompressionConfig } from '../utils/diff-compressor.js';
import { GitDiff, applyDiffCompression } from '../utils/vcs.js';

export class AIRequestManager {
    constructor(
        private readonly config: ValidConfig,
        private readonly stagedDiff: GitDiff,
        private readonly branchName: string = '',
        private readonly recentCommits: string = ''
    ) {}

    /**
     * Apply per-model diff compression based on model config. The parser always fills
     * these three fields (mode defaults to `auto`, caps to 0), so no fallbacks here.
     */
    private getDiffForModel = (modelConfig: ValidConfig[ModelName]): GitDiff => {
        const compressionConfig: DiffCompressionConfig = {
            mode: modelConfig.diffCompression,
            maxHunkLines: modelConfig.maxHunkLines,
            maxDiffLines: modelConfig.maxDiffLines,
        };
        return applyDiffCompression(this.stagedDiff, compressionConfig);
    };

    /**
     * A structured request (split plans) needs every hunk the units list names, so it skips the
     * per-model compression that may drop hunks or headers from a large diff.
     */
    private diffFor = (modelConfig: ValidConfig[ModelName], structuredRequest?: StructuredRequest): GitDiff =>
        structuredRequest ? this.stagedDiff : this.getDiffForModel(modelConfig);

    /**
     * Safely extract hostname from URL, returning fallback on invalid URLs
     */
    private extractProviderName = (url: string | undefined): string => {
        if (!url) {
            return 'compatible';
        }
        try {
            return new URL(url).hostname;
        } catch {
            return 'compatible';
        }
    };

    createCommitMsgRequests$ = (modelNames: ModelName[]): Observable<ReactiveListChoice> => {
        return this.createServiceRequests$(modelNames, 'commit');
    };

    createCodeReviewRequests$ = (modelNames: ModelName[]): Observable<ReactiveListChoice> => {
        return this.createServiceRequests$(modelNames, 'review');
    };

    /** One raw answer per provider and model to `systemPrompt`, over the staged diff (split plans) */
    createSplitPlanRequests$ = (modelNames: ModelName[], systemPrompt: string): Observable<ReactiveListChoice> => {
        return this.createServiceRequests$(modelNames, 'review', { systemPrompt });
    };

    /**
     * Number of requests the given providers will fan out to. Each provider fires one
     * request per configured model, so this is not the same as the provider count.
     */
    countRequests = (modelNames: ModelName[]): number => {
        return modelNames.reduce((total, ai) => total + this.getModels(ai).length, 0);
    };

    /**
     * Models a provider is configured with. Single source for the fan-out width, so the
     * progress counter and the requests themselves cannot drift apart.
     */
    private getModels = (ai: ModelName): string[] => {
        const { model } = this.config[ai];
        return Array.isArray(model) ? model : [model];
    };

    private createServiceRequests$ = (
        modelNames: ModelName[],
        requestType: 'commit' | 'review',
        structuredRequest?: StructuredRequest
    ): Observable<ReactiveListChoice> => {
        return from(modelNames).pipe(
            mergeMap(ai => this.createProviderRequests$(ai, requestType, structuredRequest)),
            catchError(err => createErrorChoice('UNKNOWN', err.message || 'Unknown error'))
        );
    };

    private createProviderRequests$ = (
        ai: ModelName,
        requestType: 'commit' | 'review',
        structuredRequest?: StructuredRequest
    ): Observable<ReactiveListChoice> => {
        return from(this.getModels(ai)).pipe(mergeMap(model => this.createModelRequest$(ai, model, requestType, structuredRequest)));
    };

    private createModelRequest$ = (
        ai: ModelName,
        model: string,
        requestType: 'commit' | 'review',
        structuredRequest?: StructuredRequest
    ): Observable<ReactiveListChoice> => {
        const config = this.config[ai];

        // Handle OpenAI-compatible services
        if (config.compatible) {
            return this.createCompatibleServiceRequest$(config, model, requestType, structuredRequest);
        }

        // Use Provider Registry for built-in providers
        const modelDiff = this.diffFor(config, structuredRequest);
        return ProviderRegistry.createRequest$(
            ai,
            {
                config: { ...config, model },
                stagedDiff: modelDiff,
                keyName: model as ModelName,
                branchName: this.branchName,
                recentCommits: this.recentCommits,
                statsEnabled: this.config.useStats,
                statsDays: this.config.statsDays,
                modelNameDisplay: this.config.modelNameDisplay,
                structuredRequest,
            },
            requestType
        );
    };

    private createCompatibleServiceRequest$ = (
        config: ValidConfig[ModelName],
        model: string,
        requestType: 'commit' | 'review',
        structuredRequest?: StructuredRequest
    ): Observable<ReactiveListChoice> => {
        const startTime = Date.now();
        const providerName = this.extractProviderName(config.url);

        // Lazy-load OpenAICompatibleService to avoid importing openai SDK at startup
        const modelDiff = this.diffFor(config, structuredRequest);
        return from(import('../services/ai/openai-compatible.service.js')).pipe(
            switchMap(({ OpenAICompatibleService }) => {
                const service = AIServiceFactory.create(OpenAICompatibleService, {
                    config: {
                        ...config,
                        url: config.url || '',
                        path: config.path || '',
                        model,
                    },
                    stagedDiff: modelDiff,
                    keyName: model as ModelName,
                    branchName: this.branchName,
                    recentCommits: this.recentCommits,
                    modelNameDisplay: this.config.modelNameDisplay,
                    structuredRequest,
                });

                const request$ = requestType === 'commit' ? service.generateCommitMessage$() : service.generateCodeReview$();

                return request$.pipe(
                    withProviderMetadata({
                        provider: providerName,
                        model,
                        startTime,
                        statsEnabled: this.config.useStats,
                        statsDays: this.config.statsDays,
                    })
                );
            })
        );
    };
}
