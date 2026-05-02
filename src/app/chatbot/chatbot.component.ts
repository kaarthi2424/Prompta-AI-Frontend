import { Component, OnInit, OnDestroy, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatbotService } from '../services/chatbot.service';

@Component({
  selector: 'app-chatbot',
  templateUrl: './chatbot.component.html',
  styleUrls: ['./chatbot.component.css'],
  standalone: true,
  imports: [CommonModule, FormsModule]
})
export class ChatbotComponent implements OnInit, OnDestroy {
  userMessage: string = '';
  chatHistory: { sender: string; text: string }[] = [];
  conversations: any[] = [];
  welcomeVisible = true;
  userBotPairs: { user: string, bot: string, files?: { fileName: string, ext?: string }[] }[] = [];
  attachedConversationFiles: { fileName: string, ext?: string }[] = [];
  sideOpen: boolean = true;
  selectedConversationId: string | null = null;

  // Rename modal state
  renameModalVisible: boolean = false;
  renameTitle: string = '';
  renameTargetConversation: any = null;
  renameError: string | null = null;

  // Search modal state
  searchModalVisible: boolean = false;
  searchQuery: string = '';
  searchResults: any[] = [];
  private searchDebounceTimer: any = null;
  private streamingTimers: Map<number, any> = new Map();
  streamCompleted: boolean = false;
  toastVisible: boolean = false;
  toastMessage: string = '';
  private toastTimer: any = null;
  // Archived modal state
  archivedModalVisible: boolean = false;
  archivedConversations: any[] = [];
  // Scroll to bottom button
  showScrollButton: boolean = false;

  @ViewChild('aiInput') aiInput!: ElementRef<HTMLTextAreaElement> | null;
  selectedFiles: File[] = [];

  constructor(private chatbotService: ChatbotService, private cdr: ChangeDetectorRef) { }

  ngOnInit() {
    document.addEventListener('click', this.onDocumentClick);
    this.loadConversations();
    this.setupScrollListener();
  }

