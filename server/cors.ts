import type { FastifyInstance } from 'fastify';

function isWeatherPath(url: string): boolean {
  const path = url.split('?')[0];
  return path.startsWith('/api/weather/');
}

/** 给公开查询接口加上跨域头。scope=all 用于独立 API 端口，weather 用于与管理页同端口。 */
export function registerPublicCors(app: FastifyInstance, scope: 'all' | 'weather'): void {
  app.addHook('onRequest', async (request, reply) => {
    if (scope === 'weather' && !isWeatherPath(request.url)) return;

    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'Content-Type');
    reply.header('Access-Control-Max-Age', '86400');

    if (request.method === 'OPTIONS') {
      return reply.code(204).send();
    }
  });
}
