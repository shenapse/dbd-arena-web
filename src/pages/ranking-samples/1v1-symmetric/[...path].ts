import type { APIRoute, GetStaticPaths } from 'astro';
import { RANKING_SAMPLES } from '../../../lib/ranking/publications';
import { sampleIndexFiles } from '../../../lib/ranking/sample-index';

// The fictional symmetric 1v1 ranking index (src/lib/ranking/sample-index.ts):
// index.json, then a manifest and a snapshot per killer. Built only where
// RANKING_SAMPLES allows, for the preview pages that read it.
export const getStaticPaths = (() =>
  !RANKING_SAMPLES ? [] : Object.entries(sampleIndexFiles()).map(([path, body]) => ({
    params: { path },
    props: { body: JSON.stringify(body) },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response(props.body, {
  headers: { 'Content-Type': 'application/json' },
});
