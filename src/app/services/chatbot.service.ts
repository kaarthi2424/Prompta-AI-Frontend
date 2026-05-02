import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { map, type Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class ChatbotService {

  private base = 'http://localhost:8000/chat';
  private fastapi_AI_base = 'http://localhost:8000';

  constructor(private http: HttpClient) { }

  getAllConversations(): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/getAllConversations`);
  }

  sendChat(message: string, conversationId?: string, uploadedFiles?: any[]): Observable<any> {
    const url = `${this.fastapi_AI_base}/ask`;

    // Construct the payload expected by Python's QueryRequest model
    const payload = {
      question: message,
      model_name: "gemma3:1b", // or "mistral:latest"
      conversation_id: conversationId ? conversationId : null
    };

    console.log('[ChatbotService] sendChat -> url:', url, 'payload:', payload, 'uploadedFiles:', uploadedFiles);

    return this.http.post<any>(url, payload).pipe(
      map(response => {
        console.log('[ChatbotService] sendChat raw response:', response);
        // ADAPTER: Convert Python response { "answer": "..." } 
        // to the format Angular expects { "message": "...", "conversationId": "..." }
        return {
          message: response.message,
          conversationId: response.conversationId,
          messageIndex: response.messageIndex
        };
      })
    );
  }

  // Maps Angular's "uploadFiles" to FastAPI's "/ingest"
  uploadFiles(files: File[], conversationId?: string, messageIndex?: number): Observable<any[]> {
    const url = `${this.fastapi_AI_base}/ingest`; // Pointing to FASTAPI
    const form = new FormData();

    (files || []).forEach((f) => form.append('files', f, f.name));

    // Use snake_case keys to match FastAPI arguments
    if (conversationId) {
      form.append('conversation_id', conversationId);
    }
    // Pass 0 if undefined
    form.append('message_index', (typeof messageIndex === 'number' ? messageIndex : 0).toString());

    console.log('[ChatbotService] uploadFiles -> url:', url, 'conversationId:', conversationId, 'messageIndex:', messageIndex);
    try {
      console.log('[ChatbotService] uploadFiles -> files:', (files || []).map(f => ({ name: f.name, size: f.size, type: f.type })));
      for (const entry of Array.from((form as FormData).entries())) {
        const key = entry[0];
        const val: any = entry[1];
        if (val instanceof File) {
          console.log('[ChatbotService] FormData entry ->', key, { name: val.name, size: val.size, type: val.type });
        } else {
          console.log('[ChatbotService] FormData entry ->', key, val);
        }
      }
    } catch (e) {
      console.warn('[ChatbotService] Could not enumerate FormData entries', e);
    }

    return this.http.post<any[]>(url, form).pipe(
      tap({
        next: (res) => console.log('[ChatbotService] uploadFiles response:', res),
        error: (err) => console.error('[ChatbotService] uploadFiles error:', err)
      })
    );
  }

  loadContext(conversationId: string): Observable<any> {
    const url = `${this.base}/loadContext/${conversationId}`;
    return this.http.post(url, {});
  }

  clearContext(): Observable<any> {
    const url = `${this.base}/clearContext`;
    return this.http.post(url, {});
  }

  deleteConversation(id: string): Observable<any> {
    return this.http.delete<any>(`${this.base}/deleteById/${id}`);
  }

  renameConversation(id: string, newTitle: string): Observable<string> {
    const url = `${this.base}/renameConversation/${id}`;
    const payload = { newTitle };
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.put<string>(url, payload, { headers, responseType: 'text' as 'json' });
  }

  archiveConversation(id: string): Observable<any> {
    const url = `${this.base}/Archive/${id}`;
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.put<any>(url, {}, { headers });
  }

  pinConversation(id: string): Observable<any> {
    const url = `${this.base}/pin/${id}`;
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.put<any>(url, {}, { headers });
  }
}
