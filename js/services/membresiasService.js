/**
 * Servicio de gestión de membresías (asignación, renovación y vigencia).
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
  query,
  where,
  serverTimestamp,
} from "../config/firebase.js";

const COLLECTION_MEMBRESIAS = "membresias";

function hoyLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sumarDiasIso(fechaIso, dias) {
  const [y, m, d] = fechaIso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + Number(dias));
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Determina el estado real de la membresía comparando fechaFin con hoy.
 */
export function calcularEstadoMembresia(membresia) {
  if (membresia.estado === "cancelada") return "cancelada";
  if (!membresia.fechaFin) return "vencida";
  return membresia.fechaFin >= hoyLocalIso() ? "activa" : "vencida";
}

export async function listarMembresias() {
  const snapshot = await getDocs(collection(db, COLLECTION_MEMBRESIAS));
  return snapshot.docs
    .map((item) => {
      const data = { id: item.id, ...item.data() };
      return { ...data, estadoActual: calcularEstadoMembresia(data) };
    })
    .sort((a, b) => (b.fechaInicio || "").localeCompare(a.fechaInicio || ""));
}

/**
 * Retorna la membresía activa más reciente de un miembro (si existe).
 */
export async function obtenerMembresiaActivaDeMiembro(miembroId) {
  if (!miembroId) return null;
  const q = query(collection(db, COLLECTION_MEMBRESIAS), where("miembroId", "==", miembroId));
  const snapshot = await getDocs(q);
  const hoy = hoyLocalIso();

  const activas = snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((m) => m.estado !== "cancelada" && m.fechaFin && m.fechaFin >= hoy)
    .sort((a, b) => (b.fechaFin || "").localeCompare(a.fechaFin || ""));

  return activas[0] || null;
}

export async function crearMembresia({
  miembroId,
  miembroNombre,
  planId,
  planNombre,
  duracionDias,
  precio,
  fechaInicio,
}) {
  if (!miembroId) throw new Error("Selecciona un miembro.");
  if (!planId) throw new Error("Selecciona un plan.");
  if (!fechaInicio) throw new Error("Indica la fecha de inicio.");

  const dias = Number(duracionDias);
  if (!Number.isFinite(dias) || dias <= 0) {
    throw new Error("El plan seleccionado no tiene una duración válida.");
  }

  const valor = Number(precio);
  if (!Number.isFinite(valor) || valor < 0) {
    throw new Error("El precio de la membresía debe ser mayor o igual a 0.");
  }

  const fechaFin = sumarDiasIso(fechaInicio, dias);
  const payload = {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    planId,
    planNombre: (planNombre || "").trim(),
    fechaInicio,
    fechaFin,
    precio: valor,
    estado: "activa",
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_MEMBRESIAS), payload);
  return { id: ref.id, ...payload, estadoActual: calcularEstadoMembresia(payload) };
}

export async function cancelarMembresia(id) {
  if (!id) throw new Error("ID de membresía inválido.");
  await updateDoc(doc(db, COLLECTION_MEMBRESIAS, id), { estado: "cancelada" });
}

export async function eliminarMembresia(id) {
  if (!id) throw new Error("ID de membresía inválido.");
  await deleteDoc(doc(db, COLLECTION_MEMBRESIAS, id));
}
