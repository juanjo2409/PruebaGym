/**
 * Servicio de autenticación y gestión de usuarios/roles.
 * Capa de datos: no manipula el DOM.
 */

import {
  auth,
  db,
  getSecondaryAuth,
  isFirebaseConfigured,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "../config/firebase.js";

const COLLECTION_USUARIOS = "usuarios";
const ROLES_VALIDOS = ["admin", "recepcionista", "entrenador"];

/**
 * Traduce códigos de error de Firebase Auth a mensajes claros en español.
 * @param {unknown} error
 * @returns {string}
 */
export function mapAuthError(error) {
  const code = error?.code || "";
  const map = {
    "auth/invalid-email": "El correo electrónico no tiene un formato válido.",
    "auth/user-disabled": "Esta cuenta se encuentra deshabilitada en Firebase Auth.",
    "auth/user-not-found": "Credenciales incorrectas. Verifica correo y contraseña.",
    "auth/wrong-password": "Credenciales incorrectas. Verifica correo y contraseña.",
    "auth/invalid-credential": "Credenciales incorrectas. Verifica correo y contraseña.",
    "auth/email-already-in-use": "Ya existe un usuario registrado con ese correo.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/too-many-requests": "Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.",
    "auth/network-request-failed": "Error de red. Verifica tu conexión a internet.",
    "permission-denied": "No tienes permisos para realizar esta acción.",
  };
  return map[code] || error?.message || "Ocurrió un error inesperado de autenticación.";
}

/**
 * Consulta el perfil y rol del usuario en Firestore (colección `usuarios/{uid}`).
 * @param {string} uid
 */
export async function obtenerPerfilUsuario(uid) {
  const snap = await getDoc(doc(db, COLLECTION_USUARIOS, uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...snap.data() };
}

/**
 * Inicia sesión con correo y contraseña y valida que el perfil exista y esté activo.
 * @param {string} correo
 * @param {string} password
 */
export async function iniciarSesion(correo, password) {
  if (!isFirebaseConfigured()) {
    throw new Error("Debes configurar tus credenciales en js/config/firebase.js antes de iniciar sesión.");
  }

  const emailLimpio = correo.trim().toLowerCase();
  if (!emailLimpio || !password) {
    throw new Error("Ingresa tu correo y contraseña.");
  }

  let credential;
  try {
    credential = await signInWithEmailAndPassword(auth, emailLimpio, password);
  } catch (error) {
    throw new Error(mapAuthError(error));
  }

  const perfil = await obtenerPerfilUsuario(credential.user.uid);
  if (!perfil) {
    await signOut(auth);
    throw new Error(
      "Tu cuenta no tiene un perfil asignado en Firestore (colección 'usuarios'). Contacta al administrador."
    );
  }

  if (!perfil.activo) {
    await signOut(auth);
    throw new Error("Tu cuenta está inactiva. Contacta al administrador del gimnasio.");
  }

  if (!ROLES_VALIDOS.includes(perfil.rol)) {
    await signOut(auth);
    throw new Error("Tu perfil tiene un rol inválido. Contacta al administrador.");
  }

  return perfil;
}

/**
 * Cierra la sesión activa.
 */
export async function cerrarSesion() {
  await signOut(auth);
}

/**
 * Obtiene el perfil autenticado actual una sola vez (ideal para guards de página).
 * @returns {Promise<object | null>}
 */
export function obtenerSesionActual() {
  if (!isFirebaseConfigured()) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      unsubscribe();
      if (!fbUser) {
        resolve(null);
        return;
      }

      try {
        const perfil = await obtenerPerfilUsuario(fbUser.uid);
        if (!perfil || !perfil.activo || !ROLES_VALIDOS.includes(perfil.rol)) {
          await signOut(auth);
          resolve(null);
          return;
        }
        resolve(perfil);
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * Lista todos los usuarios registrados en Firestore (solo permitido para Admin).
 */
export async function listarUsuarios() {
  const snapshot = await getDocs(collection(db, COLLECTION_USUARIOS));
  return snapshot.docs
    .map((item) => ({ id: item.id, uid: item.id, ...item.data() }))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
}

/**
 * Crea un nuevo usuario en Firebase Auth (usando instancia secundaria para no
 * cerrar la sesión del Admin) y guarda su perfil sin contraseña en Firestore.
 */
export async function crearUsuario({ nombre, correo, password, rol, activo = true }) {
  const nombreLimpio = (nombre || "").trim();
  const correoLimpio = (correo || "").trim().toLowerCase();

  if (!nombreLimpio) throw new Error("El nombre es obligatorio.");
  if (!correoLimpio) throw new Error("El correo es obligatorio.");
  if (!password || password.length < 6) {
    throw new Error("La contraseña temporal debe tener al menos 6 caracteres.");
  }
  if (!ROLES_VALIDOS.includes(rol)) {
    throw new Error("Selecciona un rol válido.");
  }

  const secondaryAuth = getSecondaryAuth();
  let newUid = null;

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, correoLimpio, password);
    newUid = cred.user.uid;
  } catch (error) {
    throw new Error(mapAuthError(error));
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const payload = {
    nombre: nombreLimpio,
    correo: correoLimpio,
    rol,
    activo: Boolean(activo),
    creadoEn: serverTimestamp(),
  };

  await setDoc(doc(db, COLLECTION_USUARIOS, newUid), payload);
  return { id: newUid, uid: newUid, ...payload };
}

/**
 * Actualiza los datos de perfil/rol/estado de un usuario (nunca guarda contraseñas).
 */
export async function actualizarUsuario(uid, { nombre, correo, rol, activo }) {
  const nombreLimpio = (nombre || "").trim();
  const correoLimpio = (correo || "").trim().toLowerCase();

  if (!uid) throw new Error("UID de usuario inválido.");
  if (!nombreLimpio) throw new Error("El nombre es obligatorio.");
  if (!ROLES_VALIDOS.includes(rol)) throw new Error("Rol inválido.");

  await updateDoc(doc(db, COLLECTION_USUARIOS, uid), {
    nombre: nombreLimpio,
    correo: correoLimpio,
    rol,
    activo: Boolean(activo),
  });
}

/**
 * Elimina el perfil del usuario en Firestore (bloquea su acceso de inmediato).
 */
export async function eliminarUsuario(uid) {
  if (!uid) throw new Error("UID de usuario inválido.");
  await deleteDoc(doc(db, COLLECTION_USUARIOS, uid));
}
