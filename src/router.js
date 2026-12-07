/**
 * Path matching with `:params`, in about forty lines.
 *
 * A mock server does not need a router framework: the paths are literals and
 * placeholders, and anything fancier belongs in the real API.
 */
export function compileRoute(route) {
  const segments = route.path.split('/').filter(Boolean);
  return {
    ...route,
    segments,
    match(method, pathname) {
      if (method !== route.method) return null;
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length !== segments.length) return null;

      const params = {};
      for (let i = 0; i < segments.length; i += 1) {
        const segment = segments[i];
        if (segment.startsWith(':')) {
          params[segment.slice(1)] = decodeURIComponent(parts[i]);
        } else if (segment !== parts[i]) {
          return null;
        }
      }
      return params;
    },
  };
}

export function compileRoutes(routes) {
  return routes.map(compileRoute);
}

export function findRoute(compiled, method, pathname) {
  for (const route of compiled) {
    const params = route.match(method, pathname);
    if (params) return { route, params };
  }
  return null;
}

/** A path that exists for another method is a 405, not a 404. */
export function allowedMethods(compiled, pathname) {
  return compiled
    .filter((route) => route.match('GET', pathname) || route.match('POST', pathname) || route.match('PUT', pathname) || route.match('PATCH', pathname) || route.match('DELETE', pathname))
    .map((route) => route.method);
}
