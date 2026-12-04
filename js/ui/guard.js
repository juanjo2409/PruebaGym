/**
 * Guard de autenticación y autorización por rol en el cliente.
 * Complementa (nunca reemplaza) las reglas de seguridad de firestore.rules.
 */

import { isFirebaseConfigured } from "../config/firebase.js";
import { obtenerSesionActual } from "../services/authService.js";

export const ROLES = {
  ADMIN: "admin",
  RECEPCIONISTA: "recepcionista",
  ENTRENADOR: "entrenador",
};

export const ROLE_LABELS = {
  [ROLES.ADMIN]: "Administrador",
  [ROLES.RECEPCIONISTA]: "Recepcionista",
  [ROLES.ENTRENADOR]: "Entrenador",
};

/**
 * Catálogo único de módulos y roles permitidos en la UI.
 * Debe mantenerse alineado con `firestore.rules`.
 */
export const NAV_ITEMS = [
  {
    id: "resumen",
    label: "Resumen",
    icon: "📊",
    roles: [ROLES.ADMIN, ROLES.RECEPCIONISTA, ROLES.ENTRENADOR],
  },
  {
    id: "miembros",
    label: "Miembros",
    icon: "👥",
    roles: [ROLES.ADMIN, ROLES.RECEPCIONISTA, ROLES.ENTRENADOR],
  },
  {
    id: "membresias",
    label: "Membresías",
    icon: "🪪",
    roles: [ROLES.ADMIN, ROLES.RECEPCIONISTA],
  },
  {
    id: "pagos",
    label: "Pagos (Demo)",
    icon: "💳",
    roles: [ROLES.ADMIN, ROLES.RECEPCIONISTA],
  },
  {
    id: "asistencias",
    label: "Asistencias",
    icon: "✅",
    roles: [ROLES.ADMIN, ROLES.RECEPCIONISTA],
  },
  {
    id: "rutinas",
    label: "Rutinas",
    icon: "🏋️",
    roles: [ROLES.ADMIN, ROLES.ENTRENADOR],
  },
  {
    id: "mediciones",
    label: "Mediciones",
    icon: "📏",
    roles: [ROLES.ADMIN, ROLES.ENTRENADOR],
  },
  {
    id: "planes",
    label: "Planes",
    icon: "📋",
    roles: [ROLES.ADMIN],
  },
  {
    id: "entrenadores",
    label: "Entrenadores",
    icon: "🧑‍🏫",
    roles: [ROLES.ADMIN],
  },
  {
    id: "reportes",
    label: "Reportes",
    icon: "📈",
    roles: [ROLES.ADMIN],
  },
  {
    id: "usuarios",
    label: "Usuarios y Roles",
    icon: "🔐",
    roles: [ROLES.ADMIN],
  },
];

/**
 * Verifica si un rol tiene permiso para ingresar a un módulo.
 * @param {string} rol
 * @param {string} moduleId
 */
export function hasAccess(rol, moduleId) {
  const item = NAV_ITEMS.find((nav) => nav.id === moduleId);
  return Boolean(item && item.roles.includes(rol));
}

/**
 * Retorna solo los módulos visibles para el rol indicado.
 * @param {string} rol
 */
export function getAllowedNavItems(rol) {
  return NAV_ITEMS.filter((item) => item.roles.includes(rol));
}

/**
 * Protege `dashboard.html`: si no hay sesión válida, redirige a `login.html`.
 */
export async function requireAuth() {
  if (!isFirebaseConfigured()) {
    window.location.replace("./login.html");
    return null;
  }

  const user = await obtenerSesionActual();
  if (!user) {
    window.location.replace("./login.html");
    return null;
  }

  return user;
}

/**
 * Protege `login.html`: si ya existe sesión activa, redirige a `dashboard.html`.
 */
export async function redirectIfAuthenticated() {
  if (!isFirebaseConfigured()) return false;

  const user = await obtenerSesionActual();
  if (user) {
    window.location.replace("./dashboard.html");
    return true;
  }
  return false;
}
