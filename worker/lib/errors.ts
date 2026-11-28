export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function badRequest(message: string, details?: unknown): never {
  throw new ApiError(400, 'BAD_REQUEST', message, details);
}

export function unauthorized(message = 'Authentication required'): never {
  throw new ApiError(401, 'UNAUTHORIZED', message);
}

export function forbidden(message = 'You do not have permission for this action'): never {
  throw new ApiError(403, 'FORBIDDEN', message);
}

export function notFound(message = 'Resource not found'): never {
  throw new ApiError(404, 'NOT_FOUND', message);
}

export function conflict(message: string, details?: unknown): never {
  throw new ApiError(409, 'CONFLICT', message, details);
}

export function tooMany(message = 'Too many requests. Please try again later.'): never {
  throw new ApiError(429, 'RATE_LIMITED', message);
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
