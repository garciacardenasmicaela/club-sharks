import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';
import { getAuth, provideAuth } from '@angular/fire/auth';

const firebaseConfig = {
  apiKey: "AIzaSyByxvKwUa4QWzsjft4vhzjZ1QuwWOYiR3I",
  authDomain: "club-sharks.firebaseapp.com",
  projectId: "club-sharks",
  storageBucket: "club-sharks.firebasestorage.app",
  messagingSenderId: "71467802008",
  appId: "1:71467802008:web:bc7df4aaaec045ed049fed",
  measurementId: "G-TNRHE4MRNK"
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(), // <- Cambio aquí
    provideRouter(routes),
    provideAnimationsAsync(),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideFirestore(() => getFirestore()),
    provideAuth(() => getAuth())
  ]
};