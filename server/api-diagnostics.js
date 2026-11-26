// Log bounded categories only. Never log connection URIs, request bodies or raw errors.
export function reportApiFailure(operation, error, logger = console.error) {
  const code = error?.code === 'DATABASE_NOT_CONFIGURED'
    ? 'DATABASE_NOT_CONFIGURED'
    : error?.code === 18
      ? 'DATABASE_AUTHENTICATION_FAILED'
      : error?.name === 'MongooseServerSelectionError'
        ? 'DATABASE_CONNECTION_FAILED'
        : 'DATABASE_OPERATION_FAILED';
  logger('[fridge-api]', { operation, code });
}
