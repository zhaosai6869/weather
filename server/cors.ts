import type { FastifyInstance } from 'fastify';

function isWeatherPath(url: string): boolean {
  const path = url.split('?')[0];
  return path.startsWith('/api/weather/');
}

function requestedHeaders(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    const joined = value.map((item) => String(item).trim()).filter(Boolean).join(', ');
    return joined || '*';
  }
  const text = String(value ?? '').trim();
  return text || '*';
}

/** 给公开查询接口加上跨域头。允许任意来源，并回写浏览器预检里的请求头。 */
export function registerPublicCors(app: FastifyInstance, scope: 'all' | 'weather'): void {
  app.addHook('onRequest', async (request, reply) => {
    if (scope === 'weather' && !isWeatherPath(request.url)) return;

    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    // 前端常会带 Authorization 等头，预检必须原样放行，否则浏览器会拦截
    reply.header('Access-Control-Allow-Headers', requestedHeaders(request.headers['access-control-request-headers']));
    reply.header('Access-Control-Max-Age', '86400');

    if (request.method === 'OPTIONS') {
      return reply.code(204).send();
    }
  });
}
