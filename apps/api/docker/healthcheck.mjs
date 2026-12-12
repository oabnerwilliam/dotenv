// `HEALTHCHECK` da imagem. O `/health` responde 200 mesmo sem banco (é informação, não erro), então
// não basta o status: a API só conta como saudável com o banco de pé.
const port = process.env.PORT || 3333;

try {
  const response = await fetch(`http://127.0.0.1:${port}/health`, {
    signal: AbortSignal.timeout(4000),
  });
  const body = await response.json();
  process.exitCode = response.ok && body.database === 'up' ? 0 : 1;
} catch {
  process.exitCode = 1;
}
