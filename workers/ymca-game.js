/**
 * Cloudflare Worker: ymca-game
 *
 * The game is a static Vite bundle served by a Hugging Face static Space. HF's CDN is fine
 * but the hostname is long and `.static.hf.space` refuses to serve the app at some origins,
 * so this Worker puts a short, controllable hostname in front of it:
 *
 *     https://ymca-game.jc-bose.workers.dev/            <- what you share
 *     https://crazylemonade-ymca-3d-world.static.hf.space/   <- what it proxies to
 *
 * It is a straight passthrough: same path, same query, same body. Nothing is rewritten, so
 * a deploy is nothing more than `bash tools/hf_space_deploy.sh` — the Worker picks the new
 * build up on the next request. HTML gets a short TTL so a new deploy shows up quickly;
 * hashed bundles under /assets/ are immutable and cached for a year.
 */
const ORIGIN = 'https://crazylemonade-ymca-3d-world.static.hf.space';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = ORIGIN + url.pathname + url.search;

    const upstream = await fetch(new Request(target, request));

    const headers = new Headers(upstream.headers);
    headers.set('access-control-allow-origin', '*');
    headers.delete('content-security-policy');
    // HTML gets a SHORT ttl on purpose. With 120 s, a deploy followed by a refresh looked
    // like a failed deploy — the edge handed back the previous index.html and the page kept
    // loading the old hashed bundle. 30 s keeps cache benefit without that confusion.
    headers.set(
      'cache-control',
      url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=30, must-revalidate'
    );

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers
    });
  }
};
