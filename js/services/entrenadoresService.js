/**
 * Servicio CRUD para el catálogo de entrenadores.
 * Cada entrenador puede vincularse al `usuarioUid` de una cuenta con rol `entrenador`
 * para que las reglas de Firestore filtren sus miembros asignados.
 */

import {
  db,
  collection,
  doc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "../config/firebase.js";

const COLLECTION_ENTRENADORES = "entrenadores";

export async function listarEntrenadores() {
  const snapshot = await getDocs(collection(db, COLLECTION_ENTRENADORES));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
}

export async function listarEntrenadoresActivos() {
  const entrenadores = await listarEntrenadores();
  return entrenadores.filter((item) => item.activo !== false);
}

export async function crearEntrenador({
  usuarioUid = "",
  nombre,
  especialidad = "General",
  telefono = "",
  activo = true,
}) {
  const nombreLimpio = (nombre || "").trim();
  if (!nombreLimpio) throw new Error("El nombre del entrenador es obligatorio.");

  const uidLimpio = (usuarioUid || "").trim();
  const payload = {
    usuarioUid: uidLimpio,
    nombre: nombreLimpio,
    especialidad: (especialidad || "General").trim(),
    telefono: (telefono || "").trim(),
    activo: Boolean(activo),
    creadoEn: serverTimestamp(),
  };

  if (uidLimpio) {
    await setDoc(doc(db, COLLECTION_ENTRENADORES, uidLimpio), payload);
    return { id: uidLimpio, ...payload };
  }

  const ref = await addDoc(collection(db, COLLECTION_ENTRENADORES), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarEntrenador(
  id,
  { usuarioUid = "", nombre, especialidad = "General", telefono = "", activo = true }
) {
  if (!id) throw new Error("ID de entrenador inválido.");
  const nombreLimpio = (nombre || "").trim();
  if (!nombreLimpio) throw new Error("El nombre del entrenador es obligatorio.");

  await updateDoc(doc(db, COLLECTION_ENTRENADORES, id), {
    usuarioUid: (usuarioUid || "").trim(),
    nombre: nombreLimpio,
    especialidad: (especialidad || "General").trim(),
    telefono: (telefono || "").trim(),
    activo: Boolean(activo),
  });
}

export async function eliminarEntrenador(id) {
  if (!id) throw new Error("ID de entrenador inválido.");
  await deleteDoc(doc(db, COLLECTION_ENTRENADORES, id));
}
