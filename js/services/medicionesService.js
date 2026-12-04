/**
 * Servicio de seguimiento físico y mediciones antropométricas.
 * Calcula automáticamente el IMC y su clasificación.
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

const COLLECTION_MEDICIONES = "mediciones";

/**
 * Calcula el Índice de Masa Corporal (IMC) y su categoría.
 */
export function calcularImc(pesoKg, alturaCm) {
  const peso = Number(pesoKg);
  const altura = Number(alturaCm);
  if (!Number.isFinite(peso) || peso <= 0 || !Number.isFinite(altura) || altura <= 0) {
    throw new Error("El peso (kg) y la altura (cm) deben ser mayores a 0.");
  }

  const alturaMetros = altura / 100;
  const imc = Number((peso / (alturaMetros * alturaMetros)).toFixed(1));

  let categoria = "Normal";
  if (imc < 18.5) categoria = "Bajo peso";
  else if (imc < 25) categoria = "Normal";
  else if (imc < 30) categoria = "Sobrepeso";
  else categoria = "Obesidad";

  return { imc, categoria };
}

export async function listarMediciones(usuarioActual) {
  const ref = collection(db, COLLECTION_MEDICIONES);
  const consulta =
    usuarioActual?.rol === "entrenador"
      ? query(ref, where("entrenadorUid", "==", usuarioActual.uid))
      : ref;

  const snapshot = await getDocs(consulta);
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
}

export async function crearMedicion({
  miembroId,
  miembroNombre,
  entrenadorUid,
  fecha,
  pesoKg,
  alturaCm,
  porcentajeGrasa = "",
  observaciones = "",
}) {
  if (!miembroId) throw new Error("Selecciona un miembro.");
  if (!entrenadorUid) throw new Error("La medición requiere un entrenador asignado.");
  if (!fecha) throw new Error("La fecha de medición es obligatoria.");

  const { imc, categoria } = calcularImc(pesoKg, alturaCm);
  const grasa = porcentajeGrasa === "" || porcentajeGrasa === null ? null : Number(porcentajeGrasa);

  const payload = {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    entrenadorUid,
    fecha,
    pesoKg: Number(pesoKg),
    alturaCm: Number(alturaCm),
    imc,
    categoriaImc: categoria,
    porcentajeGrasa: Number.isFinite(grasa) ? grasa : null,
    observaciones: (observaciones || "").trim(),
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_MEDICIONES), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarMedicion(
  id,
  { miembroId, miembroNombre, entrenadorUid, fecha, pesoKg, alturaCm, porcentajeGrasa = "", observaciones = "" }
) {
  if (!id) throw new Error("ID de medición inválido.");
  if (!miembroId) throw new Error("Selecciona un miembro.");
  if (!fecha) throw new Error("La fecha de medición es obligatoria.");

  const { imc, categoria } = calcularImc(pesoKg, alturaCm);
  const grasa = porcentajeGrasa === "" || porcentajeGrasa === null ? null : Number(porcentajeGrasa);

  await updateDoc(doc(db, COLLECTION_MEDICIONES, id), {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    entrenadorUid,
    fecha,
    pesoKg: Number(pesoKg),
    alturaCm: Number(alturaCm),
    imc,
    categoriaImc: categoria,
    porcentajeGrasa: Number.isFinite(grasa) ? grasa : null,
    observaciones: (observaciones || "").trim(),
  });
}

export async function eliminarMedicion(id) {
  if (!id) throw new Error("ID de medición inválido.");
  await deleteDoc(doc(db, COLLECTION_MEDICIONES, id));
}
