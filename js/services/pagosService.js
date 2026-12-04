/**
 * Servicio de registro de pagos demostrativos (sin pasarela real).
 * Capa de datos: no manipula el DOM.
 */

import {
  db,
  collection,
  doc,
  getDocs,
  addDoc,
  deleteDoc,
  serverTimestamp,
} from "../config/firebase.js";

const COLLECTION_PAGOS = "pagos";

export const METODOS_PAGO_DEMO = ["Efectivo", "Transferencia", "Tarjeta (Demo)"];

export async function listarPagos() {
  const snapshot = await getDocs(collection(db, COLLECTION_PAGOS));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
}

export async function crearPago({
  miembroId,
  miembroNombre,
  membresiaId = "",
  concepto = "Pago de membresía",
  monto,
  metodo,
  fecha,
  referencia = "",
  registradoPor = "",
}) {
  if (!miembroId) throw new Error("Selecciona el miembro asociado al pago.");

  const valor = Number(monto);
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new Error("El monto del pago debe ser mayor a 0.");
  }

  if (!METODOS_PAGO_DEMO.includes(metodo)) {
    throw new Error("Selecciona un método de pago válido.");
  }

  if (!fecha) throw new Error("La fecha del pago es obligatoria.");

  const payload = {
    miembroId,
    miembroNombre: (miembroNombre || "").trim(),
    membresiaId: (membresiaId || "").trim(),
    concepto: (concepto || "Pago de membresía").trim(),
    monto: valor,
    metodo,
    fecha,
    referencia: (referencia || "").trim(),
    registradoPor: (registradoPor || "").trim(),
    esDemostrativo: true,
    creadoEn: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION_PAGOS), payload);
  return { id: ref.id, ...payload };
}

export async function eliminarPago(id) {
  if (!id) throw new Error("ID de pago inválido.");
  await deleteDoc(doc(db, COLLECTION_PAGOS, id));
}
