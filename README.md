# Sistema Web de Gestión de Gimnasio — SENA ADSO

Aplicación web modular desarrollada con **HTML5, CSS3, JavaScript vanilla (módulos ES)**, **Firebase Authentication** (correo y contraseña) y **Cloud Firestore**, con control de acceso por roles tanto en la interfaz como en `firestore.rules`.

---

## 1. Roles y Permisos

| Rol | Permisos principales |
|---|---|
| **Administrador (`admin`)** | Acceso general a todos los módulos, catálogos (`planes`, `entrenadores`), gestión de `usuarios`/roles y `reportes` con exportación CSV. |
| **Recepcionista (`recepcionista`)** | Gestión de `miembros`, `membresias`, `pagos` (demostrativos) y control manual de `asistencias`. |
| **Entrenador (`entrenador`)** | Consulta exclusiva de sus miembros asignados (`entrenadorUid == uid`), gestión de `rutinas` y seguimiento de `mediciones` (cálculo automático de IMC). |

---

## 2. Arquitectura del Proyecto

```text
PruebaGym/
├── index.html                   # Punto de entrada (redirección según sesión)
├── login.html                   # Inicio de sesión (correo y contraseña)
├── dashboard.html               # Panel principal con sidebar dinámico por rol
├── css/
│   └── styles.css               # Estilos globales responsive (CSS3 puro)
├── js/
│   ├── config/
│   │   └── firebase.js          # Configuración única del SDK oficial de Firebase
│   ├── services/                # Capa de datos y negocio (sin acceso al DOM)
│   │   ├── authService.js
│   │   ├── miembrosService.js
│   │   ├── entrenadoresService.js
│   │   ├── planesService.js
│   │   ├── membresiasService.js
│   │   ├── pagosService.js
│   │   ├── asistenciasService.js
│   │   ├── rutinasService.js
│   │   ├── medicionesService.js
│   │   └── reportesService.js
│   ├── ui/                      # Capa de interfaz y seguridad cliente
│   │   ├── guard.js             # Validación de sesión y matriz de permisos
│   │   ├── router.js            # Enrutador hash con bloqueo por rol
│   │   ├── components.js        # Tablas, modales, KPIs, toasts y sanitización XSS
│   │   └── exportCsv.js         # Exportador CSV UTF-8 compatible con Excel
│   └── app.js                   # Orquestador de vistas del dashboard
├── firestore.rules              # Reglas de seguridad por rol en Cloud Firestore
└── README.md
```

---

## 3. Configuración en Firebase Console (Paso a Paso)

### Paso 1: Crear el proyecto y la app web
1. Ingresa a [Firebase Console](https://console.firebase.google.com/) y crea un nuevo proyecto.
2. En **Descripción general del proyecto**, agrega una **App Web (`</>`)** y copia el objeto `firebaseConfig`.
3. Pégalo en `js/config/firebase.js` reemplazando los valores placeholder (`TU_API_KEY`, `TU_PROJECT_ID`, etc.).

### Paso 2: Activar Firebase Authentication
1. Ve a **Compilación → Authentication → Comenzar**.
2. Habilita el proveedor **Correo electrónico/contraseña**.
3. Crea manualmente el primer usuario Administrador (ejemplo: `admin@gimnasio.com`) y copia su **UID**.

### Paso 3: Activar Cloud Firestore y publicar `firestore.rules`
1. Ve a **Compilación → Firestore Database → Crear base de datos** (modo producción).
2. En la pestaña **Reglas**, copia el contenido completo de `firestore.rules` y haz clic en **Publicar**.
3. En la pestaña **Datos**, crea la colección `usuarios` y agrega un documento cuyo **ID del documento sea exactamente el UID** del primer administrador con estos campos:
   - `nombre` (string): `"Administrador General"`
   - `correo` (string): `"admin@gimnasio.com"`
   - `rol` (string): `"admin"`
   - `activo` (boolean): `true`

> **Importante:** nunca guardes contraseñas en Firestore. Las credenciales residen únicamente en Firebase Authentication.

---

## 4. Ejecución Local

Los módulos ES (`type="module"`) requieren servirse sobre HTTP (no abrir directamente con `file://`). Puedes usar cualquiera de estas opciones desde la carpeta `PruebaGym`:

```bash
# Opción 1: Python 3
python3 -m http.server 5500

# Opción 2: Node.js
npx serve . -l 5500
```

Luego abre `http://localhost:5500` en tu navegador.

---

## 5. Alcance y Seguridad

- **Pagos demostrativos:** el módulo de pagos simula los métodos `Efectivo`, `Transferencia` y `Tarjeta (Demo)` sin pasarela real.
- **Asistencias manuales:** registro por selección de miembro sin lectores biométricos ni hardware físico.
- **Doble validación de seguridad:** aunque un usuario modifique el `#hash` o el código del navegador, `firestore.rules` rechaza cualquier operación no autorizada para su rol.
