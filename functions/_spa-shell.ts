/** Serve the SPA shell on the demo host only. Other hosts fall through to static assets. */
const DEMO_HOST = /^(?:[a-z0-9-]+\.)?skyhedge-demo\.pages\.dev$/i;

type PagesContext = {
  request: Request;
  env: { ASSETS: { fetch: (input: Request | URL | string) => Promise<Response> } };
  next: () => Promise<Response>;
};

export async function serveDemoSpaShell(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  if (!DEMO_HOST.test(url.hostname)) {
    return context.next();
  }
  const asset = await context.env.ASSETS.fetch(new URL("/index.html", url.origin));
  return new Response(asset.body, { status: 200, headers: asset.headers });
}
