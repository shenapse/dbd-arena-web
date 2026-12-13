import type { APIRoute, GetStaticPaths } from 'astro';
import { sampleIndexFiles } from '../../../lib/ranking/sample-index';

// The fictional symmetric 1v1 ranking index (src/lib/ranking/sample-index.ts):
// index.json, then a manifest and a snapshot per killer.
export const getStaticPaths = (() =>
  Object.entries(sampleIndexFiles()).map(([path, body]) => ({
    params: { path },
    props: { body: JSON.stringify(body) },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response(props.body, {
  headers: { 'Content-Type': 'application/json' },
});
