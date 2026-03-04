import { Component } from '@angular/core';
import { ChatbotComponent } from './chatbot/chatbot.component';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-root',
  imports: [ChatbotComponent, CommonModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent {

  title = 'demo-1';

  constructor() {
  }
}
