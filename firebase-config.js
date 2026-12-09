// ============================================================================
// CONFIGURACIÓN DE FIREBASE — MESÓN DE LA NABARRERÍA (PAMPLONA)
// ============================================================================
// INSTRUCCIONES PARA CONECTAR TU PROPIO PROYECTO DE FIREBASE:
// 1. Ve a https://console.firebase.google.com/ -> Configuración del proyecto.
// 2. En "Tus apps" (Web), copia los valores de `firebaseConfig`.
// 3. Pega tus claves aquí debajo reemplazando los textos "PEGA_AQUI_...".
// 4. Si usas la base de datos por defecto "(default)" de tu proyecto, deja
//    `firestoreDatabaseId` vacío ("") o elimínalo.
//
// NOTA: Mientras dejes los valores "PEGA_AQUI_...", la aplicación cargará
// automáticamente la configuración del proyecto conectado en este entorno
// (`/firebase-applet-config.json`).
// ============================================================================

export const MANUAL_FIREBASE_CONFIG = {
  apiKey: "PEGA_AQUI_TU_API_KEY",
  authDomain: "PEGA_AQUI_TU_AUTH_DOMAIN",
  projectId: "PEGA_AQUI_TU_PROJECT_ID",
  storageBucket: "PEGA_AQUI_TU_STORAGE_BUCKET",
  messagingSenderId: "PEGA_AQUI_TU_MESSAGING_SENDER_ID",
  appId: "PEGA_AQUI_TU_APP_ID",
  firestoreDatabaseId: ""
};

// Emails válidos para acceder al Panel de Administración
export const ADMIN_ALLOWED_EMAILS = [
  "mesondelanabarreriasf@gmail.com",
  "richitarazon@gmail.com",
  "richitarazona@gmail.com",
];

// Contraseña de acceso al Panel de Administración (cámbiala aquí cuando quieras)
export const ADMIN_PASSWORD = "123";

// URL del botón "Deja tu reseña en Google" en la pantalla inicial
// Pega aquí tu enlace directo de reseñas de Google (ej: https://g.page/r/.../review)
export const GOOGLE_REVIEW_URL = "https://www.google.com/maps/search/?api=1&query=Meson+de+la+Nabarreria+Pamplona";

/**
 * Devuelve la configuración activa de Firebase:
 * - Usa MANUAL_FIREBASE_CONFIG si has pegado tus propias claves arriba.
 * - En caso contrario, carga `/firebase-applet-config.json` del entorno.
 */
export async function getActiveFirebaseConfig() {
  const isManualConfigured =
    MANUAL_FIREBASE_CONFIG.apiKey &&
    !MANUAL_FIREBASE_CONFIG.apiKey.startsWith("PEGA_AQUI_") &&
    MANUAL_FIREBASE_CONFIG.projectId &&
    !MANUAL_FIREBASE_CONFIG.projectId.startsWith("PEGA_AQUI_");

  if (isManualConfigured) {
    return {
      ...MANUAL_FIREBASE_CONFIG,
      isManual: true,
    };
  }

  try {
    const configUrl = new URL("./firebase-applet-config.json", import.meta.url).href;
    let response = await fetch(configUrl, { cache: "no-store" });
    if (!response.ok) {
      response = await fetch("/firebase-applet-config.json", { cache: "no-store" });
    }
    if (!response.ok) {
      throw new Error(`No se pudo cargar firebase-applet-config.json (${response.status})`);
    }
    const appletConfig = await response.json();
    return {
      ...appletConfig,
      isManual: false,
    };
  } catch (err) {
    console.error("Error cargando configuración de Firebase:", err);
    return null;
  }
}
