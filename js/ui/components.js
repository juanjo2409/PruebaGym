/**
 * Componentes reutilizables de interfaz y utilidades de formato/sanitización.
 */

/**
 * Escapa caracteres HTML para evitar inyección XSS al renderizar datos de Firestore.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Retorna la fecha actual en zona horaria local en formato YYYY-MM-DD.
 * Evita desfases de fecha producidos por toISOString() en UTC.
 */
export function todayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Retorna la hora actual local en formato HH:MM.
 */
export function nowTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Suma días a una fecha ISO (YYYY-MM-DD) sin errores de zona horaria.
 */
export function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + Number(days));
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formatea moneda en Pesos Colombianos (COP).
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

/**
 * Formatea una fecha YYYY-MM-DD a DD/MM/YYYY.
 */
export function formatDate(isoDate) {
  if (!isoDate) return "—";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return escapeHtml(isoDate);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Renderiza una etiqueta visual de estado.
 */
export function renderBadge(text, variant = "neutral") {
  return `<span class="badge badge-${escapeHtml(variant)}">${escapeHtml(text)}</span>`;
}

/**
 * Renderiza una tarjeta KPI.
 */
export function renderStatCard({ label, value, hint = "", accent = "" }) {
  return `
    <article class="kpi-card ${escapeHtml(accent)}">
      <div class="kpi-label">${escapeHtml(label)}</div>
      <div class="kpi-value">${escapeHtml(value)}</div>
      ${hint ? `<div class="kpi-hint">${escapeHtml(hint)}</div>` : ""}
    </article>
  `;
}

/**
 * Renderiza una tabla responsiva reutilizable.
 * Las columnas aceptan `key` o función `render(row)` (que debe devolver HTML seguro).
 */
export function renderTable({ columns, rows, emptyMessage = "No hay registros disponibles.", actions }) {
  if (!rows.length) {
    return `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
  }

  const hasActions = typeof actions === "function";
  const headerCells = columns
    .map((col) => `<th>${escapeHtml(col.label)}</th>`)
    .join("");

  const bodyRows = rows
    .map((row) => {
      const cells = columns
        .map((col) => {
          const content = col.render ? col.render(row) : escapeHtml(row[col.key] ?? "—");
          return `<td>${content}</td>`;
        })
        .join("");

      const actionCell = hasActions
        ? `<td><div class="table-actions">${actions(row)
            .map(
              (btn) => `
                <button
                  type="button"
                  class="btn btn-sm ${escapeHtml(btn.variant || "btn-secondary")}"
                  data-action="${escapeHtml(btn.action)}"
                  data-id="${escapeHtml(row.id || row.uid || "")}"
                >${escapeHtml(btn.label)}</button>
              `
            )
            .join("")}</div></td>`
        : "";

      return `<tr>${cells}${actionCell}</tr>`;
    })
    .join("");

  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead>
          <tr>
            ${headerCells}
            ${hasActions ? "<th>Acciones</th>" : ""}
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  `;
}

/**
 * Muestra una notificación temporal tipo toast.
 */
export function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3600);
}

/**
 * Abre un modal dinámico de formulario y delega el guardado a `onSubmit`.
 */
