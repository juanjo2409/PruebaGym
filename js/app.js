/**
 * Orquestador principal del dashboard (`dashboard.html`).
 * Conecta la sesión autenticada, el menú por rol, el router y las vistas
 * consumiendo únicamente los servicios de dominio y componentes de UI.
 */

import { ROLES, ROLE_LABELS, getAllowedNavItems, requireAuth } from "./ui/guard.js";
import { initRouter } from "./ui/router.js";
import {
  escapeHtml,
  todayIso,
  formatCurrency,
  formatDate,
  renderBadge,
  renderStatCard,
  renderTable,
  openFormModal,
  confirmAction,
  showToast,
} from "./ui/components.js";
import { exportToCsv } from "./ui/exportCsv.js";

import {
  cerrarSesion,
  listarUsuarios,
  crearUsuario,
  actualizarUsuario,
  eliminarUsuario,
} from "./services/authService.js";
import {
  listarPlanes,
  listarPlanesActivos,
  crearPlan,
  actualizarPlan,
  eliminarPlan,
} from "./services/planesService.js";
import {
  listarEntrenadores,
  listarEntrenadoresActivos,
  crearEntrenador,
  actualizarEntrenador,
  eliminarEntrenador,
} from "./services/entrenadoresService.js";
import {
  listarMiembros,
  crearMiembro,
  actualizarMiembro,
  eliminarMiembro,
} from "./services/miembrosService.js";
import {
  listarMembresias,
  crearMembresia,
  cancelarMembresia,
  eliminarMembresia,
} from "./services/membresiasService.js";
import {
  METODOS_PAGO_DEMO,
  listarPagos,
  crearPago,
  eliminarPago,
} from "./services/pagosService.js";
import {
  listarAsistencias,
  registrarAsistencia,
  eliminarAsistencia,
} from "./services/asistenciasService.js";
import {
  NIVELES_RUTINA,
  listarRutinas,
  crearRutina,
  actualizarRutina,
  eliminarRutina,
} from "./services/rutinasService.js";
import {
  listarMediciones,
  crearMedicion,
  actualizarMedicion,
  eliminarMedicion,
} from "./services/medicionesService.js";
import { obtenerReporteGeneral } from "./services/reportesService.js";

// ============================================================================
// Helpers de renderizado interno
// ============================================================================

function filtrarPorTexto(items, texto, campos) {
  const q = (texto || "").trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) =>
    campos.some((campo) => String(item[campo] ?? "").toLowerCase().includes(q))
  );
}

function badgeEstadoMembresia(estado) {
  if (estado === "activa") return renderBadge("Activa", "success");
  if (estado === "cancelada") return renderBadge("Cancelada", "neutral");
  return renderBadge("Vencida", "danger");
}

function badgeImc(categoria) {
  if (categoria === "Normal") return renderBadge(categoria, "success");
  if (categoria === "Obesidad") return renderBadge(categoria, "danger");
  return renderBadge(categoria || "—", "warning");
}

/**
 * Enlaza acciones de tabla sobre un contenedor recién renderizado (evita fugas
 * de listeners entre cambios de vista o búsquedas) y centraliza manejo de errores.
 */
function bindTableActions(rootElement, handler) {
  rootElement?.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    try {
      await handler(btn.dataset.action, btn.dataset.id);
    } catch (error) {
      showToast(error?.message || "No se pudo completar la acción.", "error");
    }
  });
}

// ============================================================================
// Vistas por módulo (una función limpia por responsabilidad)
// ============================================================================

