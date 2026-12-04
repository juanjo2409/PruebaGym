/**
 * Servicio de control manual de asistencias (sin hardware ni biométricos).
 * Valida si el miembro cuenta con membresía activa al momento del ingreso.
 */

import {
  db,
  collection,
  doc,
  getDocs,
  addDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "../config/firebase.js";
import { obtenerMembresiaActivaDeMiembro } from "./membresiasService.js";

const COLLECTION_ASISTENCIAS = "asistencias";

function fechaActualIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function horaActual() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export async function listarAsistencias({ fecha = "" } = {}) {
  const ref = collection(db, COLLECTION_ASISTENCIAS);
  const consulta = fecha ? query(ref, where("fecha", "==", fecha)) : ref;
  const snapshot = await getDocs(consulta);

  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => {
      const cmpFecha = (b.fecha || "").localeCompare(a.fecha || "");
      if (cmpFecha !== 0) return cmpFecha;
      return (b.hora || "").localeCompare(a.hora || "");
    });
}

export async function registrarAsistencia({ miembroId, miembroNombre, registradoPor = "" }) {
  if (!miembroId) throw new Error("Selecciona un miembro para registrar su asistencia.");

  const membresiaActiva = await obtenerMembresiaActivaDeMiembro(miembroId);

  const payload = {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    fecha: fechaActualIso(),
    hora: horaActual(),
    membresiaActiva: Boolean(membresiaActiva),
    planActivo: membresiaActiva ? membresiaActiva.planNombre : "Sin membresía activa",
    registradoPor: (registradoPor || "").trim(),
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_ASISTENCIAS), payload);
  return { id: ref.id, ...payload };
}

export async function eliminarAsistencia(id) {
  if (!id) throw new Error("ID de asistencia inválido.");
  await deleteDoc(doc(db, COLLECTION_ASISTENCIAS, id));
}
