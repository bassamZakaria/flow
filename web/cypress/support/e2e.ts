import './commands';

// Hide fetch/XHR requests from command log to reduce noise
const app = window.top;
if (app && !app.document.head.querySelector('[data-hide-command-log-request]')) {
  const style = app.document.createElement('style');
  style.innerHTML = '.command-name-request, .command-name-xhr { display: none }';
  style.setAttribute('data-hide-command-log-request', '');
  app.document.head.appendChild(style);
}

// The web apiClient (web/src/core/api/client.ts) requires every JSON response
// to be wrapped in `{ success: boolean, data?: T, error?: ... }`. The mock
// data fixtures in cypress/support/mock-data.ts pass raw bodies because that's
// what the api was returning when the fixtures were first written. To keep
// fixtures readable we transparently wrap any non-envelope object body here,
// once, instead of editing 85 intercepts.
type Envelope = { success: boolean; data?: unknown; error?: unknown };
function isEnvelope(value: unknown): value is Envelope {
  return (
    !!value &&
    typeof value === 'object' &&
    'success' in (value as Record<string, unknown>) &&
    ('data' in (value as Record<string, unknown>) || 'error' in (value as Record<string, unknown>))
  );
}
function wrapIfPlainObject(body: unknown): unknown {
  if (body === undefined || body === null) return body;
  if (typeof body !== 'object') return body;
  if (Array.isArray(body)) return { success: true, data: body };
  if (isEnvelope(body)) return body;
  return { success: true, data: body };
}

const originalIntercept = cy.intercept.bind(cy);
type InterceptArgs = Parameters<typeof originalIntercept>;
(cy as unknown as { intercept: typeof originalIntercept }).intercept = function patchedIntercept(
  ...args: InterceptArgs
) {
  // The last arg may be a response options object. We only mutate that case.
  const last = args[args.length - 1];
  if (
    last &&
    typeof last === 'object' &&
    !Array.isArray(last) &&
    'body' in (last as Record<string, unknown>)
  ) {
    const opts = last as { body: unknown; statusCode?: number };
    // Don't wrap explicit no-content / non-200 responses.
    if (opts.statusCode === undefined || (opts.statusCode >= 200 && opts.statusCode < 300)) {
      args[args.length - 1] = { ...opts, body: wrapIfPlainObject(opts.body) } as InterceptArgs[number];
    }
  }
  return originalIntercept(...args);
};
