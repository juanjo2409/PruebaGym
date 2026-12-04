/**
 * Servicio CRUD para gestión de miembros del gimnasio.
 * Respeta el alcance por rol: un entrenador solo consulta sus miembros asignados.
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

const COLLECTION_MIEMBROS = "miembros";
const ESTADOS_VALIDOS = ["activo", "inactivo"];

/**
 * Lista miembros según el rol del usuario autenticado.
 * Para el rol `entrenador` aplica `where("entrenadorUid", "==", uid)` en coherencia
 * con `firestore.rules`.
 */
export async function listarMiembros(usuarioActual) {
  const ref = collection(db, COLLECTION_MIEMBROS);
  const consulta =
    usuarioActual?.rol === "entrenador"
      ? query(ref, where("entrenadorUid", "==", usuarioActual.uid))
      : ref;

  const snapshot = await getDocs(consulta);
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
}

async function existeDocumento(documento, excluirId = null) {
  const q = query(collection(db, COLLECTION_MIEMBROS), where("documento", "==", documento));
  const snap = await getDocs(q);
  return snap.docs.some((item) => item.id !== excluirId);
}

export async function crearMiembro({
  documento,
  nombre,
  correo = "",
  telefono = "",
  entrenadorUid = "",
  entrenadorNombre = "",
  estado = "activo",
}) {
  const docLimpio = (documento || "").trim();
  const nombreLimpio = (nombre || "").trim();

  if (!docLimpio) throw new Error("El número de documento es obligatorio.");
  if (!nombreLimpio) throw new Error("El nombre completo es obligatorio.");
  if (!ESTADOS_VALIDOS.includes(estado)) throw new Error("Estado de miembro inválido.");

  if (await existeDocumento(docLimpio)) {
    throw new Error(`Ya existe un miembro registrado con el documento ${docLimpio}.`);
  }

  const payload = {
    documento: docLimpio,
    nombre: nombreLimpio,
    correo: (correo || "").trim().toLowerCase(),
    telefono: (telefono || "").trim(),
    entrenadorUid: (entrenadorUid || "").trim(),
    entrenadorNombre: (entrenadorNombre || "").trim(),
    estado,
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_MIEMBROS), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarMiembro(
  id,
  {
    documento,
    nombre,
    correo = "",
    telefono = "",
    entrenadorUid = "",
    entrenadorNombre = "",
    estado = "activo",
  }
) {
  if (!id) throw new Error("ID de miembro inválido.");
  const docLimpio = (documento || "").trim();
  const nombreLimpio = (nombre || "").trim();

  if (!docLimpio) throw new Error("El número de documento es obligatorio.");
  if (!nombreLimpio) throw new Error("El nombre completo es obligatorio.");
  if (!ESTADOS_VALIDOS.includes(estado)) throw new Error("Estado de miembro inválido.");

  if (await existeDocumento(docLimpio, id)) {
    throw new Error(`Otro miembro ya tiene registrado el documento ${docLimpio}.`);
  }

  await updateDoc(doc(db, COLLECTION_MIEMBROS, id), {
    documento: docLimpio,
    nombre: nombreLimpio,
    correo: (correo || "").trim().toLowerCase(),
    telefono: (telefono || "").trim(),
    entrenadorUid: (entrenadorUid || "").trim(),
    entrenadorNombre: (entrenadorNombre || "").trim(),
    estado,
  });
}

export async function eliminarMiembro(id) {
  if (!id) throw new Error("ID de miembro inválido.");
  await deleteDoc(doc(db, COLLECTION_MIEMBROS, id));
}
