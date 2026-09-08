import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFunctionsEmulator, getFunctions, provideFunctions } from '@angular/fire/functions';
import { connectStorageEmulator, getStorage, provideStorage } from '@angular/fire/storage';

const firebaseConfig = {
  apiKey: "AIzaSyByxvKwUa4QWzsjft4vhzjZ1QuwWOYiR3I",
  authDomain: "club-sharks.firebaseapp.com",
  projectId: "club-sharks",
  storageBucket: "club-sharks.firebasestorage.app",
  messagingSenderId: "71467802008",
  appId: "1:71467802008:web:bc7df4aaaec045ed049fed",
  measurementId: "G-TNRHE4MRNK"
};

/**
 * En true, la app habla con los emuladores locales (firebase emulators:start) en vez de
 * con el proyecto real. Para probar sin tocar datos de producción.
 */
const USAR_EMULADORES = false;

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(), // <- Cambio aquí
    // anchorScrolling: los links con [fragment] (ej. el footer, "Niveles" -> /#niveles)
    // no scrolleaban a nada sin esto — Angular Router no mueve la página a un fragmento
    // por sí solo, solo actualiza la URL. scrollPositionRestoration además hace que
    // volver atrás con el navegador recupere el scroll donde estaba, en vez de arrancar
    // siempre arriba de todo.
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideFirestore(() => {
      const firestore = getFirestore();
      if (USAR_EMULADORES) connectFirestoreEmulator(firestore, 'localhost', 8080);
      return firestore;
    }),
    provideAuth(() => {
      const auth = getAuth();
      if (USAR_EMULADORES) connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
      return auth;
    }),
    provideFunctions(() => {
      const functions = getFunctions();
      if (USAR_EMULADORES) connectFunctionsEmulator(functions, 'localhost', 5001);
      return functions;
    }),
    provideStorage(() => {
      const storage = getStorage();
      if (USAR_EMULADORES) connectStorageEmulator(storage, 'localhost', 9199);
      return storage;
    }),
  ]
};