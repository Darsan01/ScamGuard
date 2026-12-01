export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ScamGuard AI API',
    version: '0.2.0',
    description: 'Rule-based demonstration and locally hosted traditional machine-learning SMS classifiers. No Agentic AI is implemented.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': {
      get: {
        summary: 'Check API health',
        responses: {
          '200': {
            description: 'API is responding.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/SuccessHealth' } } },
          },
        },
      },
    },
    '/scans/analyse': {
      post: {
        summary: 'Analyse a text message or URL without visiting links',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                required: ['message'],
                properties: {
                  message: { type: 'string', minLength: 1, maxLength: 5000 },
                  contentType: { type: 'string', enum: ['message', 'url'], default: 'message' },
                  modelId: {
                    type: 'string',
                    enum: ['rule_based', 'logistic_regression', 'random_forest'],
                    default: 'rule_based',
                    description: 'ML models currently support SMS message content only.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Rule-based demonstration or trained machine-learning analysis.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AnalysisResponse' } } },
          },
          '400': { description: 'Invalid request.' },
          '413': { description: 'Request exceeds the configured body limit.' },
          '429': { description: 'Rate limit exceeded.' },
        },
      },
    },
    '/scans': {
      get: {
        summary: 'List scans',
        description: 'Disabled until authentication and ownership checks are implemented.',
        responses: { '501': { description: 'History requires authentication.' } },
      },
      delete: {
        summary: 'Delete all scans',
        description: 'Disabled until authentication and ownership checks are implemented.',
        responses: { '501': { description: 'History requires authentication.' } },
      },
    },
    '/scans/{id}': {
      get: {
        summary: 'Get a scan by ID',
        description: 'Disabled until authentication and ownership checks are implemented.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '501': { description: 'History requires authentication.' } },
      },
      delete: {
        summary: 'Delete a scan by ID',
        description: 'Disabled until authentication and ownership checks are implemented.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '501': { description: 'History requires authentication.' } },
      },
    },
    '/awareness': {
      get: {
        summary: 'Get scam awareness guidance',
        responses: { '200': { description: 'Awareness guidance and source links.' } },
      },
    },
  },
  components: {
    schemas: {
      SuccessHealth: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { type: 'object' },
          requestId: { type: 'string', format: 'uuid' },
        },
      },
      AnalysisResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            type: 'object',
            required: ['scanId', 'risk', 'warningSigns', 'evidence', 'recommendations', 'analysedAt', 'detectionMethod'],
            properties: {
              scanId: { type: 'string', format: 'uuid' },
              risk: { type: 'string', enum: ['Low', 'Medium', 'High', 'Uncertain'] },
              warningSigns: { type: 'array', items: { type: 'object' } },
              evidence: { type: 'array', items: { type: 'string' } },
              recommendations: { type: 'array', items: { type: 'string' } },
              analysedAt: { type: 'string', format: 'date-time' },
              detectionMethod: {
                type: 'string',
                enum: ['rule-based demonstration', 'machine learning'],
              },
              modelPrediction: {
                type: 'object',
                description: 'Present for ML responses; score is uncalibrated and not a fraud probability.',
                properties: {
                  modelId: { type: 'string', enum: ['logistic_regression', 'random_forest'] },
                  predictedClass: { type: 'string', enum: ['ham', 'smishing'] },
                  modelVersion: { type: 'string' },
                  smishingScore: { type: 'number', minimum: 0, maximum: 1 },
                  scoreNote: { type: 'string' },
                  latencyMs: { type: 'number' },
                  explanation: { type: 'object' },
                },
              },
            },
          },
          requestId: { type: 'string', format: 'uuid' },
        },
      },
    },
  },
} as const;
