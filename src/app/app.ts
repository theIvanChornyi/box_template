import { Component } from '@angular/core';
import { Editor } from './editor/editor';

@Component({
  selector: 'app-root',
  imports: [Editor],
  templateUrl: './app.html',
})
export class App {}
