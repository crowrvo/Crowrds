// public/src/main.js
import App from './App.js';
import { initCardScale } from './components/CardSizeControl.js';

// aplica a escala salva antes do primeiro render (evita piscar)
initCardScale();

const { createApp } = Vue;
createApp(App).mount('#app');
