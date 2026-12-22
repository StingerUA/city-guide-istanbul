/**
 * Some sandboxed browser contexts serialize a same-origin form POST's Origin
 * header as "null". Accept it only when Fetch Metadata confirms a top-level
 * navigation from this exact origin; never allow cross-site or subresource calls.
 * @param {Request} request
 */
export function isTrustedOpaqueSameOriginNavigation(request) {
  return request.headers.get('origin') === 'null' &&
    request.headers.get('sec-fetch-site') === 'same-origin' &&
    request.headers.get('sec-fetch-mode') === 'navigate' &&
    request.headers.get('sec-fetch-dest') === 'document' &&
    request.headers.get('sec-fetch-user') === '?1';
}
