<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

// CSRF defence for cookie-authenticated writes: the session cookie is SameSite=Lax,
// and state-changing requests must come from this site with a JSON body.
// Port of src/server/http.js isSameOriginJson() — adapted for the Next.js reverse proxy:
// Laravel is never hit directly by the browser, so "this site" means the frontend's own
// origin (FRONTEND_URL), not this server's own Host header.
class EnsureSameOriginJson
{
    // `same_origin:multipart` is for file uploads, which are not JSON.
    public function handle(Request $request, Closure $next, string $kind = 'json'): Response
    {
        $origin = $request->header('origin');

        if ($origin) {
            $expected = rtrim(config('app.frontend_url'), '/');
            $originNormalized = rtrim($origin, '/');

            if ($originNormalized !== $expected) {
                return response()->json(['error' => ['code' => 'bad_origin']], 403);
            }
        }

        // A write with no body (unfollow, delete, submit) has no Content-Type to check: the browser sends none.
        // It is accepted only with this site's Origin, which a browser always sends on such a request.
        if ($origin && $kind === 'json' && $this->hasNoBody($request)) {
            return $next($request);
        }

        $type = $kind === 'multipart' ? 'multipart/form-data' : 'application/json';
        if (! str_starts_with((string) $request->header('content-type'), $type)) {
            return response()->json(['error' => ['code' => 'bad_origin']], 403);
        }

        return $next($request);
    }

    private function hasNoBody(Request $request): bool
    {
        return $request->getContent() === '';
    }
}
