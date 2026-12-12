// Partner and admin addresses of City Guide.
// This tiny worker forwards every request, unchanged, to the main City Guide worker through a
// Cloudflare service binding. The browser keeps this address, and the main worker serves only
// the matching part of the app (see lib/sites.ts). No secrets live here.
export default {
  async fetch(request, env) {
    return env.APP.fetch(request);
  },
};
