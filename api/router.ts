import type { IncomingMessage, ServerResponse } from 'node:http';

process.env.PARKSY_SERVERLESS = '1';
const appPromise = import('../server').then((module) => module.default);

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestUrl = new URL(req.url || '/', 'http://vercel.local');
  const apiPath = requestUrl.searchParams.get('__api_path');
  const debugStartup = requestUrl.searchParams.get('__debug') === '1';

  if (apiPath) {
    requestUrl.searchParams.delete('__api_path');
    const query = requestUrl.searchParams.toString();
    req.url = `/api/${apiPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
  }

  try {
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    console.error('Parksy API initialization failed:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'API initialization failed.',
        ...(debugStartup && {
          details: error instanceof Error ? error.stack || error.message : String(error),
        }),
      })
    );
  }
}
