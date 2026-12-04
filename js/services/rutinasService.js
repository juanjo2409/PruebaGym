/**
 * Servicio CRUD de rutinas de entrenamiento.
 * El entrenador solo lee/gestiona rutinas asociadas a sus miembros asignados.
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

const COLLECTION_RUTINAS = "rutinas";

export const NIVELES_RUTINA = ["Principiante", "Intermedio", "Avanzado"];

export async function listarRutinas(usuarioActual) {
  const ref = collection(db, COLLECTION_RUTINAS);
  const consulta =
    usuarioActual?.rol === "entrenador"
      ? query(ref, where("entrenadorUid", "==", usuarioActual.uid))
      : ref;

  const snapshot = await getDocs(consulta);
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (a.miembroNombre || "").localeCompare(b.miembroNombre || "", "es"));
}

export async function crearRutina({
  miembroId,
  miembroNombre,
  entrenadorUid,
  titulo,
  objetivo = "",
  nivel = "Principiante",
  ejercicios,
}) {
  if (!miembroId) throw new Error("Selecciona un miembro.");
  if (!entrenadorUid) throw new Error("La rutina requiere un entrenador asignado.");
  if (!(titulo || "").trim()) throw new Error("El título de la rutina es obligatorio.");
  if (!(ejercicios || "").trim()) throw new Error("Describe al menos un ejercicio.");

  const payload = {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    entrenadorUid,
    titulo: titulo.trim(),
    objetivo: (objetivo || "").trim(),
    nivel: NIVELES_RUTINA.includes(nivel) ? nivel : "Principiante",
    ejercicios: ejercicios.trim(),
    actualizadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_RUTINAS), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarRutina(
  id,
  { miembroId, miembroNombre, entrenadorUid, titulo, objetivo = "", nivel = "Principiante", ejercicios }
) {
  if (!id) throw new Error("ID de rutina inválido.");
  if (!miembroId) throw new Error("Selecciona un miembro.");
  if (!(titulo || "").trim()) throw new Error("El título de la rutina es obligatorio.");
  if (!(ejercicios || "").trim()) throw new Error("Describe al menos un ejercicio.");

  await updateDoc(doc(db, COLLECTION_RUTINAS, id), {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    entrenadorUid,
    titulo: titulo.trim(),
    objetivo: (objetivo || "").trim(),
    nivel: NIVELES_RUTINA.includes(nivel) ? nivel : "Principiante",
    ejercicios: ejercicios.trim(),
    actualizadoEn: serverTimestamp(),
  });
}

export async function eliminarRutina(id) {
  if (!id) throw new Error("ID de rutina inválido.");
  await deleteDoc(doc(db, COLLECTION_RUTINAS, id));
}
