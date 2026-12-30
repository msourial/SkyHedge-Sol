/** JSON 404 for GET/POST /api with no suffix. */
export const onRequest: PagesFunction = async () =>
  new Response(JSON.stringify({error: 'not found'}), {
    status: 404,
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
  });
