/**
 * Configuración central de Firebase (SDK modular oficial vía CDN).
 *
 * REGLAS DE SEGURIDAD:
 * - Usa únicamente la configuración pública de la app web de Firebase.
 * - NUNCA incluir claves privadas, service accounts ni secretos de servidor.
 * - Reemplaza los valores placeholder con los de tu proyecto en Firebase Console.
 */

import {
  initializeApp,
  getApps,
  getApp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROJECT_ID",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_MESSAGING_SENDER_ID",
  appId: "TU_APP_ID",
};

/**
 * Verifica si el desarrollador ya reemplazó los valores de ejemplo.
 * @returns {boolean}
 */
export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    Boolean(firebaseConfig.projectId) &&
    !firebaseConfig.apiKey.startsWith("TU_") &&
    !firebaseConfig.projectId.startsWith("TU_")
  );
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/**
 * Devuelve una instancia secundaria de Auth para que el Administrador
 * pueda crear nuevos usuarios sin cerrar su propia sesión actual.
 */
export function getSecondaryAuth() {
  const secondaryName = "secondary-user-creator";
  const existing = getApps().find((item) => item.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  return getAuth(secondaryApp);
}

export {
  app,
  auth,
  db,
  // Firebase Auth
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  // Cloud Firestore
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
};
