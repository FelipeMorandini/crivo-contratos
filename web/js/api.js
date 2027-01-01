/** Chamadas à API. Erros viram Error com a mensagem que o servidor escreveu para o usuário. */
async function request(path, options = {}) {
  const response = await fetch(path, options);
  const isJson = response.headers.get('content-type')?.includes('json');
  const body = isJson ? await response.json() : await response.text();
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `Falha na requisição (${response.status}).`);
    error.issues = body?.error?.issues;
    error.status = response.status;
    throw error;
  }
  return body;
}

const json = (method) => (path, payload) => request(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload ?? {}) });

export const api = {
  get: (path) => request(path),
  post: json('POST'),
  patch: json('PATCH'),
  upload: (path, form) => request(path, { method: 'POST', body: form }),
  /** O /ready responde 503 quando não está pronto; aqui o corpo interessa nos dois casos. */
  ready: async () => (await fetch('/ready')).json(),
};
