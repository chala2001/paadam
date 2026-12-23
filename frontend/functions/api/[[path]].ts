interface Env { API_ORIGIN: string }

export const onRequest: PagesFunction<Env> = ({ request, env }) => {
  const from = new URL(request.url);
  const to = new URL(from.pathname + from.search, env.API_ORIGIN);
  return fetch(new Request(to, request), { redirect: 'manual' });
};
