import type { APIRoute, GetStaticPaths } from 'astro';

// Keep the publisher's relative paths intact, including transitive schema
// references. Never serve the entire docs tree or legacy website fixtures.
export const getStaticPaths = (() => {
  const files = import.meta.glob<string>([
    '../../../docs/ranking-kit/examples/ranking/**/*.json',
    '../../../docs/ranking-kit/schemas/*.json',
    '../../../docs/ranking-kit/ranking-system-data-schema.md',
    '../../../docs/ranking-kit/ranking-extension-dbd-1.0.md',
    '../../../docs/ranking-kit/ranking-evidence-dbd-1v1-symmetric.md',
  ], { query: '?raw', import: 'default', eager: true });
  return Object.entries(files).map(([name, body]) => ({
    params: { path: name.split('/ranking-kit/')[1] },
    props: { body },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props, params }) => new Response(props.body, {
  headers: { 'Content-Type': params.path?.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8' },
});