function crearVistas(user) {
  // 1. RESUMEN (adaptado a las colecciones permitidas para cada rol)
  async function vistaResumen(container, { navigate }) {
    if (user.rol === ROLES.ADMIN) {
      const reporte = await obtenerReporteGeneral(user);
      const { kpis, membresiasProximasAVencer } = reporte;

      container.innerHTML = `
        <section class="kpi-grid">
          ${renderStatCard({
            label: "Miembros activos",
            value: `${kpis.miembrosActivos} / ${kpis.totalMiembros}`,
            hint: "Registrados en el gimnasio",
          })}
          ${renderStatCard({
            label: "Membresías activas",
            value: kpis.membresiasActivas,
            hint: `${kpis.membresiasPorVencer} vencen en 7 días`,
            accent: "info",
          })}
          ${renderStatCard({
            label: "Ingresos del mes (Demo)",
            value: formatCurrency(kpis.ingresosMes),
            hint: `Acumulado: ${formatCurrency(kpis.ingresosTotales)}`,
            accent: "warning",
          })}
          ${renderStatCard({
            label: "Asistencias hoy",
            value: kpis.asistenciasHoy,
            hint: `${kpis.asistenciasMes} ingresos en el mes`,
          })}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2>Membresías próximas a vencer (próximos 7 días)</h2>
              <p class="card-subtitle">Seguimiento preventivo para renovaciones</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-nav="membresias">
              Ir a Membresías
            </button>
          </div>
          ${renderTable({
            columns: [
              { label: "Miembro", key: "miembroNombre" },
              { label: "Plan", key: "planNombre" },
              { label: "Vence", render: (row) => formatDate(row.fechaFin) },
              { label: "Estado", render: (row) => badgeEstadoMembresia(row.estadoActual) },
            ],
            rows: membresiasProximasAVencer,
            emptyMessage: "No hay membresías por vencer en los próximos 7 días.",
          })}
        </section>
      `;
    } else if (user.rol === ROLES.RECEPCIONISTA) {
      const hoy = todayIso();
      const [miembros, membresias, pagos, asistenciasHoy] = await Promise.all([
        listarMiembros(user),
        listarMembresias(),
        listarPagos(),
        listarAsistencias({ fecha: hoy }),
      ]);

      const activos = miembros.filter((m) => m.estado === "activo").length;
      const memActivas = membresias.filter((m) => m.estadoActual === "activa").length;
      const pagosHoy = pagos
        .filter((p) => p.fecha === hoy)
        .reduce((acc, p) => acc + (Number(p.monto) || 0), 0);

      container.innerHTML = `
        <section class="kpi-grid">
          ${renderStatCard({ label: "Miembros activos", value: activos, hint: `Total: ${miembros.length}` })}
          ${renderStatCard({ label: "Membresías vigentes", value: memActivas, accent: "info" })}
          ${renderStatCard({ label: "Pagos hoy (Demo)", value: formatCurrency(pagosHoy), accent: "warning" })}
          ${renderStatCard({ label: "Asistencias hoy", value: asistenciasHoy.length })}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2>Ingresos registrados hoy (${formatDate(hoy)})</h2>
              <p class="card-subtitle">Accesos rápidos de recepción</p>
            </div>
            <div class="toolbar-group">
              <button type="button" class="btn btn-primary btn-sm" data-nav="asistencias">Registrar asistencia</button>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="pagos">Registrar pago</button>
            </div>
          </div>
          ${renderTable({
            columns: [
              { label: "Hora", key: "hora" },
              { label: "Miembro", key: "miembroNombre" },
              {
                label: "Membresía",
                render: (row) =>
                  row.membresiaActiva
                    ? renderBadge(row.planActivo || "Vigente", "success")
                    : renderBadge("Sin membresía activa", "warning"),
              },
            ],
            rows: asistenciasHoy,
            emptyMessage: "Aún no se registran asistencias hoy.",
          })}
        </section>
      `;
    } else {
      const [miembros, rutinas, mediciones] = await Promise.all([
        listarMiembros(user),
        listarRutinas(user),
        listarMediciones(user),
      ]);

      container.innerHTML = `
        <section class="kpi-grid">
          ${renderStatCard({ label: "Mis miembros asignados", value: miembros.length })}
          ${renderStatCard({ label: "Rutinas registradas", value: rutinas.length, accent: "info" })}
          ${renderStatCard({ label: "Mediciones registradas", value: mediciones.length, accent: "warning" })}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2>Mis miembros asignados</h2>
              <p class="card-subtitle">Solo se muestran los miembros vinculados a tu cuenta de entrenador</p>
            </div>
            <div class="toolbar-group">
              <button type="button" class="btn btn-primary btn-sm" data-nav="rutinas">Gestionar rutinas</button>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="mediciones">Registrar medición</button>
            </div>
          </div>
          ${renderTable({
            columns: [
              { label: "Documento", key: "documento" },
              { label: "Nombre", key: "nombre" },
              { label: "Teléfono", key: "telefono" },
              {
                label: "Estado",
                render: (row) =>
                  row.estado === "activo"
                    ? renderBadge("Activo", "success")
                    : renderBadge("Inactivo", "neutral"),
              },
            ],
            rows: miembros,
            emptyMessage: "Aún no tienes miembros asignados por administración o recepción.",
          })}
        </section>
      `;
    }

    container.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.nav));
    });
  }

  // 2. MIEMBROS (Admin y Recepcionista: CRUD | Entrenador: solo consulta de asignados)
  async function vistaMiembros(container, { reload }) {
    const puedeEditar = user.rol === ROLES.ADMIN || user.rol === ROLES.RECEPCIONISTA;
    const [miembros, entrenadores] = await Promise.all([
      listarMiembros(user),
      puedeEditar ? listarEntrenadoresActivos() : Promise.resolve([]),
    ]);

    let filtro = "";

    const abrirModalMiembro = (miembro = null) => {
      const opcionesEntrenador = [
        { value: "", label: "Sin entrenador asignado" },
        ...entrenadores.map((ent) => ({
          value: ent.usuarioUid || "",
          label: ent.usuarioUid
            ? `${ent.nombre} (${ent.especialidad || "General"})`
            : `${ent.nombre} — sin cuenta de usuario vinculada`,
        })),
      ];

      openFormModal({
        title: miembro ? "Editar miembro" : "Nuevo miembro",
        initialValues: miembro || { estado: "activo", entrenadorUid: "" },
        fields: [
          { name: "documento", label: "Número de documento", required: true, placeholder: "Ej. 1012345678" },
          { name: "nombre", label: "Nombre completo", required: true, placeholder: "Ej. Laura Gómez" },
          { name: "correo", label: "Correo electrónico", type: "email", placeholder: "laura@correo.com" },
          { name: "telefono", label: "Teléfono", placeholder: "300 000 0000" },
          {
            name: "entrenadorUid",
            label: "Entrenador asignado",
            type: "select",
            options: opcionesEntrenador,
            hint: "Solo los entrenadores vinculados a un usuario pueden ver a sus miembros.",
          },
          {
            name: "estado",
            label: "Estado",
            type: "select",
            options: [
              { value: "activo", label: "Activo" },
              { value: "inactivo", label: "Inactivo" },
            ],
          },
        ],
        onSubmit: async (values) => {
          const entSel = entrenadores.find((e) => e.usuarioUid && e.usuarioUid === values.entrenadorUid);
          const payload = {
            ...values,
            entrenadorUid: entSel ? entSel.usuarioUid : "",
            entrenadorNombre: entSel ? entSel.nombre : "",
          };

          if (miembro) {
            await actualizarMiembro(miembro.id, payload);
            showToast("Miembro actualizado correctamente.", "success");
          } else {
            await crearMiembro(payload);
            showToast("Miembro registrado correctamente.", "success");
          }
          await reload();
        },
      });
    };

    const pintar = () => {
      const filtrados = filtrarPorTexto(miembros, filtro, ["documento", "nombre", "correo", "entrenadorNombre"]);

      container.innerHTML = `
        <section class="card">
          <div class="toolbar">
            <div class="toolbar-group">
              <input
                type="search"
                id="search-miembros"
                class="search-input"
                placeholder="Buscar por documento, nombre o entrenador..."
                value="${escapeHtml(filtro)}"
              />
            </div>
            ${
              puedeEditar
                ? `<button type="button" id="btn-nuevo-miembro" class="btn btn-primary">+ Nuevo miembro</button>`
                : `<span class="badge badge-info">Vista de consulta (asignados)</span>`
            }
          </div>

          ${renderTable({
            columns: [
              { label: "Documento", key: "documento" },
              { label: "Nombre", key: "nombre" },
              { label: "Contacto", render: (row) => `${escapeHtml(row.correo || "—")}<br><small>${escapeHtml(row.telefono || "")}</small>` },
              { label: "Entrenador", render: (row) => escapeHtml(row.entrenadorNombre || "Sin asignar") },
              {
                label: "Estado",
                render: (row) =>
                  row.estado === "activo"
                    ? renderBadge("Activo", "success")
                    : renderBadge("Inactivo", "neutral"),
              },
            ],
            rows: filtrados,
            emptyMessage: "No se encontraron miembros.",
            actions: puedeEditar
              ? () => [
                  { label: "Editar", action: "edit", variant: "btn-secondary" },
                  { label: "Eliminar", action: "delete", variant: "btn-danger" },
                ]
              : null,
          })}
        </section>
      `;

      const input = container.querySelector("#search-miembros");
      input?.addEventListener("input", (e) => {
        filtro = e.target.value;
        pintar();
        const nextInput = container.querySelector("#search-miembros");
        nextInput?.focus();
        nextInput?.setSelectionRange(filtro.length, filtro.length);
      });

      container.querySelector("#btn-nuevo-miembro")?.addEventListener("click", () => abrirModalMiembro());

      bindTableActions(container.querySelector(".card"), async (action, id) => {
        const target = miembros.find((m) => m.id === id);
        if (!target) return;

        if (action === "edit") {
          abrirModalMiembro(target);
        } else if (action === "delete") {
          const ok = await confirmAction({
            title: "Eliminar miembro",
            message: `¿Deseas eliminar a ${target.nombre} (${target.documento})?`,
            confirmLabel: "Eliminar",
          });
          if (!ok) return;
          await eliminarMiembro(target.id);
          showToast("Miembro eliminado.", "success");
          await reload();
        }
      });
    };

    pintar();
  }

  // 3. MEMBRESÍAS (Admin y Recepcionista)
  async function vistaMembresias(container, { reload }) {
    const [membresias, miembros, planes] = await Promise.all([
      listarMembresias(),
      listarMiembros(user),
      listarPlanesActivos(),
    ]);

    let estadoFiltro = "todas";
    let textoFiltro = "";

    const abrirModalMembresia = () => {
      if (!miembros.length || !planes.length) {
        showToast("Debes tener al menos un miembro y un plan activo registrados.", "warning");
        return;
      }

      const planInicial = planes[0];
      openFormModal({
        title: "Asignar / Renovar membresía",
        initialValues: {
          miembroId: miembros[0].id,
          planId: planInicial.id,
          fechaInicio: todayIso(),
          precio: planInicial.precio,
        },
        fields: [
          {
            name: "miembroId",
            label: "Miembro",
            type: "select",
            required: true,
            options: miembros.map((m) => ({ value: m.id, label: `${m.nombre} (${m.documento})` })),
          },
          {
            name: "planId",
            label: "Plan",
            type: "select",
            required: true,
            options: planes.map((p) => ({
              value: p.id,
              label: `${p.nombre} — ${p.duracionDias} días (${formatCurrency(p.precio)})`,
            })),
          },
          { name: "fechaInicio", label: "Fecha de inicio", type: "date", required: true },
          {
            name: "precio",
            label: "Precio acordado (COP)",
            type: "number",
            min: 0,
            required: true,
            hint: "La fecha de vencimiento se calcula automáticamente según la duración del plan.",
          },
        ],
        onFieldChange: (name, value, form) => {
          if (name === "planId") {
            const plan = planes.find((p) => p.id === value);
            if (plan && form.elements.precio) {
              form.elements.precio.value = plan.precio;
            }
          }
        },
        onSubmit: async (values) => {
          const miembro = miembros.find((m) => m.id === values.miembroId);
          const plan = planes.find((p) => p.id === values.planId);
          await crearMembresia({
            miembroId: miembro.id,
            miembroNombre: miembro.nombre,
            planId: plan.id,
            planNombre: plan.nombre,
            duracionDias: plan.duracionDias,
            precio: values.precio,
            fechaInicio: values.fechaInicio,
          });
          showToast("Membresía asignada correctamente.", "success");
          await reload();
        },
      });
    };

    const pintar = () => {
      let lista = filtrarPorTexto(membresias, textoFiltro, ["miembroNombre", "planNombre"]);
      if (estadoFiltro !== "todas") {
        lista = lista.filter((m) => m.estadoActual === estadoFiltro);
      }

      container.innerHTML = `
        <section class="card">
          <div class="toolbar">
            <div class="toolbar-group">
              <input
                type="search"
                id="search-membresias"
                class="search-input"
                placeholder="Buscar miembro o plan..."
                value="${escapeHtml(textoFiltro)}"
              />
              <select id="filter-estado-membresia" class="form-control" style="width:auto;">
                <option value="todas" ${estadoFiltro === "todas" ? "selected" : ""}>Todos los estados</option>
                <option value="activa" ${estadoFiltro === "activa" ? "selected" : ""}>Activas</option>
                <option value="vencida" ${estadoFiltro === "vencida" ? "selected" : ""}>Vencidas</option>
                <option value="cancelada" ${estadoFiltro === "cancelada" ? "selected" : ""}>Canceladas</option>
              </select>
            </div>
            <button type="button" id="btn-nueva-membresia" class="btn btn-primary">+ Asignar membresía</button>
          </div>

          ${renderTable({
            columns: [
              { label: "Miembro", key: "miembroNombre" },
              { label: "Plan", key: "planNombre" },
              { label: "Inicio", render: (row) => formatDate(row.fechaInicio) },
              { label: "Vencimiento", render: (row) => formatDate(row.fechaFin) },
              { label: "Precio", render: (row) => formatCurrency(row.precio) },
              { label: "Estado", render: (row) => badgeEstadoMembresia(row.estadoActual) },
            ],
            rows: lista,
            emptyMessage: "No hay membresías registradas con este filtro.",
            actions: (row) => {
              const btns = [];
              if (row.estadoActual === "activa") {
                btns.push({ label: "Cancelar", action: "cancel", variant: "btn-secondary" });
              }
              btns.push({ label: "Eliminar", action: "delete", variant: "btn-danger" });
              return btns;
            },
          })}
        </section>
      `;

      container.querySelector("#search-membresias")?.addEventListener("input", (e) => {
        textoFiltro = e.target.value;
        pintar();
        const el = container.querySelector("#search-membresias");
        el?.focus();
        el?.setSelectionRange(textoFiltro.length, textoFiltro.length);
      });

      container.querySelector("#filter-estado-membresia")?.addEventListener("change", (e) => {
        estadoFiltro = e.target.value;
        pintar();
      });

      container.querySelector("#btn-nueva-membresia")?.addEventListener("click", abrirModalMembresia);

      bindTableActions(container.querySelector(".card"), async (action, id) => {
        const target = membresias.find((m) => m.id === id);
        if (!target) return;

        if (action === "cancel") {
          const ok = await confirmAction({
            title: "Cancelar membresía",
            message: `¿Marcar como cancelada la membresía de ${target.miembroNombre}?`,
            confirmLabel: "Cancelar membresía",
          });
          if (!ok) return;
          await cancelarMembresia(target.id);
          showToast("Membresía cancelada.", "warning");
          await reload();
        } else if (action === "delete") {
          const ok = await confirmAction({
            title: "Eliminar membresía",
            message: `¿Eliminar definitivamente este registro de ${target.miembroNombre}?`,
            confirmLabel: "Eliminar",
          });
          if (!ok) return;
          await eliminarMembresia(target.id);
          showToast("Membresía eliminada.", "success");
          await reload();
        }
      });
    };

    pintar();
  }

  // 4. PAGOS DEMOSTRATIVOS (Admin y Recepcionista; eliminar solo Admin)
  async function vistaPagos(container, { reload }) {
    const [pagos, miembros, membresias] = await Promise.all([
      listarPagos(),
      listarMiembros(user),
      listarMembresias(),
    ]);

    const esAdmin = user.rol === ROLES.ADMIN;
    let textoFiltro = "";

    const abrirModalPago = () => {
      if (!miembros.length) {
        showToast("Registra primero un miembro para asociar el pago.", "warning");
        return;
      }

      const opcionesMembresias = [
        { value: "", label: "Sin vincular a membresía específica" },
        ...membresias.map((m) => ({
          value: m.id,
          label: `${m.miembroNombre} — ${m.planNombre} (${formatCurrency(m.precio)})`,
        })),
      ];

      openFormModal({
        title: "Registrar pago demostrativo",
        initialValues: {
          miembroId: miembros[0].id,
          membresiaId: "",
          concepto: "Pago de membresía",
          monto: "",
          metodo: METODOS_PAGO_DEMO[0],
          fecha: todayIso(),
          referencia: "",
        },
        fields: [
          {
            name: "miembroId",
            label: "Miembro",
            type: "select",
            required: true,
            options: miembros.map((m) => ({ value: m.id, label: `${m.nombre} (${m.documento})` })),
          },
          {
            name: "membresiaId",
            label: "Membresía asociada (opcional)",
            type: "select",
            options: opcionesMembresias,
          },
          { name: "concepto", label: "Concepto", required: true },
          { name: "monto", label: "Monto (COP)", type: "number", min: 1, required: true },
          {
            name: "metodo",
            label: "Método de pago (Demo)",
            type: "select",
            required: true,
            options: METODOS_PAGO_DEMO.map((m) => ({ value: m, label: m })),
          },
          { name: "fecha", label: "Fecha", type: "date", required: true },
          { name: "referencia", label: "Referencia / Comprobante (opcional)", placeholder: "Ej. DEMO-001" },
        ],
        onFieldChange: (name, value, form) => {
          if (name === "membresiaId" && value) {
            const mem = membresias.find((m) => m.id === value);
            if (mem) {
              if (form.elements.miembroId) form.elements.miembroId.value = mem.miembroId;
              if (form.elements.monto) form.elements.monto.value = mem.precio;
              if (form.elements.concepto) form.elements.concepto.value = `Membresía ${mem.planNombre}`;
            }
          }
        },
        onSubmit: async (values) => {
          const miembro = miembros.find((m) => m.id === values.miembroId);
          await crearPago({
            ...values,
            miembroNombre: miembro?.nombre || "",
            registradoPor: user.nombre,
          });
          showToast("Pago demostrativo registrado.", "success");
          await reload();
        },
      });
    };

    const pintar = () => {
      const filtrados = filtrarPorTexto(pagos, textoFiltro, ["miembroNombre", "concepto", "metodo", "referencia"]);
      const totalVisible = filtrados.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);

      container.innerHTML = `
        <div class="alert alert-info">
          <strong>Módulo demostrativo:</strong> los pagos registrados son simulados para fines académicos SENA ADSO (sin pasarela de pagos real).
        </div>

        <section class="card">
          <div class="toolbar">
            <div class="toolbar-group">
              <input
                type="search"
                id="search-pagos"
                class="search-input"
                placeholder="Buscar por miembro, concepto o método..."
                value="${escapeHtml(textoFiltro)}"
              />
              <span class="badge badge-success">Total mostrado: ${escapeHtml(formatCurrency(totalVisible))}</span>
            </div>
            <button type="button" id="btn-nuevo-pago" class="btn btn-primary">+ Registrar pago</button>
          </div>

          ${renderTable({
            columns: [
              { label: "Fecha", render: (row) => formatDate(row.fecha) },
              { label: "Miembro", key: "miembroNombre" },
              { label: "Concepto", key: "concepto" },
              { label: "Método", render: (row) => renderBadge(row.metodo, "info") },
              { label: "Monto", render: (row) => `<strong>${escapeHtml(formatCurrency(row.monto))}</strong>` },
              { label: "Registrado por", key: "registradoPor" },
            ],
            rows: filtrados,
            emptyMessage: "No hay pagos registrados.",
            actions: esAdmin
              ? () => [{ label: "Eliminar", action: "delete", variant: "btn-danger" }]
              : null,
          })}
        </section>
      `;

      container.querySelector("#search-pagos")?.addEventListener("input", (e) => {
        textoFiltro = e.target.value;
        pintar();
        const el = container.querySelector("#search-pagos");
        el?.focus();
        el?.setSelectionRange(textoFiltro.length, textoFiltro.length);
      });

      container.querySelector("#btn-nuevo-pago")?.addEventListener("click", abrirModalPago);

      if (esAdmin) {
        bindTableActions(container.querySelector(".card"), async (action, id) => {
          if (action !== "delete") return;
          const target = pagos.find((p) => p.id === id);
          if (!target) return;
          const ok = await confirmAction({
            title: "Eliminar pago",
            message: `¿Eliminar el pago de ${formatCurrency(target.monto)} de ${target.miembroNombre}?`,
            confirmLabel: "Eliminar",
          });
          if (!ok) return;
          await eliminarPago(target.id);
          showToast("Pago eliminado.", "success");
          await reload();
        });
      }
    };

    pintar();
  }

  // 5. ASISTENCIAS (Admin y Recepcionista — control manual sin biométricos)
  async function vistaAsistencias(container, { reload }) {
    let fechaFiltro = todayIso();
    const miembros = await listarMiembros(user);
    let asistencias = await listarAsistencias({ fecha: fechaFiltro });

    const pintar = () => {
      const opcionesMiembro = miembros
        .filter((m) => m.estado === "activo")
        .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nombre)} (${escapeHtml(m.documento)})</option>`)
        .join("");

      container.innerHTML = `
        <section class="card">
          <div class="card-header">
            <div>
              <h2>Registrar ingreso manual</h2>
              <p class="card-subtitle">Verifica automáticamente si el miembro tiene una membresía activa hoy</p>
            </div>
          </div>

          <form id="form-checkin" class="toolbar" style="margin-bottom:0;">
            <div class="toolbar-group" style="flex:1;">
              <select id="checkin-miembro" class="form-control" style="max-width:420px;" required>
                <option value="">-- Selecciona un miembro activo --</option>
                ${opcionesMiembro}
              </select>
              <button type="submit" id="btn-checkin" class="btn btn-primary">Registrar asistencia</button>
            </div>
          </form>
        </section>

        <section class="card" id="asistencias-list-card">
          <div class="toolbar">
            <div class="toolbar-group">
              <label for="filter-fecha-asistencia" style="font-weight:600; font-size:0.88rem;">Filtrar por fecha:</label>
              <input type="date" id="filter-fecha-asistencia" class="form-control" style="width:auto;" value="${escapeHtml(fechaFiltro)}" />
              <button type="button" id="btn-ver-todas-asistencias" class="btn btn-secondary btn-sm">Ver historial completo</button>
            </div>
            <span class="badge badge-info">Registros: ${asistencias.length}</span>
          </div>

          ${renderTable({
            columns: [
              { label: "Fecha", render: (row) => formatDate(row.fecha) },
              { label: "Hora", key: "hora" },
              { label: "Miembro", key: "miembroNombre" },
              {
                label: "Estado membresía",
                render: (row) =>
                  row.membresiaActiva
                    ? renderBadge(`Vigente (${row.planActivo || "Activa"})`, "success")
                    : renderBadge("Sin membresía activa", "warning"),
              },
              { label: "Registrado por", key: "registradoPor" },
            ],
            rows: asistencias,
            emptyMessage: "No hay asistencias registradas para la fecha seleccionada.",
            actions: () => [{ label: "Eliminar", action: "delete", variant: "btn-danger" }],
          })}
        </section>
      `;

      container.querySelector("#form-checkin")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const select = container.querySelector("#checkin-miembro");
        const miembro = miembros.find((m) => m.id === select.value);
        if (!miembro) return;

        const btn = container.querySelector("#btn-checkin");
        btn.disabled = true;
        btn.textContent = "Registrando...";

        try {
          const creada = await registrarAsistencia({
            miembroId: miembro.id,
            miembroNombre: miembro.nombre,
            registradoPor: user.nombre,
          });
          if (creada.membresiaActiva) {
            showToast(`Ingreso registrado: ${miembro.nombre} (Membresía vigente).`, "success");
          } else {
            showToast(`Ingreso registrado: ${miembro.nombre} NO tiene membresía activa.`, "warning");
          }
          asistencias = await listarAsistencias({ fecha: fechaFiltro });
          pintar();
        } catch (error) {
          showToast(error.message || "Error al registrar asistencia.", "error");
          btn.disabled = false;
          btn.textContent = "Registrar asistencia";
        }
      });

      container.querySelector("#filter-fecha-asistencia")?.addEventListener("change", async (e) => {
        fechaFiltro = e.target.value;
        asistencias = await listarAsistencias({ fecha: fechaFiltro });
        pintar();
      });

      container.querySelector("#btn-ver-todas-asistencias")?.addEventListener("click", async () => {
        fechaFiltro = "";
        asistencias = await listarAsistencias();
        pintar();
      });

      bindTableActions(container.querySelector("#asistencias-list-card"), async (action, id) => {
        if (action !== "delete") return;
        const target = asistencias.find((a) => a.id === id);
        if (!target) return;
        const ok = await confirmAction({
          title: "Eliminar asistencia",
          message: `¿Eliminar el ingreso de ${target.miembroNombre} (${formatDate(target.fecha)} ${target.hora})?`,
          confirmLabel: "Eliminar",
        });
        if (!ok) return;
        await eliminarAsistencia(target.id);
        showToast("Asistencia eliminada.", "success");
        await reload();
      });
    };

    pintar();
  }

  // 6. RUTINAS (Admin y Entrenador)
  async function vistaRutinas(container, { reload }) {
    const [rutinas, miembros] = await Promise.all([
      listarRutinas(user),
      listarMiembros(user),
    ]);

    let filtro = "";

    const abrirModalRutina = (rutina = null) => {
      if (!miembros.length) {
        showToast("No tienes miembros disponibles para asignar rutinas.", "warning");
        return;
      }

      openFormModal({
        title: rutina ? "Editar rutina" : "Nueva rutina",
        initialValues: rutina || {
          miembroId: miembros[0].id,
          nivel: NIVELES_RUTINA[0],
        },
        fields: [
          {
            name: "miembroId",
            label: "Miembro",
            type: "select",
            required: true,
            options: miembros.map((m) => ({ value: m.id, label: `${m.nombre} (${m.documento})` })),
          },
          { name: "titulo", label: "Título de la rutina", required: true, placeholder: "Ej. Hipertrofia Tren Superior" },
          { name: "objetivo", label: "Objetivo", placeholder: "Ej. Ganancia muscular / Resistencia" },
          {
            name: "nivel",
            label: "Nivel",
            type: "select",
            options: NIVELES_RUTINA.map((n) => ({ value: n, label: n })),
          },
          {
            name: "ejercicios",
            label: "Plan de ejercicios (series y repeticiones)",
            type: "textarea",
            required: true,
            placeholder: "Ej:\n- Press banca 4x10\n- Remo con barra 4x10\n- Elevaciones laterales 3x15",
          },
        ],
        onSubmit: async (values) => {
          const miembro = miembros.find((m) => m.id === values.miembroId);
          const entrenadorUid =
            user.rol === ROLES.ENTRENADOR ? user.uid : miembro?.entrenadorUid || user.uid;

          const payload = {
            ...values,
            miembroNombre: miembro?.nombre || "",
            entrenadorUid,
          };

          if (rutina) {
            await actualizarRutina(rutina.id, payload);
            showToast("Rutina actualizada.", "success");
          } else {
            await crearRutina(payload);
            showToast("Rutina creada correctamente.", "success");
          }
          await reload();
        },
      });
    };

    const pintar = () => {
      const filtradas = filtrarPorTexto(rutinas, filtro, ["miembroNombre", "titulo", "objetivo", "nivel"]);

      container.innerHTML = `
        <section class="card">
          <div class="toolbar">
            <input
              type="search"
              id="search-rutinas"
              class="search-input"
              placeholder="Buscar por miembro, título u objetivo..."
              value="${escapeHtml(filtro)}"
            />
            <button type="button" id="btn-nueva-rutina" class="btn btn-primary">+ Nueva rutina</button>
          </div>

          ${renderTable({
            columns: [
              { label: "Miembro", key: "miembroNombre" },
              { label: "Título", key: "titulo" },
              { label: "Objetivo", key: "objetivo" },
              { label: "Nivel", render: (row) => renderBadge(row.nivel || "Principiante", "info") },
              { label: "Ejercicios", render: (row) => `<div class="pre-wrap">${escapeHtml(row.ejercicios)}</div>` },
            ],
            rows: filtradas,
            emptyMessage: "No hay rutinas registradas.",
            actions: () => [
              { label: "Editar", action: "edit", variant: "btn-secondary" },
              { label: "Eliminar", action: "delete", variant: "btn-danger" },
            ],
          })}
        </section>
      `;

      container.querySelector("#search-rutinas")?.addEventListener("input", (e) => {
        filtro = e.target.value;
        pintar();
        const el = container.querySelector("#search-rutinas");
        el?.focus();
        el?.setSelectionRange(filtro.length, filtro.length);
      });

      container.querySelector("#btn-nueva-rutina")?.addEventListener("click", () => abrirModalRutina());

      bindTableActions(container.querySelector(".card"), async (action, id) => {
        const target = rutinas.find((r) => r.id === id);
        if (!target) return;

        if (action === "edit") {
          abrirModalRutina(target);
        } else if (action === "delete") {
          const ok = await confirmAction({
            title: "Eliminar rutina",
            message: `¿Eliminar la rutina "${target.titulo}" de ${target.miembroNombre}?`,
            confirmLabel: "Eliminar",
          });
          if (!ok) return;
          await eliminarRutina(target.id);
          showToast("Rutina eliminada.", "success");
          await reload();
        }
      });
    };

    pintar();
  }

  // 7. MEDICIONES (Admin y Entrenador)
  async function vistaMediciones(container, { reload }) {
    const [mediciones, miembros] = await Promise.all([
      listarMediciones(user),
      listarMiembros(user),
    ]);

    let filtro = "";

    const abrirModalMedicion = (medicion = null) => {
      if (!miembros.length) {
        showToast("No tienes miembros disponibles para registrar mediciones.", "warning");
        return;
      }

      openFormModal({
        title: medicion ? "Editar medición física" : "Nueva medición física",
        initialValues: medicion || {
          miembroId: miembros[0].id,
          fecha: todayIso(),
        },
        fields: [
          {
            name: "miembroId",
            label: "Miembro",
            type: "select",
            required: true,
            options: miembros.map((m) => ({ value: m.id, label: `${m.nombre} (${m.documento})` })),
          },
          { name: "fecha", label: "Fecha", type: "date", required: true },
          { name: "pesoKg", label: "Peso (kg)", type: "number", min: 20, step: "0.1", required: true },
          { name: "alturaCm", label: "Altura (cm)", type: "number", min: 80, step: "0.5", required: true },
          {
            name: "porcentajeGrasa",
            label: "% Grasa corporal (opcional)",
            type: "number",
            min: 1,
            max: 70,
            step: "0.1",
            hint: "El IMC y su clasificación se calculan automáticamente al guardar.",
          },
          { name: "observaciones", label: "Observaciones", type: "textarea", placeholder: "Notas de progreso..." },
        ],
        onSubmit: async (values) => {
          const miembro = miembros.find((m) => m.id === values.miembroId);
          const entrenadorUid =
            user.rol === ROLES.ENTRENADOR ? user.uid : miembro?.entrenadorUid || user.uid;

          const payload = {
            ...values,
            miembroNombre: miembro?.nombre || "",
            entrenadorUid,
          };

          if (medicion) {
            await actualizarMedicion(medicion.id, payload);
            showToast("Medición actualizada.", "success");
          } else {
            await crearMedicion(payload);
            showToast("Medición registrada.", "success");
          }
          await reload();
        },
      });
    };

    const pintar = () => {
      const filtradas = filtrarPorTexto(mediciones, filtro, ["miembroNombre", "categoriaImc", "observaciones"]);

      container.innerHTML = `
        <section class="card">
          <div class="toolbar">
            <input
              type="search"
              id="search-mediciones"
              class="search-input"
              placeholder="Buscar por miembro u observación..."
              value="${escapeHtml(filtro)}"
            />
            <button type="button" id="btn-nueva-medicion" class="btn btn-primary">+ Nueva medición</button>
          </div>

          ${renderTable({
            columns: [
              { label: "Fecha", render: (row) => formatDate(row.fecha) },
              { label: "Miembro", key: "miembroNombre" },
              { label: "Peso", render: (row) => `${escapeHtml(row.pesoKg)} kg` },
              { label: "Altura", render: (row) => `${escapeHtml(row.alturaCm)} cm` },
              { label: "IMC", render: (row) => `<strong>${escapeHtml(row.imc)}</strong> ${badgeImc(row.categoriaImc)}` },
              {
                label: "% Grasa",
                render: (row) => (row.porcentajeGrasa != null ? `${escapeHtml(row.porcentajeGrasa)}%` : "—"),
              },
              { label: "Observaciones", key: "observaciones" },
            ],
            rows: filtradas,
            emptyMessage: "No hay mediciones registradas.",
            actions: () => [
              { label: "Editar", action: "edit", variant: "btn-secondary" },
              { label: "Eliminar", action: "delete", variant: "btn-danger" },
            ],
          })}
        </section>
      `;

      container.querySelector("#search-mediciones")?.addEventListener("input", (e) => {
        filtro = e.target.value;
        pintar();
        const el = container.querySelector("#search-mediciones");
        el?.focus();
        el?.setSelectionRange(filtro.length, filtro.length);
      });

      container.querySelector("#btn-nueva-medicion")?.addEventListener("click", () => abrirModalMedicion());

      bindTableActions(container.querySelector(".card"), async (action, id) => {
        const target = mediciones.find((m) => m.id === id);
        if (!target) return;

        if (action === "edit") {
          abrirModalMedicion(target);
        } else if (action === "delete") {
          const ok = await confirmAction({
            title: "Eliminar medición",
            message: `¿Eliminar la medición del ${formatDate(target.fecha)} de ${target.miembroNombre}?`,
            confirmLabel: "Eliminar",
          });
          if (!ok) return;
          await eliminarMedicion(target.id);
          showToast("Medición eliminada.", "success");
          await reload();
        }
      });
    };

    pintar();
  }

  // 8. PLANES (solo Admin)
  async function vistaPlanes(container, { reload }) {
    const planes = await listarPlanes();

    const abrirModalPlan = (plan = null) => {
      openFormModal({
        title: plan ? "Editar plan" : "Nuevo plan de membresía",
        initialValues: plan || { duracionDias: 30, precio: 80000, activo: true },
        fields: [
          { name: "nombre", label: "Nombre del plan", required: true, placeholder: "Ej. Mensualidad Full" },
          { name: "duracionDias", label: "Duración (días)", type: "number", min: 1, required: true },
          { name: "precio", label: "Precio (COP)", type: "number", min: 0, required: true },
          { name: "descripcion", label: "Descripción", type: "textarea", placeholder: "Beneficios incluidos..." },
          { name: "activo", label: "Plan activo para ventas", type: "checkbox" },
        ],
        onSubmit: async (values) => {
          if (plan) {
            await actualizarPlan(plan.id, values);
            showToast("Plan actualizado.", "success");
          } else {
            await crearPlan(values);
            showToast("Plan creado.", "success");
          }
          await reload();
        },
      });
    };

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Catálogo de planes</h2>
            <p class="card-subtitle">Define duración y tarifas disponibles para membresías</p>
          </div>
          <button type="button" id="btn-nuevo-plan" class="btn btn-primary">+ Nuevo plan</button>
        </div>

        ${renderTable({
          columns: [
            { label: "Plan", key: "nombre" },
            { label: "Duración", render: (row) => `${escapeHtml(row.duracionDias)} días` },
            { label: "Precio", render: (row) => `<strong>${escapeHtml(formatCurrency(row.precio))}</strong>` },
            { label: "Descripción", key: "descripcion" },
            {
              label: "Estado",
              render: (row) =>
                row.activo ? renderBadge("Activo", "success") : renderBadge("Inactivo", "neutral"),
            },
          ],
          rows: planes,
          emptyMessage: "Aún no hay planes creados.",
          actions: () => [
            { label: "Editar", action: "edit", variant: "btn-secondary" },
            { label: "Eliminar", action: "delete", variant: "btn-danger" },
          ],
        })}
      </section>
    `;

    container.querySelector("#btn-nuevo-plan")?.addEventListener("click", () => abrirModalPlan());

    bindTableActions(container.querySelector(".card"), async (action, id) => {
      const target = planes.find((p) => p.id === id);
      if (!target) return;

      if (action === "edit") {
        abrirModalPlan(target);
      } else if (action === "delete") {
        const ok = await confirmAction({
          title: "Eliminar plan",
          message: `¿Eliminar el plan "${target.nombre}"?`,
          confirmLabel: "Eliminar",
        });
        if (!ok) return;
        await eliminarPlan(target.id);
        showToast("Plan eliminado.", "success");
        await reload();
      }
    });
  }

  // 9. ENTRENADORES (solo Admin)
  async function vistaEntrenadores(container, { reload }) {
    const [entrenadores, usuarios] = await Promise.all([
      listarEntrenadores(),
      listarUsuarios(),
    ]);
    const cuentasEntrenador = usuarios.filter((u) => u.rol === ROLES.ENTRENADOR);

    const abrirModalEntrenador = (entrenador = null) => {
      openFormModal({
        title: entrenador ? "Editar entrenador" : "Nuevo entrenador",
        initialValues: entrenador || { especialidad: "Musculación", activo: true, usuarioUid: "" },
        fields: [
          {
            name: "usuarioUid",
            label: "Cuenta de usuario (rol Entrenador)",
            type: "select",
            options: [
              { value: "", label: "Sin vincular a cuenta de acceso" },
              ...cuentasEntrenador.map((u) => ({ value: u.uid, label: `${u.nombre} (${u.correo})` })),
            ],
            hint: "Vincular la cuenta permite al entrenador ver sus miembros asignados al iniciar sesión.",
          },
          { name: "nombre", label: "Nombre completo", required: true },
          { name: "especialidad", label: "Especialidad", placeholder: "Ej. Funcional, Fuerza, Cardio" },
          { name: "telefono", label: "Teléfono", placeholder: "300 000 0000" },
          { name: "activo", label: "Entrenador activo", type: "checkbox" },
        ],
        onFieldChange: (name, value, form) => {
          if (name === "usuarioUid" && value) {
            const cuenta = cuentasEntrenador.find((u) => u.uid === value);
            if (cuenta && form.elements.nombre && !form.elements.nombre.value) {
              form.elements.nombre.value = cuenta.nombre;
            }
          }
        },
        onSubmit: async (values) => {
          if (entrenador) {
            await actualizarEntrenador(entrenador.id, values);
            showToast("Entrenador actualizado.", "success");
          } else {
            await crearEntrenador(values);
            showToast("Entrenador registrado.", "success");
          }
          await reload();
        },
      });
    };

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Catálogo de entrenadores</h2>
            <p class="card-subtitle">Administra especialidades y vinculación con cuentas de acceso</p>
          </div>
          <button type="button" id="btn-nuevo-entrenador" class="btn btn-primary">+ Nuevo entrenador</button>
        </div>

        ${renderTable({
          columns: [
            { label: "Nombre", key: "nombre" },
            { label: "Especialidad", key: "especialidad" },
            { label: "Teléfono", key: "telefono" },
            {
              label: "Cuenta vinculada",
              render: (row) =>
                row.usuarioUid
                  ? renderBadge("Vinculada", "info")
                  : renderBadge("Sin cuenta", "warning"),
            },
            {
              label: "Estado",
              render: (row) =>
                row.activo ? renderBadge("Activo", "success") : renderBadge("Inactivo", "neutral"),
            },
          ],
          rows: entrenadores,
          emptyMessage: "No hay entrenadores registrados.",
          actions: () => [
            { label: "Editar", action: "edit", variant: "btn-secondary" },
            { label: "Eliminar", action: "delete", variant: "btn-danger" },
          ],
        })}
      </section>
    `;

    container.querySelector("#btn-nuevo-entrenador")?.addEventListener("click", () => abrirModalEntrenador());

    bindTableActions(container.querySelector(".card"), async (action, id) => {
      const target = entrenadores.find((e) => e.id === id);
      if (!target) return;

      if (action === "edit") {
        abrirModalEntrenador(target);
      } else if (action === "delete") {
        const ok = await confirmAction({
          title: "Eliminar entrenador",
          message: `¿Eliminar del catálogo a ${target.nombre}?`,
          confirmLabel: "Eliminar",
        });
        if (!ok) return;
        await eliminarEntrenador(target.id);
        showToast("Entrenador eliminado.", "success");
        await reload();
      }
    });
  }

  // 10. REPORTES Y EXPORTACIÓN CSV (solo Admin)
  async function vistaReportes(container) {
    const reporte = await obtenerReporteGeneral(user);
    const { kpis, ingresosPorMetodo, membresiasProximasAVencer, datasets } = reporte;

    container.innerHTML = `
      <section class="kpi-grid">
        ${renderStatCard({ label: "Miembros activos", value: kpis.miembrosActivos, hint: `Total: ${kpis.totalMiembros}` })}
        ${renderStatCard({ label: "Membresías activas", value: kpis.membresiasActivas, hint: `Vencidas: ${kpis.membresiasVencidas}`, accent: "info" })}
        ${renderStatCard({ label: "Ingresos del mes", value: formatCurrency(kpis.ingresosMes), hint: `Total histórico: ${formatCurrency(kpis.ingresosTotales)}`, accent: "warning" })}
        ${renderStatCard({ label: "Asistencias del mes", value: kpis.asistenciasMes, hint: `Hoy: ${kpis.asistenciasHoy}` })}
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2>Exportar reportes en CSV</h2>
            <p class="card-subtitle">Archivos compatibles con Microsoft Excel y Google Sheets (UTF-8)</p>
          </div>
        </div>
        <div class="toolbar-group">
          <button type="button" class="btn btn-primary" data-export="miembros">Exportar Miembros (.csv)</button>
          <button type="button" class="btn btn-secondary" data-export="membresias">Exportar Membresías (.csv)</button>
          <button type="button" class="btn btn-secondary" data-export="pagos">Exportar Pagos Demo (.csv)</button>
          <button type="button" class="btn btn-secondary" data-export="asistencias">Exportar Asistencias (.csv)</button>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-header"><h3>Ingresos por método de pago (Demo)</h3></div>
          ${renderTable({
            columns: [
              { label: "Método", key: "metodo" },
              { label: "Cantidad", key: "cantidad" },
              { label: "Total", render: (row) => `<strong>${escapeHtml(formatCurrency(row.total))}</strong>` },
            ],
            rows: ingresosPorMetodo,
          })}
        </section>

        <section class="card">
          <div class="card-header"><h3>Membresías por vencer (7 días)</h3></div>
          ${renderTable({
            columns: [
              { label: "Miembro", key: "miembroNombre" },
              { label: "Plan", key: "planNombre" },
              { label: "Vence", render: (row) => formatDate(row.fechaFin) },
            ],
            rows: membresiasProximasAVencer,
            emptyMessage: "Sin vencimientos próximos en los siguientes 7 días.",
          })}
        </section>
      </div>
    `;

    const fecha = todayIso();
    container.querySelectorAll("[data-export]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tipo = btn.dataset.export;
        if (tipo === "miembros") {
          exportToCsv({
            filename: `miembros_${fecha}.csv`,
            columns: [
              { label: "Documento", key: "documento" },
              { label: "Nombre", key: "nombre" },
              { label: "Correo", key: "correo" },
              { label: "Teléfono", key: "telefono" },
              { label: "Entrenador", key: "entrenadorNombre" },
              { label: "Estado", key: "estado" },
            ],
            rows: datasets.miembros,
          });
        } else if (tipo === "membresias") {
          exportToCsv({
            filename: `membresias_${fecha}.csv`,
            columns: [
              { label: "Miembro", key: "miembroNombre" },
              { label: "Plan", key: "planNombre" },
              { label: "Inicio", key: "fechaInicio" },
              { label: "Fin", key: "fechaFin" },
              { label: "Precio", key: "precio" },
              { label: "Estado", key: "estadoActual" },
            ],
            rows: datasets.membresias,
          });
        } else if (tipo === "pagos") {
          exportToCsv({
            filename: `pagos_demo_${fecha}.csv`,
            columns: [
              { label: "Fecha", key: "fecha" },
              { label: "Miembro", key: "miembroNombre" },
              { label: "Concepto", key: "concepto" },
              { label: "Método", key: "metodo" },
              { label: "Monto", key: "monto" },
              { label: "Referencia", key: "referencia" },
              { label: "Registrado por", key: "registradoPor" },
            ],
            rows: datasets.pagos,
          });
        } else if (tipo === "asistencias") {
          exportToCsv({
            filename: `asistencias_${fecha}.csv`,
            columns: [
              { label: "Fecha", key: "fecha" },
              { label: "Hora", key: "hora" },
              { label: "Miembro", key: "miembroNombre" },
              { label: "Membresía activa", getValue: (r) => (r.membresiaActiva ? "Sí" : "No") },
              { label: "Plan", key: "planActivo" },
              { label: "Registrado por", key: "registradoPor" },
            ],
            rows: datasets.asistencias,
          });
        }
        showToast(`Reporte ${tipo} exportado a CSV.`, "success");
      });
    });
  }

  // 11. USUARIOS Y ROLES (solo Admin)
  async function vistaUsuarios(container, { reload }) {
    const usuarios = await listarUsuarios();

    const abrirModalCrearUsuario = () => {
      openFormModal({
        title: "Crear usuario del sistema",
        initialValues: { rol: ROLES.RECEPCIONISTA, activo: true },
        fields: [
          { name: "nombre", label: "Nombre completo", required: true },
          { name: "correo", label: "Correo electrónico", type: "email", required: true },
          {
            name: "password",
            label: "Contraseña inicial (mín. 6 caracteres)",
            type: "password",
            minLength: 6,
            required: true,
            hint: "Se envía solo a Firebase Authentication; nunca se guarda en Firestore.",
          },
          {
            name: "rol",
            label: "Rol",
            type: "select",
            required: true,
            options: [
              { value: ROLES.ADMIN, label: "Administrador" },
              { value: ROLES.RECEPCIONISTA, label: "Recepcionista" },
              { value: ROLES.ENTRENADOR, label: "Entrenador" },
            ],
          },
          { name: "activo", label: "Usuario activo", type: "checkbox" },
        ],
        onSubmit: async (values) => {
          const creado = await crearUsuario(values);
          // Si el usuario tiene rol entrenador, crea automáticamente su ficha base en el catálogo
          if (creado.rol === ROLES.ENTRENADOR) {
            await crearEntrenador({
              usuarioUid: creado.uid,
              nombre: creado.nombre,
              especialidad: "General",
              activo: creado.activo,
            }).catch(() => {});
          }
          showToast("Usuario creado correctamente.", "success");
          await reload();
        },
      });
    };

    const abrirModalEditarUsuario = (item) => {
      openFormModal({
        title: "Editar rol y estado de usuario",
        initialValues: item,
        fields: [
          { name: "nombre", label: "Nombre completo", required: true },
          { name: "correo", label: "Correo", type: "email", disabled: true },
          {
            name: "rol",
            label: "Rol",
            type: "select",
            required: true,
            disabled: item.uid === user.uid,
            options: [
              { value: ROLES.ADMIN, label: "Administrador" },
              { value: ROLES.RECEPCIONISTA, label: "Recepcionista" },
              { value: ROLES.ENTRENADOR, label: "Entrenador" },
            ],
          },
          {
            name: "activo",
            label: "Usuario activo",
            type: "checkbox",
            disabled: item.uid === user.uid,
          },
        ],
        onSubmit: async (values) => {
          await actualizarUsuario(item.uid, {
            nombre: values.nombre,
            correo: item.correo,
            rol: item.uid === user.uid ? item.rol : values.rol,
            activo: item.uid === user.uid ? true : values.activo,
          });
          showToast("Perfil actualizado.", "success");
          await reload();
        },
      });
    };

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Usuarios y roles</h2>
            <p class="card-subtitle">Las contraseñas se gestionan exclusivamente en Firebase Auth</p>
          </div>
          <button type="button" id="btn-nuevo-usuario" class="btn btn-primary">+ Nuevo usuario</button>
        </div>

        ${renderTable({
          columns: [
            { label: "Nombre", key: "nombre" },
            { label: "Correo", key: "correo" },
            { label: "Rol", render: (row) => renderBadge(ROLE_LABELS[row.rol] || row.rol, "info") },
            {
              label: "Estado",
              render: (row) =>
                row.activo ? renderBadge("Activo", "success") : renderBadge("Inactivo", "danger"),
            },
          ],
          rows: usuarios,
          emptyMessage: "No hay usuarios registrados.",
          actions: (row) => {
            const btns = [{ label: "Editar", action: "edit", variant: "btn-secondary" }];
            if (row.uid !== user.uid) {
              btns.push({ label: "Eliminar perfil", action: "delete", variant: "btn-danger" });
            }
            return btns;
          },
        })}
      </section>
    `;

    container.querySelector("#btn-nuevo-usuario")?.addEventListener("click", abrirModalCrearUsuario);

    bindTableActions(container.querySelector(".card"), async (action, id) => {
      const target = usuarios.find((u) => u.uid === id);
      if (!target) return;

      if (action === "edit") {
        abrirModalEditarUsuario(target);
      } else if (action === "delete") {
        const ok = await confirmAction({
          title: "Eliminar perfil de usuario",
          message: `¿Eliminar el perfil de ${target.nombre} en Firestore? Su acceso quedará bloqueado inmediatamente.`,
          confirmLabel: "Eliminar perfil",
        });
        if (!ok) return;
        await eliminarUsuario(target.uid);
        showToast("Perfil eliminado de Firestore.", "success");
        await reload();
      }
    });
  }

  return {
    resumen: vistaResumen,
    miembros: vistaMiembros,
    membresias: vistaMembresias,
    pagos: vistaPagos,
    asistencias: vistaAsistencias,
    rutinas: vistaRutinas,
    mediciones: vistaMediciones,
    planes: vistaPlanes,
    entrenadores: vistaEntrenadores,
    reportes: vistaReportes,
    usuarios: vistaUsuarios,
  };
}

