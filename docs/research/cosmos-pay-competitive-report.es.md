> **Status: secondary reference, partially incorrect, NON-NORMATIVE.** Level 5 in the evidence hierarchy (`README.md`). Code-verified documents win.

<!--
Verification note (added 2026-11-28 by the planning agent). The report below is user-supplied, unmodified.
Several claims contradict code-verified findings in cosmos-pay-deep-dive.md and docs/design/recovery-cosmos-style.md.
Where they conflict, the code-verified documents win.

Errata:
1. §1/§2 "Expo en móvil": Cosmos Pay mobile is Tauri 2 (Android sideloaded APK, no iOS build), not Expo (deep dive §B.3).
2. §1 "sólo se exporta una llave MPC propietaria ... solana-import": wrong. That describes Para. Cosmos Pay exports the
   standard BIP-39 phrase and per-chain keys (W/src/features/settings/Export.tsx:89-110).
3. §1 "el backup cifrado se divide entre ambos servidores": wrong. The backup box lives on the main deployment; only the
   random recovery key K is XOR-split across the two recovery servers (W/src/lib/backupRecovery.ts:31-36).
4. §1 "eliminó el on-ramp de Pollar para Argentina": wrong. Cosmos Pay removed Pollar's custodial social login / wallet
   on 2026-09-27, not an on-ramp (deep dive §E).
5. §1 fiat: P2P is El Dorado, and ARS bank transfer also goes through Koywe; not all via BlindPay (deep dive §H.3).
6. §2 "El código abierto (Apache-2.0/MIT)": only the SDK and MCP (Apache-2.0) and Snap/runtime/bridge (MIT) are licensed;
   the API server, dashboard and wallet ship no license (deep dive §A).
7. §2 "websockets para pagos en tiempo real", "Apollo": not found; detection is polling every 15 s (deep dive §C.2).
8. §2 "Kora para pagar gas": no Solana fee payer exists in Cosmos Pay (deep dive §D). Unverified.
9. §5 "KYC ligero (BlindPay/Kora)": Kora is a fee paymaster, not a KYC provider.
10. §7 "no emplea Argon2": true for the local vault (PBKDF2 600k), but the cloud-backup password door uses Argon2id
    m=64 MiB, t=2, p=1 (W/src/lib/cloudBackup.ts:167-196).
11. §6 roadmap MVP "Pollar para depósitos/retiros" in ARS: Pollar lists no ARS ramp on Solana (ADR-003); the report
    itself says so in §7.
12. §6 "P02/P09 deben validar integración con Manteca": P02/P09 test Para; Manteca is P05b.
13. Unverified names to check before use: "Magma" (hardware signing), "Brokermarket", "Lightning/Connext", "stack azul
    de Stellar 2.0", "Wallet Recovery 2", "ThorFi". Sprouts' country of origin is unverified.

Ideas adopted into docs/plan/PROJECT_PLAN.md §5b: fee breakdown before signing, a Solana signing guard modelled on
assertSafeToSign, idle auto-lock, plain-language naming of recovery material.
-->

# Investigación exhaustiva: Cosmos Pay y su contexto competitivo

**Resumen ejecutivo:** Cosmos Pay es una plataforma latinoamericana de pagos con stablecoins cuyo foco inicial son los comercios. Permite a los negocios aceptar USDC y otras monedas estables en múltiples cadenas (Stellar, Solana, “Monad”, etc.) mediante enlaces de pago, un checkout alojado o una API REST. Además ofrece swaps on-chain y una billetera no custodial (non-custodial) multi-red. Nuestro objetivo es estudiar en detalle su producto y arquitectura para diseñar una fintech de consumo (“consumer-first, mobile-first”) que lo supere en experiencia, seguridad, recuperación, transparencia y funciones de ahorro integradas. A continuación presentamos un análisis pormenorizado de Cosmos Pay y recomendaciones estratégicas para cada capa.

## 1. Productos y servicios de Cosmos Pay