export function openFormModal({
  title,
  fields,
  initialValues = {},
  submitLabel = "Guardar",
  onFieldChange,
  onSubmit,
}) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const fieldsHtml = fields
    .map((field) => {
      const value = initialValues[field.name] ?? field.defaultValue ?? "";
      const requiredAttr = field.required ? "required" : "";
      const disabledAttr = field.disabled ? "disabled" : "";
      const id = `field-${field.name}`;

      if (field.type === "checkbox") {
        const checked = Boolean(value) ? "checked" : "";
        return `
          <div class="form-group">
            <label class="form-checkbox" for="${id}">
              <input type="checkbox" id="${id}" name="${escapeHtml(field.name)}" ${checked} ${disabledAttr} />
              <span>${escapeHtml(field.label)}</span>
            </label>
            ${field.hint ? `<span class="form-hint">${escapeHtml(field.hint)}</span>` : ""}
          </div>
        `;
      }

      if (field.type === "select") {
        const options = (field.options || [])
          .map((opt) => {
            const selected = String(opt.value) === String(value) ? "selected" : "";
            return `<option value="${escapeHtml(opt.value)}" ${selected}>${escapeHtml(opt.label)}</option>`;
          })
          .join("");
        return `
          <div class="form-group">
            <label for="${id}">${escapeHtml(field.label)}</label>
            <select class="form-control" id="${id}" name="${escapeHtml(field.name)}" ${requiredAttr} ${disabledAttr}>
              ${options}
            </select>
            ${field.hint ? `<span class="form-hint">${escapeHtml(field.hint)}</span>` : ""}
          </div>
        `;
      }

      if (field.type === "textarea") {
        return `
          <div class="form-group">
            <label for="${id}">${escapeHtml(field.label)}</label>
            <textarea
              class="form-control"
              id="${id}"
              name="${escapeHtml(field.name)}"
              placeholder="${escapeHtml(field.placeholder || "")}"
              ${requiredAttr}
              ${disabledAttr}
            >${escapeHtml(value)}</textarea>
            ${field.hint ? `<span class="form-hint">${escapeHtml(field.hint)}</span>` : ""}
          </div>
        `;
      }

      const minAttr = field.min !== undefined ? `min="${field.min}"` : "";
      const maxAttr = field.max !== undefined ? `max="${field.max}"` : "";
      const stepAttr = field.step !== undefined ? `step="${field.step}"` : "";
      const minLengthAttr = field.minLength ? `minlength="${field.minLength}"` : "";

      return `
        <div class="form-group">
          <label for="${id}">${escapeHtml(field.label)}</label>
          <input
            class="form-control"
            type="${escapeHtml(field.type || "text")}"
            id="${id}"
            name="${escapeHtml(field.name)}"
            value="${escapeHtml(value)}"
            placeholder="${escapeHtml(field.placeholder || "")}"
            ${minAttr}
            ${maxAttr}
            ${stepAttr}
            ${minLengthAttr}
            ${requiredAttr}
            ${disabledAttr}
          />
          ${field.hint ? `<span class="form-hint">${escapeHtml(field.hint)}</span>` : ""}
        </div>
      `;
    })
    .join("");

  root.innerHTML = `
    <div class="modal-overlay" role="dialog" aria-modal="true">
      <div class="modal-box">
        <div class="modal-header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="modal-close" aria-label="Cerrar">&times;</button>
        </div>
        <form id="dynamic-modal-form">
          <div class="modal-body">
            <div id="modal-error" class="alert alert-danger hidden"></div>
            ${fieldsHtml}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
            <button type="submit" class="btn btn-primary" id="modal-submit-btn">${escapeHtml(submitLabel)}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const closeModal = () => {
    root.innerHTML = "";
  };

  root.querySelector(".modal-close")?.addEventListener("click", closeModal);
  root.querySelector("[data-close]")?.addEventListener("click", closeModal);
  root.querySelector(".modal-overlay")?.addEventListener("click", (event) => {
    if (event.target.classList.contains("modal-overlay")) closeModal();
  });

  const form = root.querySelector("#dynamic-modal-form");
  const errorBox = root.querySelector("#modal-error");
  const submitBtn = root.querySelector("#modal-submit-btn");

  if (typeof onFieldChange === "function") {
    form.addEventListener("change", (event) => {
      onFieldChange(event.target.name, event.target.value, form);
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.classList.add("hidden");

    const values = {};
    fields.forEach((field) => {
      const el = form.elements[field.name];
      if (!el) return;
      if (field.type === "checkbox") {
        values[field.name] = el.checked;
      } else if (field.type === "number") {
        values[field.name] = el.value === "" ? "" : Number(el.value);
      } else {
        values[field.name] = el.value.trim();
      }
    });

    submitBtn.disabled = true;
    submitBtn.textContent = "Guardando...";

    try {
      await onSubmit(values);
      closeModal();
    } catch (error) {
      errorBox.textContent = error?.message || "No se pudo completar la operación.";
      errorBox.classList.remove("hidden");
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
    }
  });
}

/**
 * Muestra un diálogo modal de confirmación y resuelve true o false.
 */
export function confirmAction({
  title = "Confirmar acción",
  message = "¿Estás seguro de continuar?",
  confirmLabel = "Confirmar",
}) {
  return new Promise((resolve) => {
    const root = document.getElementById("modal-root");
    if (!root) {
      resolve(false);
      return;
    }

    root.innerHTML = `
      <div class="modal-overlay" role="dialog" aria-modal="true">
        <div class="modal-box">
          <div class="modal-header">
            <h3>${escapeHtml(title)}</h3>
            <button type="button" class="modal-close" aria-label="Cerrar">&times;</button>
          </div>
          <div class="modal-body">
            <p style="margin:0;">${escapeHtml(message)}</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-cancel>Cancelar</button>
            <button type="button" class="btn btn-danger" data-confirm>${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;

    const finish = (result) => {
      root.innerHTML = "";
      resolve(result);
    };

    root.querySelector(".modal-close")?.addEventListener("click", () => finish(false));
    root.querySelector("[data-cancel]")?.addEventListener("click", () => finish(false));
    root.querySelector("[data-confirm]")?.addEventListener("click", () => finish(true));
  });
}
