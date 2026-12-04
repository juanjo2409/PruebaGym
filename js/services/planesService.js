/**
 * Servicio CRUD para el catálogo de planes de membresía.
 * Capa de datos: no manipula el DOM.
 */

import {
  db,
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "../config/firebase.js";

const COLLECTION_PLANES = "planes";

function validarPlan({ nombre, duracionDias, precio }) {
  if (!(nombre || "").trim()) {
    throw new Error("El nombre del plan es obligatorio.");
  }
  const dias = Number(duracionDias);
  if (!Number.isFinite(dias) || dias <= 0) {
    throw new Error("La duración en días debe ser mayor a 0.");
  }
  const valor = Number(precio);
  if (!Number.isFinite(valor) || valor < 0) {
    throw new Error("El precio debe ser un número mayor o igual a 0.");
  }
  return { dias: Math.round(dias), valor };
}

export async function listarPlanes() {
  const snapshot = await getDocs(collection(db, COLLECTION_PLANES));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (a.precio || 0) - (b.precio || 0));
}

export async function listarPlanesActivos() {
  const planes = await listarPlanes();
  return planes.filter((plan) => plan.activo !== false);
}

export async function crearPlan({ nombre, duracionDias, precio, descripcion = "", activo = true }) {
  const { dias, valor } = validarPlan({ nombre, duracionDias, precio });

  const payload = {
    nombre: nombre.trim(),
    duracionDias: dias,
    precio: valor,
    descripcion: (descripcion || "").trim(),
    activo: Boolean(activo),
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_PLANES), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarPlan(id, { nombre, duracionDias, precio, descripcion = "", activo = true }) {
  if (!id) throw new Error("ID de plan inválido.");
  const { dias, valor } = validarPlan({ nombre, duracionDias, precio });

  await updateDoc(doc(db, COLLECTION_PLANES, id), {
    nombre: nombre.trim(),
    duracionDias: dias,
    precio: valor,
    descripcion: (descripcion || "").trim(),
    activo: Boolean(activo),
  });
}

export async function eliminarPlan(id) {
  if (!id) throw new Error("ID de plan inválido.");
  await deleteDoc(doc(db, COLLECTION_PLANES, id));
}
