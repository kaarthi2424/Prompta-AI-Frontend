import { Injectable } from '@angular/core';
import { HttpInterceptor, HttpRequest, HttpHandler, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class HttpLoggerInterceptor implements HttpInterceptor {
    intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        try {
            console.log('[HTTP Interceptor] Request ->', req.method, req.urlWithParams);
            console.log('[HTTP Interceptor] Request headers ->', req.headers.keys().map(k => ({ key: k, value: req.headers.getAll(k) })));

            if (req.body instanceof FormData) {
                const entries: any[] = [];
                for (const pair of Array.from((req.body as FormData).entries())) {
                    const [k, v] = pair as [string, any];
                    if (v instanceof File) {
                        entries.push({ key: k, fileName: v.name, size: v.size, type: v.type });
                    } else {
                        entries.push({ key: k, value: v });
                    }
                }
                console.log('[HTTP Interceptor] FormData entries ->', entries);
            } else {
                console.log('[HTTP Interceptor] Request body ->', req.body);
            }
        } catch (e) {
            console.warn('[HTTP Interceptor] Could not inspect request', e);
        }

        return next.handle(req).pipe(
            tap({
                next: (evt) => console.log('[HTTP Interceptor] Response ->', req.method, req.urlWithParams, evt),
                error: (err) => console.error('[HTTP Interceptor] Response error ->', req.method, req.urlWithParams, err)
            })
        );
    }
}
