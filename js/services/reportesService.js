/**
 * Servicio de reportes e indicadores consolidados (solo Administrador).
 * Reutiliza los servicios de dominio para evitar duplicar consultas a Firestore.
 */

import { listarMiembros } from "./miembrosService.js";
import { listarMembresias } from "./membresiasService.js";
import { listarPagos, METODOS_PAGO_DEMO } from "./pagosService.js";
import { listarAsistencias } from "./asistenciasService.js";
import { listarPlanes } from "./planesService.js";
import { listarEntrenadores } from "./entrenadoresService.js";

function hoyIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sumarDias(iso, dias) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + dias);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Genera el consolidado general para la vista de Reportes y exportación CSV.
 */
export async function obtenerReporteGeneral(usuarioAdmin) {
  const [miembros, membresias, pagos, asistencias, planes, entrenadores] = await Promise.all([
    listarMiembros(usuarioAdmin),
    listarMembresias(),
    listarPagos(),
    listarAsistencias(),
    listarPlanes(),
    listarEntrenadores(),
  ]);

  const hoy = hoyIso();
  const mesActual = hoy.slice(0, 7); // YYYY-MM
  const limiteProximas = sumarDias(hoy, 7);

  const miembrosActivos = miembros.filter((m) => m.estado === "activo").length;
  const membresiasActivas = membresias.filter((m) => m.estadoActual === "activa");
  const membresiasVencidas = membresias.filter((m) => m.estadoActual === "vencida").length;
  const membresiasProximasAVencer = membresiasActivas
    .filter((m) => m.fechaFin >= hoy && m.fechaFin <= limiteProximas)
    .sort((a, b) => a.fechaFin.localeCompare(b.fechaFin));

  const pagosMes = pagos.filter((p) => (p.fecha || "").startsWith(mesActual));
  const ingresosMes = pagosMes.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const ingresosTotales = pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);

  const ingresosPorMetodo = METODOS_PAGO_DEMO.map((metodo) => {
    const filtrados = pagos.filter((p) => p.metodo === metodo);
    return {
      metodo,
      cantidad: filtrados.length,
      total: filtrados.reduce((acc, p) => acc + (Number(p.monto) || 0), 0),
    };
  });

  const asistenciasHoy = asistencias.filter((a) => a.fecha === hoy).length;
  const asistenciasMes = asistencias.filter((a) => (a.fecha || "").startsWith(mesActual)).length;

  return {
    kpis: {
      totalMiembros: miembros.length,
      miembrosActivos,
      membresiasActivas: membresiasActivas.length,
      membresiasPorVencer: membresiasProximasAVencer.length,
      membresiasVencidas,
      ingresosMes,
      ingresosTotales,
      asistenciasHoy,
      asistenciasMes,
      totalPlanes: planes.length,
      totalEntrenadores: entrenadores.length,
    },
    ingresosPorMetodo,
    membresiasProximasAVencer,
    datasets: {
      miembros,
      membresias,
      pagos,
      asistencias,
    },
  };
}
