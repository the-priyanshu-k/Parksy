import type { IncomingMessage, ServerResponse } from 'node:http';

process.env.PARKSY_SERVERLESS = '1';
const appPromise = import('../server').then((module) => module.default);

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestUrl = new URL(req.url || '/', 'http://vercel.local');
  const apiPath = requestUrl.searchParams.get('__api_path');

  if (apiPath) {
    requestUrl.searchParams.delete('__api_path');
    const query = requestUrl.searchParams.toString();
    req.url = `/api/${apiPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
  }

  const app = await appPromise;
  app(req, res);
}