- **Plataforma de pagos (Pasarela y APIs).** Cosmos Pay ofrece creación de *payment intents* y enlaces de pago QR, un checkout web embebido y una API REST completa. Soporta múltiples redes: Stellar (links SEP-7), Solana (Solana Pay) y “Monad” (EIP-681), con posibilidad de swaps integrados (Stellar DEX, Jupiter en Solana, Kuru Flow en Monad, y puentes NEAR para cross-chain). El flujo típico es: el servidor crea un intent con la clave secreta, el cliente lo firma en su wallet generando un hash on-chain, y luego el backend valida el pago vía webhook. El merchant recibe los fondos en su propia dirección (solución no custodial). Está preparado para 35 “redes” en total (incluye L2/Sidechains), con coberturas globales de redes de Ethereum, BSC, Avalanche, Tron, etc. Internamente usan **NestJS + Prisma + PostgreSQL** (repositorio *CosmosPay-Community-Server*, ~500 commits) para implementar pagos, swaps, links, productos, clientes y analíticas. 

- **Billetera no custodial (Cosmos Pay Wallet).** App multiplataforma (web react, extensión Chrome/Firefox, Tauri desktop, Expo en móvil). El usuario puede crear/importar wallets BIP-39 (12 palabras) por cada cadena que use. Sus claves se **generan localmente y nunca salen del dispositivo**. El cifrado de la “vault” usa AES-256-GCM con clave derivada de la contraseña por PBKDF2 (600.000 iteraciones, SHA-256). En dispositivos móviles el keychain/keystore nativo sella la clave maestra para biometría, invalidándola si cambia la huella. Soporta Passkeys (WebAuthn PRF): un passkey basado en huella reemplaza la contraseña y protege el backup en la nube. 

- **Recuperación de cuentas.** Cosmos Pay implementa SEP-30: hay **dos servidores de recuperación independientes**, cada uno con su llave. Para recuperar o rotar la clave se debe “probar la casilla de email” ante ambos servidores; cada uno individualmente no puede restaurar nada útil. El backup cifrado de la wallet se divide entre ambos: si el usuario olvida la contraseña puede, con ayuda de correo, restablecerla trayendo la wallet original completa (misma frase y saldos) bajo una nueva contraseña. Esto significa que **la recuperación depende totalmente de sus servidores**. Si el backend o ambos nodos de recuperación caen, la frase queda sola. Cabe notar que no hay **respaldo cifrado local exportable**: sólo se exporta una llave MPC propietaria que sólo funciona con su herramienta (*solana-import*). 

- **Canales Fiat y on/off-ramps.** Cosmos Pay integra soluciones de puente a dinero local. En Argentina, usa *BlindPay* para depósitos y retiros por bancos (PIX, SPEI, CVU/CBU, P2P, etc.). Ofrece además un canal P2P genérico vía su API (`/v1/onramp/p2p`, `/v1/offramp/p2p`). La vista de “fiat” muestra métodos locales (PIX, Zelle, Nequi, Bancolombia, etc.) por cada moneda soportada. En resumen, el usuario puede cargar pesos o soles por banca tradicional y convertirlos a stablecoins dentro de la app. **NOTA:** Pollar no figura como socio actual; de hecho el 27/09/2026 CosmosPay eliminó el on-ramp de Pollar para Argentina (era custodial), basándose en BlindPay. Debemos verificar independientemente qué transferencias bancarias y redes soportan BlindPay y Pollar en ARS.

- **Swaps y rendimientos.** El wallet incluye swaps on-chain: en Stellar usa el DEX integrado; en Solana utiliza Jupiter; en Monad emplea Kuru Flow. También permite swaps cross-chain vía NEAR Intents. Además, Cosmos Pay ofrece “yield vaults” mediante contratos externos (parte de la API) para ganar intereses pasivos. Sin embargo, **en su UI de usuario no hay funciones de ahorro automático, objetivos o gamificación**; su alcance está en pagos/transacciones.  