  private streamResponse(pairIndex: number, fullText: string): Promise<void> {
    this.streamCompleted = false;
    return new Promise((resolve) => {
      const existing = this.streamingTimers.get(pairIndex);
      if (existing) {
        clearTimeout(existing);
        this.streamingTimers.delete(pairIndex);
      }

      const tokens = fullText.match(/\S+\s*/g) || [];
      let i = 0;
      let accumulated = '';
      const step = () => {
        if (i >= tokens.length) {
          this.streamingTimers.delete(pairIndex);
          resolve();
          return;
        }
        accumulated += tokens[i];
        try {
          this.userBotPairs[pairIndex].bot = this.parseBotResponse(accumulated);
        } catch (e) {
          this.userBotPairs[pairIndex].bot = accumulated;
        }
        setTimeout(() => this.scrollToBottom(), 0);
        i++;
        const t = setTimeout(step, 40);
        this.streamingTimers.set(pairIndex, t);
      };
      this.streamCompleted = true;
      step();
    });
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.onDocumentClick);
    this.streamingTimers.forEach((t) => clearTimeout(t));
    this.streamingTimers.clear();
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.removeScrollListener();
  }

  private onDocumentClick = (event: MouseEvent) => {
    const openDetails = document.querySelectorAll('details.tile-actions[open]');
    openDetails.forEach((el) => {
      if (!el.contains(event.target as Node)) {
        (el as HTMLDetailsElement).open = false;
      }
    });
  }

  onTileToggle(event: Event) {
    const current = event.target as HTMLDetailsElement | null;
    if (!current) return;
    if (!current.open) return;
    const openDetails = document.querySelectorAll('details.tile-actions[open]');
    openDetails.forEach((el) => {
      if (el !== current) {
        (el as HTMLDetailsElement).open = false;
      }
    });
  }

  selectConversation(convo: any, highlightMessageIndex?: number) {
    if (!convo) return;

    // 1. First, tell Backend to clear any previous conversation's chunks
    this.chatbotService.clearContext().subscribe(() => {

      // 2. Now proceed with normal UI updates (Existing Logic)
      this.selectedConversationId = convo.conversationId;
      this.welcomeVisible = false;

      const msgs: any[] = convo.messages || [];
      const pairs: { user: string; bot: string, files?: { fileName: string, ext?: string }[] }[] = [];
      let highlightPairIndex: number | null = null;
      let matchedRole: 'user' | 'bot' | null = null;

      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i];
        if (m.sender && m.sender.toLowerCase() === 'user') {
          const userText = m.messageText || '';
          let botText = '';
          if (i + 1 < msgs.length && msgs[i + 1].sender && msgs[i + 1].sender.toLowerCase() !== 'user') {
            botText = this.parseBotResponse(msgs[i + 1].messageText || '');
          }

          // Detect attached files on the message using common backend keys
          const attachedFiles: { fileName: string, ext?: string }[] = [];
          const rawFiles = (m.fileNames || m.files || m.attachments || m.uploadedFiles || m.uploaded_files || m.fileList || m.filesUploaded || m.uploads || m.attachedFiles || m.attachments_list || m.files_list);
          if (rawFiles) {
            const fileArr = Array.isArray(rawFiles) ? rawFiles : [rawFiles];
            fileArr.forEach((f: any) => {
              let fileName = '';
              if (typeof f === 'string') fileName = f;
              else if (f && (f.fileName || f.file_name || f.filename || f.name)) fileName = f.fileName || f.file_name || f.filename || f.name;
              if (fileName) {
                const ext = fileName.includes('.') ? (fileName.split('.').pop() || '').toUpperCase().slice(0, 4) : '';
                attachedFiles.push({ fileName, ext });
              }
            });
          }

          const pairIndex = pairs.length;
          pairs.push({ user: userText, bot: botText, files: attachedFiles.length ? attachedFiles : undefined });

          if (typeof highlightMessageIndex === 'number' && highlightMessageIndex === i) {
            highlightPairIndex = pairIndex;
            matchedRole = 'user';
          }
          if (typeof highlightMessageIndex === 'number' && i + 1 === highlightMessageIndex) {
            highlightPairIndex = pairIndex;
            matchedRole = 'bot';
          }
        }
      }
      this.userBotPairs = pairs;

      // Set attachedConversationFiles to files from the most recent user message (last pair)
      this.attachedConversationFiles = [];
      if (pairs && pairs.length) {
        const lastPair = pairs[pairs.length - 1];
        if (lastPair && lastPair.files && lastPair.files.length) {
          this.attachedConversationFiles = lastPair.files.slice();
        }
      }

      setTimeout(() => {
        this.scrollToBottom();
        if (typeof highlightPairIndex === 'number' && highlightPairIndex >= 0) {
          this.scrollToPair(highlightPairIndex, matchedRole);
        }
      }, 0);

      // 3. Finally, load the specific context for THIS conversation
      if (this.selectedConversationId) {
        this.chatbotService.loadContext(this.selectedConversationId).subscribe({
          next: (res) => console.log('RAG Context loaded:', res),
          error: (err) => console.error('Failed to load RAG context', err)
        });
      }
    });
  }

  private scrollToPair(pairIndex: number, role: 'user' | 'bot' | null) {
    const container = document.querySelector('.chat-window-section .flex-grow-1.overflow-auto') as HTMLElement | null;
    if (!container) return;
    const el = document.getElementById(`pair-${pairIndex}`) as HTMLElement | null;
    if (!el) return;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      const top = el.offsetTop - (parseFloat(getComputedStyle(container).paddingTop || '0') || 0) - 8;
      container.scrollTop = Math.max(0, top);
    }
    const target = el.querySelector(role === 'bot' ? '.bot-pop' : '.user-pop') as HTMLElement | null || el.querySelector('.bot-pop, .user-pop') as HTMLElement | null;
    if (target) {
      target.classList.add('search-highlight');
      setTimeout(() => target.classList.remove('search-highlight'), 2200);
    }
  }

  openNewConversation() {
    // Clear context when clicking "New Conversation"
    this.chatbotService.clearContext().subscribe();

    this.selectedConversationId = null;
    this.userBotPairs = [];
    this.chatHistory = [];
    this.userMessage = '';
    this.attachedConversationFiles = [];
    this.welcomeVisible = true;
    setTimeout(() => this.scrollToBottom(), 0);
  }

  openSearch() {
    this.searchQuery = '';
    this.searchResults = [];
    this.searchModalVisible = true;
  }

  openArchived() {
    this.archivedModalVisible = true;
  }

  closeArchivedModal() {
    this.archivedModalVisible = false;
  }

  onSearchInput() {
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.performSearch();
    }, 180);
  }

  closeSearchModal() {
    this.searchModalVisible = false;
    this.searchQuery = '';
    this.searchResults = [];
  }

  performSearch() {
    const q = (this.searchQuery || '').trim().toLowerCase();
    if (!q) { this.searchResults = []; return; }
    const results: any[] = [];
    (this.conversations || []).forEach((c: any) => {
      const convoName = (c.conversationName || '').toLowerCase();
      const msgs = c.messages || [];

      // find most recent message (from end) that contains the query — ignore markdown
      let matchedMessage: string | null = null;
      let matchedIndex: number = -1;
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (m && m.messageText) {
          const cleaned = this.stripMarkdown(m.messageText).toLowerCase();
          if (cleaned.includes(q)) {
            matchedMessage = this.stripMarkdown(m.messageText);
            matchedIndex = i;
            break;
          }
        }
      }

      if (convoName.includes(q)) {
        // conversation name matched — prefer most recent matching message if available, else last message (cleaned)
        const snippet = matchedMessage || (msgs.length ? this.stripMarkdown(msgs[msgs.length - 1].messageText || '') : '');
        const idx = matchedIndex !== -1 ? matchedIndex : (msgs.length ? msgs.length - 1 : -1);
        results.push({ ...c, _matchSnippet: snippet, _matchIndex: idx });
      } else if (matchedMessage) {
        results.push({ ...c, _matchSnippet: matchedMessage, _matchIndex: matchedIndex });
      }
    });
    this.searchResults = results;
  }

  public stripMarkdown(text: string): string {
    if (!text) return '';
    let t = text;
    // remove fenced code blocks
    t = t.replace(/```[\s\S]*?```/g, '');
    // replace inline code with its content
    t = t.replace(/`([^`]*)`/g, '$1');
    // remove images
    t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
    // replace links with link text
    t = t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    // bold/italic markers
    t = t.replace(/\*\*(.*?)\*\*/g, '$1');
    t = t.replace(/__(.*?)__/g, '$1');
    t = t.replace(/\*(.*?)\*/g, '$1');
    t = t.replace(/_(.*?)_/g, '$1');
    // headings
    t = t.replace(/^#+\s*/gm, '');
    // list markers
    t = t.replace(/^\s*[-*+]\s+/gm, '');
    t = t.replace(/^\s*\d+\.\s+/gm, '');
    // strip HTML tags
    t = t.replace(/<[^>]+>/g, '');
    // collapse whitespace
    t = t.replace(/\s+/g, ' ').trim();
    return t;
  }

  toggleSide() {
    this.sideOpen = !this.sideOpen;
  }

  onLogoClick() {
    if (!this.sideOpen) {
      this.sideOpen = true;
    }
  }

  get selectedConversationName(): string {
    if (!this.selectedConversationId) return '';
    const convo = this.conversations.find(c => c.conversationId === this.selectedConversationId);
    return convo && convo.conversationName ? convo.conversationName : '';
  }

  parseBotResponse(text: string): string {
    // 1. Closed Code Blocks (multi-line)
    text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (match, lang, code) => {
      const safeCode = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<pre><div class="code-header">${lang || 'code'}</div><code>${safeCode}</code></pre>`;
    });

    // 2. Unclosed Code Block (handles real-time streaming smoothly)
    if (text.includes('```')) {
      text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*)$/, (match, lang, code) => {
        const safeCode = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `<pre><div class="code-header">${lang || 'code'}</div><code>${safeCode}</code></pre>`;
      });
    }

    // 3. Inline Code (single backticks)
    text = text.replace(/`([^`]+)`/g, (match, code) => {
      const safeCode = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<code>${safeCode}</code>`;
    });

    // 4. Bold, Italics, Headings
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
    text = text.replace(/^###\s*(.+)$/gm, '<h3>$1</h3>');

    // 5. Lists
    text = text.replace(/^\s*\*\s+(.+)$/gm, '<li>$1</li>');
    text = text.replace(/^(\d+)\.\s+(.+)$/gm, '<li><strong>$1.</strong> $2</li>');
    text = text.replace(/(?:<li>[\s\S]*?<\/li>\s*)+/g, (m) => `<ul>${m}</ul>`);

    // 6. Convert remaining newlines to <br>, EXCLUDING newlines inside <pre> blocks
    text = text.replace(/<pre[\s\S]*?<\/pre>|\n/g, (match) => {
      return match === '\n' ? '<br>' : match;
    });

    // 7. Cleanup <br> tags injected around HTML block elements
    text = text.replace(/<br>\s*(<\/li>|<\/ul>)/g, '$1');
    text = text.replace(/<br>\s*<li>/g, '<li>');
    text = text.replace(/<\/li>\s*<br>\s*<li>/g, '</li><li>');
    text = text.replace(/<br>\s*<pre>/g, '<pre>');
    text = text.replace(/<\/pre>\s*<br>/g, '</pre>');

    return text;
  }

  sendMessage() {
    const message = this.userMessage.trim();
    if (!message && (!this.selectedFiles || this.selectedFiles.length === 0)) return;
    this.welcomeVisible = false;

    // --- FIX 1: Generate Conversation ID immediately if it doesn't exist ---
    if (!this.selectedConversationId) {
      this.selectedConversationId = self.crypto.randomUUID(); // Generates a v4 UUID
    }

    // --- FIX 2: Calculate Message Index ---
    // If it's a new chat, index is 0. If existing, it's the next index.
    // Note: Files are usually attached to the USER message.
    const currentMsgIndex = this.userBotPairs.length;

    const proceedToChatSend = (uploadedFilesData?: Array<any>) => {
      const uploadedFilesForChat = (uploadedFilesData && uploadedFilesData.length) ? uploadedFilesData.map(f => ({ fileName: f.fileName || f.filename || f.name || f.file_name || '', content: f.content || f.data || '' })) : undefined;

      const newPair = {
        user: message || (this.selectedFiles.length ? '[file upload]' : ''),
        bot: 'Thinking...',
        files: (uploadedFilesForChat && uploadedFilesForChat.length) ? uploadedFilesForChat.map(f => {
          const fileName = f.fileName || '';
          const ext = (fileName && fileName.indexOf('.') !== -1) ? (fileName.split('.').pop() || '').toUpperCase().slice(0, 4) : '';
          return { fileName, ext };
        }) : undefined
      };

      this.userBotPairs.push(newPair);
      const pairIndex = this.userBotPairs.length - 1;
      setTimeout(() => this.scrollToBottom(), 0);

      // Pass the PRE-GENERATED ID to the chat endpoint
      this.chatbotService.sendChat(message, this.selectedConversationId!, uploadedFilesForChat).subscribe({
        next: (response) => {
          console.log('Chat response:', response);
          this.streamResponse(pairIndex, response.message).then(() => {
            this.loadConversations();
          });
        },
        error: (error) => {
          this.userBotPairs[pairIndex].bot = 'Error: Unable to get response.';
          console.log('Error:', error);
        }
      });
      this.userMessage = '';
      this.resetInputHeight();
    };

    if (this.selectedFiles && this.selectedFiles.length) {
      const filesToUpload = this.selectedFiles.slice();
      const fallbackUploadedFiles = filesToUpload.map(f => ({ fileName: f.name || '', content: '' }));
      this.showToast('Uploading files...');

      // --- FIX 3: Pass the ID and Index to the upload endpoint ---
      console.log('[ChatbotComponent] Uploading files -> conversationId:', this.selectedConversationId, 'messageIndex:', currentMsgIndex, 'files:', filesToUpload.map(f => ({ name: f.name, size: f.size, type: f.type })));
      this.chatbotService.uploadFiles(filesToUpload, this.selectedConversationId, currentMsgIndex).subscribe({
        next: (res) => {
          console.log('[ChatbotComponent] uploadFiles response:', res);
          this.showToast('Files uploaded');
          const resp = Array.isArray(res) && res.length ? res : fallbackUploadedFiles;
          proceedToChatSend(resp);
          // clear selectedFiles only after we created the chat pair
          this.selectedFiles = [];
          try { this.cdr.markForCheck(); } catch (e) { }
        },
        error: (err) => {
          console.error('[ChatbotComponent] Upload failed', err);
          this.showToast('File upload failed');
          proceedToChatSend(fallbackUploadedFiles);
          this.selectedFiles = [];
          try { this.cdr.markForCheck(); } catch (e) { }
        }
      });
    } else {
      proceedToChatSend();
    }
    this.resetInputHeight();
  }

  // Helper to reset height
  resetInputHeight() {
    setTimeout(() => {
      try {
        const el = this.aiInput && this.aiInput.nativeElement ? this.aiInput.nativeElement : document.querySelector('.input-with-icon .ai-textbox') as HTMLTextAreaElement | null;
        if (el) el.style.height = '44px';
      } catch (e) { }
    }, 0);
  }

  onInputKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  autoResize(target: HTMLTextAreaElement | null) {
    const el = (target as HTMLTextAreaElement) || (this.aiInput && this.aiInput.nativeElement);
    if (!el) return;
    el.style.height = 'auto';
    const max = 220;
    const newHeight = Math.min(el.scrollHeight, max);
    el.style.height = newHeight + 'px';
  }

  onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement | null;
    if (!input || !input.files) return;
    const files = Array.from(input.files || []);
    if (files.length === 0) return;
    this.selectedFiles = files;
    console.log('[ChatbotComponent] onFilesSelected -> selectedFiles:', files.map(f => ({ name: f.name, size: f.size, type: f.type })));
    this.showToast('Files uploaded');
    try { this.cdr.markForCheck(); } catch (e) { }
    if (input) input.value = '';
  }

  getFileExt(file: File | null | undefined): string {
    if (!file || !file.name) return '';
    const parts = file.name.split('.');
    if (parts.length < 2) return '';
    return (parts.pop() || '').toUpperCase().slice(0, 4);
  }

  getFileExtFromName(name: string | null | undefined): string {
    if (!name) return '';
    const parts = name.split('.');
    if (parts.length < 2) return '';
    return (parts.pop() || '').toUpperCase().slice(0, 4);
  }

  removeSelectedFile(index: number) {
    if (index < 0 || index >= this.selectedFiles.length) return;
    this.selectedFiles.splice(index, 1);
    this.showToast('File removed');
  }

  loadConversations() {
    this.chatbotService.getAllConversations().subscribe({
      next: (data) => {
        const all = data || [];
        this.conversations = (all as any[])
          .filter((c: any) => c && (c.isArchived == 0))
          .sort((a: any, b: any) => {
            const aPinned = a.isPinned === 1 ? 1 : 0;
            const bPinned = b.isPinned === 1 ? 1 : 0;
            return bPinned - aPinned;
          });
        this.archivedConversations = (all as any[]).filter((c: any) => c && (c.isArchived == 1));
      },
      error: (err) => {
        console.error('Failed to load conversations', err);
        this.conversations = [];
      }
    });
  }

  renameConversation(convo: any) {
    if (!convo) return;
    this.renameTargetConversation = convo;
    this.renameTitle = convo.conversationName || '';
    this.renameError = null;
    this.renameModalVisible = true;
  }

  closeRenameModal() {
    this.renameModalVisible = false;
    this.renameTitle = '';
    this.renameTargetConversation = null;
    this.renameError = null;
  }

  saveRename() {
    if (!this.renameTargetConversation) return;
    const id = this.renameTargetConversation.conversationId;
    const payload = { newTitle: this.renameTitle };
    this.chatbotService.renameConversation(id, this.renameTitle).subscribe({
      next: () => {
        this.loadConversations();
        this.closeRenameModal();
      },
      error: (err) => {
        console.error('Failed to rename conversation', err);
        this.renameError = 'Failed to rename conversation';
      }
    });
  }

  archiveConversation(convo: any) {
    this.chatbotService.archiveConversation(convo.conversationId).subscribe({
      next: () => {
        this.loadConversations();

        this.openNewConversation();
      },
      error: (err) => {
        this.openNewConversation();
        this.loadConversations();
        console.error('Failed to archive conversation', err);
      }
    });
  }

  pinConversation(convo: any) {
    this.chatbotService.pinConversation(convo.conversationId).subscribe({
      next: () => {
        this.loadConversations();
      },
      error: (err) => {
        console.error('Failed to pin conversation', err);
      }
    });
  }

  deleteConversation(convo: any) {
    this.chatbotService.deleteConversation(convo.conversationId).subscribe({
      next: () => {
        this.loadConversations();
        this.openNewConversation();
      },
      error: (err) => {
        this.openNewConversation();
        this.loadConversations();
        console.error('Failed to delete conversation', err);
      }
    });
  }

  // Utility to strip HTML tags from bot response (returns plain text)
  stripHtml(html: string): string {
    if (!html) return '';
    const d = document.createElement('div');
    d.innerHTML = html;
    return (d.textContent || d.innerText || '').trim();
  }

  private fallbackCopy(text: string) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      // ignore
    }
  }

  // Copy handler used by template buttons
  copyText(text: string) {
    if (!text) return;
    if (navigator && (navigator as any).clipboard && (navigator as any).clipboard.writeText) {
      (navigator as any).clipboard.writeText(text)
        .then(() => this.showToast('Copied to clipboard'))
        .catch(() => { this.fallbackCopy(text); this.showToast('Copied to clipboard'); });
    } else {
      this.fallbackCopy(text);
      this.showToast('Copied to clipboard');
    }
  }

  private showToast(msg: string, duration: number = 1600) {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastMessage = msg;
    this.toastVisible = true;
    this.toastTimer = setTimeout(() => {
      this.toastVisible = false;
      this.toastTimer = null;
    }, duration);
  }

  private scrollToBottom() {
    const container = document.querySelector('.chat-window-section .flex-grow-1.overflow-auto') as HTMLElement | null;
    if (!container) return;
    try {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } catch (e) {
      container.scrollTop = container.scrollHeight;
    }
    // After scrolling, hide the button
    setTimeout(() => {
      this.showScrollButton = false;
      this.cdr.markForCheck();
    }, 600);
  }

  private setupScrollListener() {
    setTimeout(() => {
      const container = document.querySelector('.chat-window-section .flex-grow-1.overflow-auto') as HTMLElement | null;
      if (container) {
        container.addEventListener('scroll', this.onChatScroll);
      }
    }, 100);
  }

  private removeScrollListener() {
    const container = document.querySelector('.chat-window-section .flex-grow-1.overflow-auto') as HTMLElement | null;
    if (container) {
      container.removeEventListener('scroll', this.onChatScroll);
    }
  }

  private onChatScroll = () => {
    const container = document.querySelector('.chat-window-section .flex-grow-1.overflow-auto') as HTMLElement | null;
    if (!container) return;
    const scrollTop = container.scrollTop;
    const scrollHeight = container.scrollHeight;
    const clientHeight = container.clientHeight;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const threshold = 150;
    this.showScrollButton = distanceFromBottom > threshold;
    this.cdr.markForCheck();
  }

  scrollToBottomClick() {
    this.scrollToBottom();
  }
}