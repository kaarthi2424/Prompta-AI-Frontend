# AI Agent Instructions for demo-1

## Project Overview
This is an Angular 19.2 standalone component application featuring a chatbot interface (PromptaAI) that communicates with a .NET backend API at `https://localhost:7001/Chat`.

## Architecture

### Standalone Components Pattern
- All components use Angular's standalone architecture (no NgModules)
- Import dependencies directly in component decorators: `imports: [CommonModule, FormsModule, HttpClientModule]`
- See [app.component.ts](../src/app/app.component.ts) and [chatbot.component.ts](../src/app/chatbot/chatbot.component.ts)

### Application Bootstrap
- Entry point: [main.ts](../src/main.ts) uses `bootstrapApplication()` with `appConfig`
- Configuration: [app.config.ts](../src/app/app.config.ts) provides `provideRouter` and zone change detection
- Routing: [app.routes.ts](../src/app/app.routes.ts) - currently empty array, routes not yet implemented

### Component Structure
- **AppComponent**: Container that renders `ChatbotComponent` directly in template
- **ChatbotComponent**: Main feature with chat UI, history sidebar, and HTTP integration

## Development Workflow

### Running the App
- `npm start` or `ng serve` → Development server on `http://localhost:4200/`
- `npm run build` → Production build to `dist/demo-1/`
- `npm run watch` → Development build with watch mode
- `npm test` → Karma unit tests

### Backend Dependency
- Backend API required at `https://localhost:7001/Chat` for full functionality
- Endpoints used:
  - `POST /Chat` - Send message with optional `conversationId`
  - `GET /Chat/getAllConversations` - Load conversation history
  - `DELETE /Chat/deleteById/{id}` - Delete conversation

## Project-Specific Patterns

### Styling Configuration
- **Bootstrap 5.3.8** pre-configured in [angular.json](../angular.json) styles array
- Global Bootstrap CSS loaded from `node_modules/bootstrap/dist/css/bootstrap.min.css`
- Component styles use standalone `.css` files with `styleUrl` (singular, not `styleUrls`)

### HTTP Communication Pattern
- Components inject `HttpClient` directly and import `HttpClientModule` in standalone imports
- No centralized service layer yet - HTTP calls made directly in [ChatbotComponent](../src/app/chatbot/chatbot.component.ts)
- Response parsing includes custom markdown-like formatting (bold `**text**`, italics `*text*`, numbered lists)

### Chat UI State Management
- `userBotPairs` array stores conversation display state (user/bot message pairs)
- `selectedConversationId` tracks active conversation
- `welcomeVisible` toggles between welcome screen and chat content
- Manual event listener cleanup in `ngOnDestroy` for document click handlers

### TypeScript Configuration
- Strict mode enabled with `noImplicitReturns`, `noFallthroughCasesInSwitch`
- Experimental decorators enabled for Angular
- Target: ES2022 with bundler module resolution

## Key Files
- [src/app/chatbot/chatbot.component.ts](../src/app/chatbot/chatbot.component.ts) - Main feature logic
- [src/app/chatbot/chatbot.component.html](../src/app/chatbot/chatbot.component.html) - Chat UI template
- [angular.json](../angular.json) - Build configuration with Bootstrap integration
- [package.json](../package.json) - Dependencies and npm scripts
