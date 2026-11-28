import { errorResponse, json, withSecurityHeaders } from './lib/http';
import { ApiError } from './lib/errors';
import { handleStudentLookup, handlePublicationStatus } from './routes/student';
import { handleAdminAuth } from './routes/admin/auth';
import { handleDashboard } from './routes/admin/dashboard';
import { handleResource } from './routes/admin/resources';
import {
  handleUpload,
  handleUploadsList,
  handleUploadDetail,
  handleImportPreview,
  handleImportCorrection,
  handleImportApproval
} from './routes/admin/uploads';
import { handlePublication } from './routes/admin/publication';
import { handleAuditLogs } from './routes/admin/audit';
import type { Env, EnvContext } from './types';

async function route(ctx: EnvContext): Promise<Response> {
  const { request, url } = ctx;
  const parts = url.pathname.split('/').filter(Boolean);

  if (request.method === 'OPTIONS') return json({ status: 'ok' });

  if (parts[0] !== 'api') throw new ApiError(404, 'NOT_FOUND', 'Endpoint not found.');

  if (parts[1] === 'health' && parts.length === 2) return json({ status: 'ok', service: 'cce-exam-companion' });

  if (parts[1] === 'student') {
    if (parts[2] === 'lookup' && parts.length === 3) return handleStudentLookup(ctx);
    if (parts[2] === 'publication-status' && parts.length === 3) return handlePublicationStatus(ctx);
  }

  if (parts[1] === 'admin') {
    if (parts[2] === 'auth' && parts.length >= 4) return handleAdminAuth(ctx, parts.slice(3).join('/'));
    if (parts[2] === 'dashboard' && parts.length === 3) return handleDashboard(ctx);
    if (parts[2] === 'audit-logs' && parts.length === 3) return handleAuditLogs(ctx);
    if (parts[2] === 'publication' && parts.length === 4) return handlePublication(ctx, parts[3]);

    if (parts[2] === 'resources') {
      if (parts.length === 4) return handleResource(ctx, parts[3]);
      if (parts.length === 5) return handleResource(ctx, parts[3], parts[4]);
    }

    if (parts[2] === 'uploads') {
      if (parts.length === 3) {
        if (request.method === 'GET') return handleUploadsList(ctx);
        return handleUpload(ctx);
      }
      if (parts.length === 4 && request.method === 'GET') return handleUploadDetail(ctx, parts[3]);
    }

    if (parts[2] === 'imports' && parts.length === 4) {
      if (parts[3] === 'approve') throw new ApiError(400, 'BAD_REQUEST', 'An upload id is required.');
      return handleImportPreview(ctx, parts[3]);
    }

    if (parts[2] === 'imports' && parts.length === 5 && parts[4] === 'approve') {
      return handleImportApproval(ctx, parts[3]);
    }

    if (parts[2] === 'import-records' && parts.length === 4) return handleImportCorrection(ctx, parts[3]);
  }

  throw new ApiError(404, 'NOT_FOUND', 'Endpoint not found.');
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const context: EnvContext = { request, env, ctx, url: new URL(request.url) };
    let response: Response;
    try {
      response = await route(context);
    } catch (error) {
      response = errorResponse(error);
    }
    return withSecurityHeaders(response, request, env);
  }
} satisfies ExportedHandler<Env>;