- **Herramientas de desarrollador y comercios.** Dispone de un **SDK JavaScript/TypeScript** oficial (`@cosmosapp/pay_sdk`) para server/browser, con tipos y ejemplos. La **documentación online** dev.cosmospay.lat incluye guía rápida, referencia OpenAPI (v1/*), Webhooks HMAC-SHA256 firmados. Ofrece Dashboard (CosmosPay-Developer-Platform, ~560 commits) para crear API keys, checkout embebido, links sin código, etc. Hay un **MetaMask Snap de Stellar** (Stellar-Snap) para integrar carteras Stellar en dApps. También se promociona un “Cosmos App Bridge” y capacidades LLM (MCP server) para agentes AI.

- **Mercado objetivo y canales.** Su foco son PYMEs y comercios en LATAM (especialmente Argentina) que quieren recibir pagos en criptodólares sin crear infraestructura criptográfica. El portal está traducido a varios idiomas y lo construyó un equipo argentino. Su modelo de negocio: cobra ~1.5%+ tarifa fija por transacción (Starter). Se promociona en redes sociales (X, Instagram) y Discord. Tiene sede local y atiende a empresas en español, pero compite indirectamente con soluciones globales de pago cripto y apps neobanco. 

## 2. Arquitectura técnica de Cosmos Pay

- **Frontend:** La web pública y dashboard usan [Astro](https://astro.build/) (JavaScript/TypeScript) con rutas estáticas y dinámicas. El checkout embebido es un script de pago multi-idioma. El wallet en web usa React y en móvil/desktop usa [Tauri](https://tauri.app/) (frontend web + backend Rust). La extensión de navegador está programada en TypeScript/React (popup de 400×600).

- **Backend:** Toda la lógica de pagos corre en una API (repositorio *CosmosPay-Community-Server*) construida en NestJS (TypeScript). Usa Prisma + PostgreSQL para datos (intents, enlaces, usuarios, etc.). Existen múltiples despliegues (dominios *cosmospay.lat*, *payments.cosmospay.lat*, *dev.cosmospay.lat*) sobre una sola aplicación, protegiendo rutas con APISIX (gateway). Para gestión de usuarios se integra con Authentik (OAuth2) y SEP-10 para autenticar wallets Stellar. Los webhooks enviados al comerciante incluyen firma HMAC-SHA256 (clave secreta). 

- **Capa de clave y criptografía:** Cuando el usuario crea/importa una wallet, la frase BIP-39 (ed25519 SEP-5) nunca sale del cliente. El sistema derivacional es estándar (ej. `m/44'/148'/0'` para Stellar). El vault cifra la frase + key con AES-256-GCM. La clave de cifrado se deriva con PBKDF2 (600k iter). En sistemas con passkeys, la contraseña se convierte en bytes aleatorios protegidos por el PRF WebAuthn del passkey. En móviles, el vault-key adicionalmente se sella en KeyStore/Keychain para biometría.

- **Seguridad:** Cosmos Pay detalla un “guardia de firma” (`assertSafeToSign`) que inspecciona cada transacción XDR antes de firmar, rechazando operaciones sospechosas (clawback, accountMerge, exceso de comisiones, etc.). Implementa bloqueo automático (idle lock) y revisa ventanas de tiempo de cada firma. El código abierto (Apache-2.0/MIT) está accesible para auditoría. 

- **Integraciones y dependencias:** El backend contiene un spec OpenAPI completa (en repositorio). Las principales dependencias son NestJS, Prisma, express, Apollo, websockets para pagos en tiempo real, etc. El frontend del wallet usa `tauri-plugin-store` (v2) para almacenamiento local. El Smart SDK para pagos es Apache-2.0; Stellar Snap es MIT. No hay componentes AGPL en el cliente (a diferencia de Swig/Squads). 

- **Proveedores de liquidez/gas:** Para pagos / swaps aprovechan nodos públicos. Por ejemplo, las URLs `PUBLIC_SOLANA_RPC_URL` y `PUBLIC_MONAD_RPC_URL` apunten a nodos RPC (gratuitos). El ejemplo del wallet menciona Kora para pagar gas y Stripe/Pexels para FIAT, aunque esto se explorará más en pruebas (nodo Pollar para ARS).  

## 3. Experiencia de usuario (UX/UI) y procesos

- **Onboarding y cuentas:** El usuario se registra con correo, Google o GitHub. Luego en la app crea o importa una wallet con frase de 12 palabras; establece contraseña. El wallet se “firma” en el dispositivo y se manda un challenge SEP-10 al backend. En caso de perder dispositivo, puede re-autenticarse con email y passkey (recuperación SEP-30). El portal atiende en español, inglés, portugués, etc..

- **Pagar con Crypto:** En el flujo típico, el usuario comprador escanea un código QR o entra en un checkout web generado por el comercio. Esto crea una *payment intent* en la cadena seleccionada. El cliente firma localmente la transacción: por ejemplo, en Stellar con `web+stellar:pay` o en Solana mediante wallet compatible. El wallet muestra la operación para confirmar (operación XLM o SPL), luego la transmite. Inmediatamente, el usuario ve reflejado su saldo de stablecoin y el comerciante recibe la notificación. Si la moneda es estable (e.g. USDC), el pago es instantáneo con la latencia de confirmación de esa cadena (segundos en Solana, ~5s en Stellar). 

- **Pagos en moneda local:** La app permite también pagar o recibir ARS (o moneda local). Por ejemplo, al pagar en pesos, la wallet genera una orden a BlindPay: primero el usuario transfiere ARS desde su banco a BlindPay, y automáticamente BlindPay deposita el equivalente en USDt a la wallet (o viceversa). En la interface aparecen formularios amigables (ingresa CBU/CVU o QR bancario). Todo esto suele suceder fuera de blockchain (es una operación de banca electrónica). 

- **Gestión de wallet:** El usuario puede tener varias wallets bajo la misma contraseña. Cada dirección del wallet corresponde a una cadena distinta; el usuario ve balances por token. Puede enviar y recibir cripto en cada red (p.ej. “Enviar USDC a una dirección Solana” o escanear código QR para recibir). Hay pestañas de actividad y favoritos. Las opciones avanzadas (Swaps, onboarding, endpoints) van en menús de configuración.

- **Interfaz y marca:** Cosmos Pay utiliza elementos sobrios, texto bilingüe. Su mascot y marca no son prominentes (no usan personaje). El diseño enfatiza simplicidad de pagos. No hay elementos lúdicos: más parecido a un app bancaria o de pago convencional. 

- **Errores y soporte:** Ante errores (por ejemplo, nodos caídos) muestran mensajes genéricos. No hay documentación pública de accesibilidad. El soporte parece ser por Discord y correo; no se encontró línea telefónica. El ecosistema tiene presencia en redes (Twitter/LinkedIn) pero sin métricas claras de adopción pública.

## 4. Análisis competitivo y puntos de mejora

- **Comparación con Vaquita:** *Vaquita* (vaquita.fi) es una app argentina enfocada en ahorro automático en Stellar. Sus usuarios ahorran en USD (Stellar USDC) ganando interés alto (>7% APY) y gamificando el proceso con “islas” y “rachas”. Al igual que Cosmos Pay Wallet, **Vaquita también es self-custodial y open-source**. A diferencia de Cosmos, Vaquita *no requiere conocimientos de cripto*: “Si puedes usar una app bancaria, puedes usar Vaquita”. Soporta depositar pesos argentinos vía Anclap y automáticamente convierte y deposita USDt en Stellar. No ofrece pagos a terceros; solo ahorro. De Cosmos Pay podría tomarse la lección de experiencia de usuario gamificada y UI muy amigable (progreso visual, sin exponer claves). Mientras Cosmos Pay brilla en pagos multi-cadena, Vaquita gana en experiencia de ahorro social, seguimiento de metas y marketing directo al usuario.

- **Otras alternativas:** Aplicaciones de gasto o billetera (Mercado Pago, Ualá) no usan cripto; destacan en facilidad pero no ofrecen rendimiento con stablecoins. DApps de yield (e.g. ThorFi, Alpaca) dan altos APY pero son complejas. Apps nacionales (Ripio, Manteca) dan on/off-ramps pero carecen de ahorrar/invertir para el usuario final. Sprouts (Estados Unidos) hizo ahorro recurrente en Solana vía “subscriptions”, inspirando la idea de redondeos y depósitos programados. En pagos, competidores globales como Binance Pay no tienen foco LATAM, y las fintech tradicionales no integran cripto. 

**Insights competitivos:** Para superar a Cosmos Pay y Vaquita, deberíamos combinar sus fortalezas: la autosuficiencia y multiservicio de Cosmos Pay (pagos, enlaces, wallet en múltiples cadenas) junto con la UX de ahorro y gamificación de Vaquita (rétomos, staking social, claridad de metas). Esto implica agregar funciones de ahorro visible y motivacional *desde el MVP*, algo que Cosmos Pay original no tiene. Por ejemplo, asociar metas con compras (redondeo automático en cada pago, “cochinito”) y presentar el progreso visualmente. También simplificar la onboarding: ocultar la complejidad técnica (como la frase semilla) al estilo Vaquita, educando al usuario con narrativas claras.

## 5. Oportunidades de mejora específicas

- **Seguridad y recuperación:** Cosmos Pay confía en sus servidores para SEP-30, lo que es único pero tiene riesgo de “punto único de falla”. Proponemos ofrecer **respaldo cifrado local opcional** (archivo exportable) para recuperación, siguiendo el modelo “Wallet Recovery 2”: 
  - El usuario puede descargar una copia cifrada de su wallet (salvo contraseña) y guardarla en iCloud/Drive. 
  - Para restaurar, se requieren dos factores (ej. email + código QR) independientes. 
  - Este archivo permitiría recuperar sin los servidores de Cosmos Pay, a costa de responsabilidad del usuario. 
  - En cualquier caso, se debe advertir claramente el riesgo de custodiar la semilla.

- **Custodia híbrida y llaves seguras:** Además de Para (MPC) y wallet local, explorar estándares emergentes como **Smart Accounts** (Swig/Squads) para la fase de ahorro automático o agentes. Estos permiten rotación de claves y delegación de gas (importante si hay agentes automáticos). Sin embargo, por ahora recomendamos *Pará + wallet normal* en MVP, migrando a cuentas inteligentes en futuro (ya se identificó la integración Para+Swig que Cosmos Pay discute). También se deben considerar llaves hardware (Android Keystore, iOS Secure Enclave) y sincronización de Passkeys entre dispositivos (posible via iCloud/Google Keychain si soporte Expo/WebAuthn).

- **Transparencia de tarifas y experiencia:** Implementar esquema de comisiones claro en cada paso: anunciar antes de firmar la transacción, desglose de tarifas por proveedor (p.ej. Manteca cobra “spread”). Cosmos Pay muestra tarifas en su plan, pero no detalla cada comisión on-chain. Debemos hacerlo transparente en la UI. Además, optimizar flujos: p.ej. evitar múltiples confirmaciones, usar una sola transacción para redondeo+transferencia (ya adoptado en diseño con Manteca). 

- **Integración de ahorro y metas:** Desde el comienzo, agregar una sección de ahorro estilo “vaquita”:
  - *Objetivos vinculados a compras:* cada vez que pagas, se guarda el cambio al dólar y se destina a un objetivo elegido (como cochinito digital).
  - *Gamificación:* rachas de ahorro, recompensas (por ejemplo, tokens internos o cashback en stablecoin).
  - *Intereses y pool:* estudiar un modelo parecido al de Vaquita (interés base + pool social) o simplemente staking DeFi. 
  - De esta manera, se atrae a usuarios interesados tanto en gastar como en ahorrar.

- **Mejoras de UX:** Aprender de Vaquita: usar lenguaje llano (“sin cripto”), interfaz con gráficos y notificaciones claras. Incluir onboarding guiado (“¿para qué sirve esto?”). Cosmos Pay deja toda la jerga cripto visible; deberíamos abstrar los conceptos (e.g. “llave secreta” → “código de recuperación”). Apoyar tutoriales en la app. 

- **Métricas de rendimiento y pruebas:** Definir indicadores claros: tiempo de confirmación del pago, tasa de aprobación de transacciones, número de sesiones de ahorro exitosas, etc. Realizar pruebas comparativas con Cosmos Pay: p.ej. medir latencias en transacciones Solana/Blockchain, robustez del recovery (P16), facilidad de uso en tests de usuario con y sin conocimientos. 

- **Cumplimiento y regulación:** Cosmos Pay opera con proveedores registrados (p.ej. Manteca está aprobada en CNV). Debemos asegurarnos de lo mismo: validar con CNV/Entidad Financiera la integración con Manteca o Ripio para ARS, y preparar KYC ligero (BlindPay/Kora). En el diseño por fases, contemplar licencias fintech necesarias a futuro (entidad emisora de stablecoin, plataforma de pago local, etc.). 

- **Infraestructura escalable:** Cosmos Pay usa APISIX y despliega un solo backend bajo 3 dominios (oportuno para marketing, complejo de configurar). Podemos optar por microservicios ligeros (p.ej. servidor de pagos, servidor de wallets, de notificaciones), lo cual facilita la migración a smart accounts/suscripciones sin interrumpir pagos. Mantener staging/testnets separados (`dv_` vs `prod_`) es crítico. 

## 6. Roadmap estratégico por fases

| **Fase**        | **Funcionalidades clave**                                                                | **Impacto esperable**                                  |
|-----------------|------------------------------------------------------------------------------------------|--------------------------------------------------------|
| **MVP (0-3m)**  | - **Wallet básico:** Moneda estable (ej. USDC en Solana) con clave local y (Para opcional).<br>- **Pagos simples:** Pagar/enviar por QR o dirección (redondeo interno al pagar).<br>- **Integración ARS:** Pollar para depósitos/retiros USDt (fase 1), Manteca/BlindPay back-ups.<br>- **Recuperación manual:** “Exportar semilla” opcional con advertencia clara.<br>- **UX móvil simple:** Onboarding guiado, confirmaciones mínimas. | Lanzamiento rápido; validación de demanda.              |
| **Post-MVP (3-6m)** | - **Ahorro programado:** Suscripciones mensuales de ahorro (usando Solana Subscriptions o gestión propia).<br>- **Objetivos de ahorro:** Vínculo de metas con compras (redondeo automático, metas visuales).<br>- **Aumento de cadenas:** Evaluar Stellar de nuevo; stable en Tron/Polygon si crece usuario.<br>- **Mejoras seguridad:** Backup cifrado local (passphrase), soporte de múltiples dispositivos (iOS + Android).<br>- **Analíticas y notificaciones:** Reporte de ahorros, alertas de pagos, atención al cliente en español. | Fidelización; métricas de ahorro y retención.             |
| **6-12 meses**   | - **Smart Accounts:** Implementar Swig/Squads para cuentas inteligentes (gasless y subcuentas para cada meta).<br>- **Ramps ampliados:** Poner a prueba integraciones con Ripio (SOL pagos), Brokermarket, o hasta Codi en México.<br>- **Multiplataforma:** Lanzar app iOS y Android nativas con firma a hardware (Magma, iOS 18+).<br>- **Tarjetas fisicas/digitales:** Explorar stablecoin debit cards (USDC Visa) locales.<br>- **Auditorías:** Auditoría formal del wallet y backend, sobre seguridad y DeFi. | Diferenciación técnica; soporte a escalabilidad masiva.   |
| **>12 meses**    | - **Expansión LATAM:** Agregar Perú, México (pesos, CLP, etc.), puentes regionales.<br>- **Liquidez y DeFi:** Abrir pools de stable en DEX o protocolos DeFi, ofrecer préstamos o crédito con crypto-collateral.<br>- **Innovaciones:** Experimentar con Lightning/Connext para pagos instantáneos sin confirmación,<br>p.ej. «stack azul» de Stellar 2.0.<br>- **Ecosistema:** Alianzas con comercios físicos (con QR), fintechs tradicionales, intercambio P2P nativo. | Liderazgo regional en fintech-cripto, red global de ahorro. |

Este roadmap sirve de guía. Los detalles pueden ajustarse según recursos e iteraciones de feedback. Por ejemplo, el uso de **P16 (prueba de recuperación)** será crítico antes de lanzar cuentas inteligentes o perder su dependencia de Para. De forma similar, **P02/P09** deben validar integración con Manteca y Para (tal como se planteó). Los números de fase (“fondo blanco”) aclaran qué entra en el MVP frente a futuro. 

## 7. Conclusiones y siguientes pasos

En resumen, Cosmos Pay es un competidor sólido en pagos con stablecoins, con arquitectura abierta y multi-red. Su principal inspiración debe coexistir con nuestra visión centrada en el usuario final latino: ofrecer **experiencia superior (UX y UX de ahorro)**, más seguridad en la recuperación, comunicación clara de tarifas y funciones de ahorro gamificadas.  Los hallazgos clave incluyen:

- **Arquitectura de llaves:** Cosmos Pay usa PBKDF2 (600k) + AES-GCM y passkeys (WebAuthn PRF). Esto es sólido; confirmamos que **no emplea Argon2** en su vault (aclaración útil). Podemos igualar esta derivación o usar Argon2id para un mayor costo de cómputo defensor. Sin embargo, debemos implementar también respaldo cifrado local (que Cosmo no tiene) para mayor control del usuario.

- **Recuperación:** El enfoque SEP-30 de Cosmos Pay (dos servidores de email) funciona, pero reduce la autonomía del usuario. Proponer un modelo híbrido (backup local + servidor) aumentará la confianza. Llamamos **ADR-Recov1**: “Recovery con backup del usuario” y **ADR-Recov2**: “Postergar R30 hasta validación de P16”. 

- **Proveedores:** Pollar es viable para MVP (fácil integra), pero no cubre ARS. Debemos evaluar paralelamente a Manteca (CNV) vs BlindPay vs Ripio. Como en el análisis previo, recomendamos probar **Manteca** primero en entorno de test, comparando comisiones. (ADR-Fiat: elegir integración ARS basada en performance/comisión). 

- **Seguridad UX:** Seguir modelo de Cosmo en `assertSafeToSign`, bloqueo tras inactividad y logout automático. Auditar internamente cada cambio de llave antes de production.

- **Diferenciación:** Incorporar desde el inicio mejoras “centradas en el usuario”: onboarding sin jerga cripto, gamificación de ahorro (inspirado en Vaquita), seguimiento visual de balances y metas, comunidad (redes) activa en español. También, que el usuario **siempre sienta que “las llaves son suyas”** (mensaje reforzado: “tu dinero nunca está con nosotros”). 

**Acciones inmediatas:** reunir acceso sandbox con Manteca/BlindPay; configurar pruebas P16 (recovery completo desde expo sin backend); explorar prototipos de UX gamificada (wireframes). Continuar iterando ADRs pendientes con pruebas reales antes de decisión final de producción.  

Con esta investigación, un agente de desarrollo podrá planificar un producto que, partiendo de conceptos de Cosmos Pay, añada capas de experiencia y seguridad para liderar el mercado latinoamericano de fintech crypto. 

**Fuentes:** Documentación y código oficial de Cosmos Pay; documentación pública de Vaquita; análisis de repositorios GitHub (CosmosPay-Developer-Platform, Community-Server, Wallet).  

