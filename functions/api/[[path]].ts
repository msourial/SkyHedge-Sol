/** JSON 404 for /api/* routes that are not implemented on this host. */
export const onRequest: PagesFunction = async () =>
  new Response(JSON.stringify({error: 'not found'}), {
    status: 404,
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
  });
