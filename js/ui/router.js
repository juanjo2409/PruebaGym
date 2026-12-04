/**
 * Router ligero basado en hash (#modulo) para dashboard.html.
 * Valida permisos por rol antes de renderizar cada vista.
 */

import { NAV_ITEMS, hasAccess, ROLE_LABELS } from "./guard.js";
import { escapeHtml } from "./components.js";

/**
 * Inicializa el enrutador del dashboard.
 */
export function initRouter({ user, routes, container, titleEl, navEl, onAfterNavigate }) {
  let currentRoute = null;

  function getRouteFromHash() {
    const raw = window.location.hash.replace(/^#/, "").trim();
    return raw || "resumen";
  }

  function updateActiveNav(routeId) {
    if (!navEl) return;
    navEl.querySelectorAll(".nav-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.route === routeId);
    });
  }

  function renderAccessDenied(routeId) {
    if (titleEl) titleEl.textContent = "Acceso restringido";
    container.innerHTML = `
      <div class="card">
        <div class="alert alert-danger">
          <strong>Acceso denegado:</strong> Tu rol (${escapeHtml(ROLE_LABELS[user.rol] || user.rol)})
          no tiene permisos para ingresar al módulo <strong>${escapeHtml(routeId)}</strong>.
        </div>
        <button type="button" class="btn btn-primary" id="btn-go-home">Volver al Resumen</button>
      </div>
    `;
    container.querySelector("#btn-go-home")?.addEventListener("click", () => navigate("resumen"));
  }

  async function renderCurrentRoute() {
    const routeId = getRouteFromHash();
    currentRoute = routeId;

    const navItem = NAV_ITEMS.find((item) => item.id === routeId);
    if (!navItem || !routes[routeId]) {
      navigate("resumen");
      return;
    }

    if (!hasAccess(user.rol, routeId)) {
      updateActiveNav("");
      renderAccessDenied(navItem.label);
      return;
    }

    updateActiveNav(routeId);
    if (titleEl) titleEl.textContent = navItem.label;
    container.innerHTML = `<div class="loading-state">Cargando ${escapeHtml(navItem.label.toLowerCase())}...</div>`;

    try {
      await routes[routeId](container, { reload: renderCurrentRoute, navigate });
      onAfterNavigate?.(routeId);
    } catch (error) {
      console.error(`Error cargando módulo ${routeId}:`, error);
      container.innerHTML = `
        <div class="card">
          <div class="alert alert-danger">
            <strong>Error al cargar ${escapeHtml(navItem.label)}:</strong>
            ${escapeHtml(error?.message || "Verifica tu conexión o permisos en Firestore.")}
          </div>
          <button type="button" class="btn btn-secondary" id="btn-retry-route">Reintentar</button>
        </div>
      `;
      container.querySelector("#btn-retry-route")?.addEventListener("click", renderCurrentRoute);
    }
  }

  function navigate(routeId) {
    const targetHash = `#${routeId}`;
    if (window.location.hash === targetHash) {
      renderCurrentRoute();
    } else {
      window.location.hash = targetHash;
    }
  }

  window.addEventListener("hashchange", renderCurrentRoute);
  renderCurrentRoute();

  return {
    navigate,
    reloadCurrent: renderCurrentRoute,
    getCurrentRoute: () => currentRoute,
  };
}