// ============================================================================
// Arranque del Dashboard
// ============================================================================

async function initDashboard() {
  const user = await requireAuth();
  if (!user) return;

  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const navEl = document.getElementById("sidebar-nav");
  const titleEl = document.getElementById("page-title");
  const container = document.getElementById("view-container");

  document.getElementById("user-name").textContent = user.nombre || user.correo;
  document.getElementById("user-role").textContent = ROLE_LABELS[user.rol] || user.rol;

  // Renderizar únicamente los módulos permitidos para el rol
  const allowedItems = getAllowedNavItems(user.rol);
  navEl.innerHTML = allowedItems
    .map(
      (item) => `
        <a href="#${escapeHtml(item.id)}" class="nav-link" data-route="${escapeHtml(item.id)}">
          <span class="nav-icon">${item.icon}</span>
          <span>${escapeHtml(item.label)}</span>
        </a>
      `
    )
    .join("");

  const closeSidebarMobile = () => {
    sidebar.classList.remove("open");
    backdrop.classList.remove("open");
  };

  document.getElementById("menu-toggle")?.addEventListener("click", () => {
    sidebar.classList.toggle("open");
    backdrop.classList.toggle("open");
  });
  backdrop?.addEventListener("click", closeSidebarMobile);

  document.getElementById("btn-logout")?.addEventListener("click", async () => {
    await cerrarSesion();
    window.location.replace("./login.html");
  });

  initRouter({
    user,
    routes: crearVistas(user),
    container,
    titleEl,
    navEl,
    onAfterNavigate: closeSidebarMobile,
  });
}

initDashboard();
