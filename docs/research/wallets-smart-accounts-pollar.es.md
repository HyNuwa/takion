# Arquitectura de wallets, custodia y pagos para una fintech Consumer DeFi en Solana

**Documento de investigación y decisión técnica para un agente desarrollador**  
**Versión:** 1.0 · **Fecha de consolidación:** 28 de noviembre de 2026  
**Estado:** investigación y arquitectura candidata; no es una decisión de producción aprobada.  
**Alcance:** Expo, React Native, Solana Mobile Seeker, LATAM, ahorro, pagos, rendimiento y automatización financiera.

> Este documento consolida las dos respuestas anteriores de investigación: (1) dónde y cómo guardar las llaves del usuario, incluyendo Privy, Para, Squads, Swig, LazorKit, Seed Vault y Kora; y (2) el análisis de Swig, LazorKit y Pollar. Se reorganiza como contexto autocontenido para un agente que planifica un nuevo producto. Las propuestas de ingeniería y los criterios de aceptación añadidos son recomendaciones, no afirmaciones sobre funcionalidades existentes. No se ha realizado una nueva verificación en línea, ejecución de SDK, prueba de dinero real ni auditoría. Las referencias son enlaces de consulta de las investigaciones anteriores y deben verificarse antes de adoptar versiones, tarifas o capacidades. Las cifras comerciales son instantáneas previamente reportadas, no cotizaciones vigentes garantizadas.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Contexto y objetivos del producto](#2-contexto-y-objetivos-del-producto)
3. [El problema fundamental: quién controla las llaves](#3-el-problema-fundamental-quién-controla-las-llaves)
4. [Modelos de custodia y opciones de arquitectura](#4-modelos-de-custodia-y-opciones-de-arquitectura)
5. [Privy y Para: wallets embebidas](#5-privy-y-para-wallets-embebidas)
6. [Swig: cuentas inteligentes y permisos programables](#6-swig-cuentas-inteligentes-y-permisos-programables)
7. [LazorKit: wallets controladas por passkeys](#7-lazorkit-wallets-controladas-por-passkeys)
8. [Pollar: infraestructura de pagos para LATAM](#8-pollar-infraestructura-de-pagos-para-latam)
9. [Squads, Seed Vault, MWA y Kora](#9-squads-seed-vault-mwa-y-kora)
10. [Comparación y arquitecturas candidatas](#10-comparación-y-arquitecturas-candidatas)
11. [Arquitectura técnica de referencia](#11-arquitectura-técnica-de-referencia)
12. [UX/UI: una fintech que abstrae Web3](#12-uxui-una-fintech-que-abstrae-web3)
13. [Agentes financieros y automatización](#13-agentes-financieros-y-automatización)
14. [Seguridad, recuperación y modelo de amenazas](#14-seguridad-recuperación-y-modelo-de-amenazas)
15. [Costos y sostenibilidad](#15-costos-y-sostenibilidad)
16. [POCs y criterios de aceptación](#16-pocs-y-criterios-de-aceptación)
17. [Plan de implementación y ADRs](#17-plan-de-implementación-y-adrs)
18. [Instrucciones para el agente desarrollador](#18-instrucciones-para-el-agente-desarrollador)
19. [Fuentes, evidencia y preguntas abiertas](#19-fuentes-evidencia-y-preguntas-abiertas)

---

## 1. Resumen ejecutivo

La decisión de wallet no debe reducirse a elegir qué SDK proporciona el login más bonito o barato. Determina quién puede mover los fondos, cómo se recupera el acceso, qué ocurre si el proveedor deja de funcionar, cómo se integran los protocolos DeFi y si será posible incorporar automatizaciones sin entregar control ilimitado al backend.

La primera hipótesis era elegir entre dos opciones:

- **A: wallet embebida con Privy o Para.** Menor esfuerzo inicial; el proveedor resuelve autenticación, gestión de credenciales y parte de la recuperación. Dependencia de sus servicios, configuración y precios.
- **B: smart account con passkeys mediante Squads, Swig o LazorKit.** Mayor control sobre la cuenta y las políticas de autorización; más responsabilidad en recuperación, compatibilidad, auditoría y seguridad operativa.

La investigación posterior aporta una tercera vía: **combinar una infraestructura de firma con una cuenta inteligente**, desacoplando los pagos fiat y el patrocinio de comisiones. No es necesario desarrollar criptografía propia ni seleccionar un único proveedor para todas las capas.

| Componente | Candidatos | Recomendación actual |
|---|---|---|
| Identidad y login | Swig IDP, Para, Privy, Pollar | Comparar recuperación y experiencia móvil |
| Autoridad de firma | Para MPC, passkey, wallet externa | El usuario conserva control efectivo |
| Cuenta programable | Swig, LazorKit, Squads | Priorizar POC con Swig |
| Ingreso y retiro fiat | Pollar | Priorizar validación en Argentina |
| Solana Mobile | MWA, Seed Vault, Seeker Connect | Integración específica, sin duplicar wallets innecesariamente |
| Gas | Kora, Swig Paymaster, paymaster de LazorKit | Comparar reglas, costos y compatibilidad |
| Rendimientos | Protocolos externos de Solana | Selección posterior; probar CPI y retiros |
| Automatización | Roles limitados, workers, scheduler | Diseñar desde el inicio; activar solo tras validación |

**Hipótesis prioritaria:** Swig IDP + Swig Smart Account + Pollar, con Para como alternativa de firma/autenticación. Si el IDP o la recuperación de Swig no pasan las pruebas, evaluar Para + Swig + Pollar; si la complejidad de smart accounts no se justifica en el MVP, Para + Pollar es un camino de menor ingeniería. LazorKit merece un POC de UX biométrica, pero su versión de producción, portal y recuperación son condiciones decisivas.

No existe todavía una demostración de que las combinaciones propuestas funcionen extremo a extremo. La prioridad es reducir incertidumbre con pruebas pequeñas, no integrar simultáneamente todos los proveedores.

## 2. Contexto y objetivos del producto

El proyecto es una aplicación financiera mobile-first para usuarios de Latinoamérica, con Solana como infraestructura y Expo/React Native como candidato a stack móvil. Seeker es un canal importante, pero la experiencia no debe depender exclusivamente de que el usuario ya tenga una wallet cripto.

La inspiración es el enfoque Consumer DeFi de productos como Vaquita: transformar una acción compleja en una experiencia comprensible (ahorrar, definir un objetivo, depositar o retirar). Pollar también sirve como referencia de posicionamiento: comunicar pagos y beneficios, no vender detalles de blockchain como si fueran el producto.

### 2.1 Objetivos de experiencia

- Registro mediante un método familiar: Google, correo o passkey, según la arquitectura seleccionada.
- Acceso a fondos sin frases semilla obligatorias en el recorrido habitual; con recuperación y salida independiente adecuadas al modelo.
- Ingreso y retiro mediante métodos locales cuando estén disponibles.
- Operaciones sin necesidad de comprar SOL previamente, si el patrocinio está disponible.
- Presentación de saldo, objetivos, actividad, costos, rendimiento y riesgos en términos claros.
- Compatibilidad con usuarios de Seeker y wallets existentes sin crear una wallet nueva de forma innecesaria.
- Posibilidad futura de autorizar reglas financieras revocables: aportes periódicos, límites de gasto, estrategias de rendimiento y pagos recurrentes.

### 2.2 Restricciones y decisiones no tomadas

No se ha cerrado el protocolo de rendimiento, el proveedor de RPC, la infraestructura backend, el mercado regulatorio definitivo ni el proveedor de llaves. Argentina es un mercado inicial de validación, no una afirmación de disponibilidad comercial o licencia. El MVP debe evitar contratos de custodia propios salvo necesidad demostrada. No se asume que todo usuario quiera usar agentes o productos de rendimiento.

## 3. El problema fundamental: quién controla las llaves

Una wallet no guarda literalmente el dinero. Los activos están registrados en Solana. La wallet administra credenciales que autorizan operaciones sobre una cuenta. La pregunta correcta es quién puede producir una autorización válida y bajo qué condiciones.

### 3.1 Separar responsabilidades

| Capa | Pregunta | Ejemplo |
|---|---|---|
| Identidad | ¿Quién inició sesión? | Email, OAuth, passkey |
| Autenticación de aplicación | ¿Puede consultar su perfil? | Sesión de backend |
| Firma | ¿Quién autoriza una transacción? | Ed25519, MPC, P-256 |
| Cuenta de activos | ¿Dónde está el saldo on-chain? | Dirección normal o PDA de smart account |
| Autorización | ¿Qué puede hacer cada autoridad? | Roles, límites, destinos, vigencia |
| Recuperación | ¿Cómo se restablece la capacidad de firmar? | Credencial de respaldo o autoridad alternativa |
| Gas | ¿Quién paga comisiones? | Kora o paymaster |
| Fiat | ¿Quién procesa transferencias locales? | Pollar y proveedores subyacentes |

Login no equivale a firma. Un token de sesión del backend no debería permitir por sí solo retirar todos los fondos. Una passkey utilizada para login tampoco es necesariamente la passkey que firma operaciones financieras. Un proveedor puede autenticar al usuario sin controlar la cuenta donde están sus activos.

### 3.2 Cuenta convencional frente a smart account

En una cuenta convencional de Solana, la autoridad habitual es una clave Ed25519. Puede estar administrada por el dispositivo, un servicio MPC u otro sistema. Si se cambia esa clave, puede ser necesario trasladar fondos a una nueva dirección y migrar posiciones DeFi.

Una smart account suele separar dirección de activos y autoridades mediante un programa on-chain. Una PDA no tiene una clave privada Ed25519 que pueda exportarse: el programa autoriza sus operaciones según las reglas implementadas. Si permite rotar autoridades, la cuenta puede conservar su dirección mientras se cambian las credenciales.

Esto no significa que sea más segura automáticamente. El programa, su autoridad de actualización, sus permisos, el estado de recuperación y la compatibilidad con otros protocolos introducen riesgos adicionales. La posibilidad de conservar la dirección depende del diseño concreto de la cuenta y de la posición DeFi.

### 3.3 Dónde se guarda cada elemento

| Elemento | Ubicación prevista | Qué no debe ocurrir |
|---|---|---|
| Llave de wallet externa | Wallet externa / hardware compatible | Copiarla al backend |
| Credencial passkey | Gestor de credenciales del SO; puede sincronizarse según configuración | Registrar la clave privada en nuestra BD |
| Partes MPC | Dispositivo, proveedor y/o mecanismos de respaldo según producto | Reunirlas en nuestra infraestructura de forma ordinaria |
| Configuración de smart account | Estado on-chain | Tratar una copia local como autoridad real |
| Session key delegada | Entorno aislado, con permisos y rotación definidos | Dar acceso total a una IA o a un worker |
| Sesiones de app | Almacenamiento seguro del cliente y backend | Confundir sesión con consentimiento financiero |
| Clave del fee payer | Infraestructura aislada del patrocinador | Reutilizarla como autoridad de fondos del usuario |
| Metadatos | Base de datos propia | Guardar secretos, OTP o material de recuperación en logs |

Expo SecureStore puede ser útil para tokens y metadatos sensibles del cliente, pero no sustituye un sistema de firma, MPC o seguridad de hardware. No se debe improvisar almacenamiento de claves de alto valor en AsyncStorage, preferencias, archivos de texto ni tablas de PostgreSQL.

### 3.4 Autocustodia y control efectivo

La etiqueta comercial «non-custodial» no basta. Para cada modalidad preguntar: ¿puede la empresa mover el dinero sin el usuario?, ¿puede el proveedor bloquear indefinidamente la firma?, ¿se puede recuperar de manera independiente?, ¿existe una llave exportable o una autoridad alternativa?, ¿puede un administrador cambiar las reglas de la cuenta?, ¿qué ocurre si el servicio o la empresa desaparecen?

Un esquema 2-de-2 puede impedir que un participante firme solo y, al mismo tiempo, bloquear el acceso si el otro participante no coopera. Seguridad contra robo y disponibilidad de fondos son objetivos distintos. En cuentas programables, la ruta de salida no consiste necesariamente en exportar una clave privada de la PDA: puede consistir en conservar una autoridad válida y utilizar una herramienta independiente para retirar o rotar permisos.

## 4. Modelos de custodia y opciones de arquitectura

### 4.1 Opción A: wallet embebida

El usuario inicia sesión con email, Google o un método compatible; el proveedor crea una wallet y resuelve parte de la gestión criptográfica y recuperación. La aplicación presenta una experiencia financiera familiar. Ejemplos: Privy, Para y ciertas modalidades de Pollar.

**Ventajas:** menor tiempo de desarrollo, SDKs existentes, flujos de autenticación, soporte, menos responsabilidad criptográfica directa y buena experiencia para principiantes.

**Desventajas:** dependencia del proveedor, límites comerciales, potencial indisponibilidad, necesidad de comprobar exportación/recuperación y posibilidad de migrar activos si se cambia el tipo de cuenta.

Es una opción razonable para validar un MVP. No implica necesariamente custodia unilateral del proveedor: depende de la arquitectura y configuración. Tampoco garantiza autocustodia por defecto.

### 4.2 Opción B: smart account con passkeys

El usuario autoriza mediante passkey; un programa on-chain verifica autorización y controla la cuenta. Swig, LazorKit y Squads son candidatos con diseños diferentes. Kora puede encargarse del gas si la integración lo admite.

**Ventajas:** reglas programables, rotación de autoridades cuando está soportada, potencial de reducir dependencia de un firmante concreto, automatización granular y capacidad de construir experiencias de autorización diferenciadas.

**Desventajas:** compatibilidad de protocolos DeFi, riesgo de programas on-chain, recuperación más compleja, dependencias de portal/RP ID, seguridad del relayer y mayor costo de ingeniería.

Una estimación original situaba el costo en USD 200–1.200 al mes para 5.000 usuarios. No se cuenta con un modelo de uso o tarifas suficientes para confirmar esa cifra; no debe usarse como presupuesto aprobado.

### 4.3 Opción C: arquitectura híbrida

Combinar una wallet embebida o passkey con una smart account, dejando Pollar para fiat y un paymaster para gas. Permite que una misma cuenta programable tenga varias autoridades autorizadas, si el programa lo admite y se configura correctamente.

Ejemplo conceptual: Para administra la credencial principal, Swig aplica las reglas de la cuenta y Pollar entrega/recibe fondos mediante las rutas fiat aprobadas. El usuario también podría añadir una autoridad de respaldo o una wallet de Seeker. La recuperación no se improvisa después de perder el acceso: la autoridad de respaldo debe configurarse y verificarse previamente.

La arquitectura híbrida no significa incorporar todos los proveedores al MVP. Significa mantener separadas sus responsabilidades y elegir una configuración coherente.

## 5. Privy y Para: wallets embebidas

### 5.1 Para

[Para](https://www.getpara.com/) es una infraestructura de wallets embebidas que, según la investigación previa, utiliza MPC 2-de-2 y ofrece mecanismos de recuperación y respaldo. MPC permite generar firmas de forma distribuida sin que todos los participantes tengan necesariamente la clave privada completa en memoria.

La distribución exacta de partes, la exportación, las políticas de recuperación, las variantes de wallet y la disponibilidad de métodos de autenticación deben verificarse para la configuración real del producto. No asumir que todos los SDK o modalidades usan las mismas garantías.

**Por qué interesa:** rapidez de implementación, experiencia consumer, compatibilidad móvil reportada, costos iniciales accesibles y una integración documentada con Swig. Puede ser la autoridad principal de una smart account en lugar de la dirección donde se depositan directamente todos los activos.

**Qué comprobar:** SDK Expo y native dependencies, recuperación en otro teléfono, exportación o ruta de salida, independencia de login, revocación de sesiones, webhooks, disponibilidad, costos y capacidad de firmar transacciones complejas de Solana.

### 5.2 Privy

[Privy](https://www.privy.io/) proporciona autenticación y wallets embebidas. La investigación previa reportó una arquitectura con secret sharing y entornos de ejecución confiables (TEE). Secret sharing divide material secreto en partes; un TEE aísla operaciones sensibles dentro de un entorno de ejecución protegido. No debe confundirse automáticamente con MPC 2-de-2.

**Por qué interesa:** ecosistema de integraciones, experiencia de onboarding, configuración de wallets y alternativas de autenticación. Puede ser útil como referencia de UX incluso si no se selecciona.

**Qué comprobar:** modelo exacto de firma y recuperación de la wallet elegida, autoridad de servidor, configuración de políticas, exportación, compatibilidad de SDK con Expo, límites de firmas y volumen de transacciones, costos de automatización y soporte.

### 5.3 Precios publicados en la investigación anterior

| Usuarios activos mensuales | Privy (USD/mes) | Para (USD/mes) |
|---:|---:|---:|
| 100 | 0 | 0 |
| 500 | 299 | 0 |
| 1.000 | 299 | 0 |
| 2.500 | 499 | 200 |
| 5.000 | 499 | 350 (supuesto de sobreconsumo) |

Supuestos previos: Privy gratuito hasta 499 MAU; USD 299 hasta 2.499; USD 499 hasta 9.999. Se reportó que superar 50.000 firmas al mes podía introducir un cargo base adicional de USD 2.000 y costos por uso. Para gratuito hasta 1.200 MAU; plan de USD 200 hasta 2.500 y sobreconsumo de USD 0,06 por MAU adicional, sin cargo por firma ni volumen en el plan descrito. La proyección de Para a 5.000 presupone que se permite permanecer en Starter con sobreconsumo: 200 + 2.500 × 0,06 = 350 USD. Verificar condiciones contractuales y definición de MAU, no asumirlo como precio garantizado.

Estas cifras excluyen RPC, gas, creación de cuentas, soporte, procesamiento fiat, impuestos y desarrollo. La estimación original de USD 110–410 con 500 usuarios y hasta USD 3.600 con 5.000 no es necesariamente aplicable a todos los planes. Por eso no construiría una smart wallet exclusivamente para ahorrar la factura del proveedor durante la fase de MVP.

Fuentes para revalidar: [Privy](https://www.privy.io/), [Para](https://www.getpara.com/). Consultar las páginas actuales de precios y documentación oficial.

## 6. Swig: cuentas inteligentes y permisos programables

### 6.1 Qué es y por qué interesa

[Swig](https://onswig.com/) es infraestructura de smart accounts de Solana desarrollada por Anagram. Separa la cuenta de las autoridades que pueden controlarla. Su propuesta principal no es simplemente ocultar una wallet, sino permitir definir permisos y roles para utilizar dinero de manera programable.

Esta capacidad encaja con el proyecto si evoluciona hacia ahorro automático, estrategias financieras, pagos recurrentes y agentes con límites definidos por el usuario. En una aplicación que solo muestra saldo y permite depósitos manuales, las ventajas pueden no justificar la complejidad adicional.

### 6.2 Stack reportado

| Componente | Tecnología / característica previamente reportada |
|---|---|
| Programa on-chain | Rust |
| Estado | PDAs, roles y acciones |
| SDK cliente | TypeScript |
| Otros SDK | Rust, Python (validar alcance de cada SDK) |
| Autoridades | Ed25519, secp256r1/P-256, secp256k1 |
| Autenticación | Swig IDP |
| Autorización | Roles y acciones on-chain |
| Delegación | Session keys y subcuentas, según versión |
| Patrocinio | Paymaster |
| Licencia del programa | AGPL-3.0, según repositorio previamente consultado |

Repositorios: [swig-wallet](https://github.com/anagrambuild/swig-wallet), [swig-ts](https://github.com/anagrambuild/swig-ts). El programa, estado, instrucciones e interfaces se organizan en módulos separados. Un agente debe inspeccionar manifests, lockfiles, releases, IDLs o interfaces, ejemplos y commits antes de implementar. Fijar versiones y revisar las obligaciones de licencia aplicables al uso, modificaciones y distribución; no asumir que todas las partes del ecosistema tienen la misma licencia.

### 6.3 Swig IDP

La investigación identificó un SDK de identidad para Expo/React Native:

```bash
npm install @swig-wallet/expo-idp-sdk
```

La documentación previa describía OAuth, email OTP y SMS OTP, con una sesión asociada a wallet, rol y método de autenticación. También mencionaba pruebas de conocimiento cero y enclaves seguros. Estos últimos detalles necesitan comprobarse contra el diseño actual y los servicios reales.

Documentación: [Swig IDP](https://build.onswig.com/idp-sdk). El nombre del paquete se conserva de la respuesta anterior: verificar su existencia, versión, APIs, requisitos de build y licencia en el momento de ejecutar el POC.

Swig IDP podría reemplazar parte de la función que inicialmente atribuíamos a Para/Privy. Pero «login con Google» no demuestra una ruta de recuperación independiente. Hay que determinar quién emite la prueba de identidad, quién puede autorizar transacciones, cómo se rotan autoridades y si una cuenta sigue operativa si el IDP deja de estar disponible.

### 6.4 Swig + Para: firma y cuenta separadas

La investigación anterior encontró una integración documentada entre Para y Swig: [anuncio e integración](https://blog.onswig.com/unlock-new-developer-superpowers-on-solana-with-para-swig/).

```mermaid
flowchart TD
    U[Usuario] --> A[Para: credencial de firma MPC]
    A --> S[Swig Smart Account: fondos y políticas]
    R[Autoridad de recuperación independiente] --> S
    W[Wallet externa / Seeker, si se autoriza] --> S
    D[Autoridad delegada limitada] --> S
    S --> P[Protocolos DeFi y pagos on-chain]
```

La integración reportada no prueba que todas las combinaciones de versiones Expo, firma MPC, roles, recuperación y CPI funcionen. El POC debe confirmar una implementación específica. Si Para deja de operar, una autoridad alternativa previamente configurada puede permitir recuperar la capacidad de operar, sujeto al diseño de Swig. No basta con tener una interfaz de abstracción en TypeScript.

### 6.5 Capacidades de producto

| Caso de uso | Patrón técnico propuesto | Condición de seguridad |
|---|---|---|
| Ahorro semanal | Worker inicia un aporte autorizado | Límite acumulado, activo y destino verificados |
| Agente financiero | Autoridad con rol limitado | No puede escalar privilegios ni transferir libremente |
| Bolsillos | Subcuentas o contabilidad de objetivos | Distinguir segregación on-chain y separación visual |
| Suscripciones | Pagos a destinos autorizados | Límite temporal y revocación efectiva |
| Rebalanceo | Operaciones hacia protocolos aprobados | Control de slippage, activos y destino de posiciones |
| Protección del saldo | Reglas de autorización | Probar bypass por instrucciones indirectas |

Estas son ideas de producto basadas en las capacidades documentadas, no funciones listas para instalar. Una cuenta on-chain no ejecuta por sí sola una tarea cada lunes; necesita un ejecutor externo.

### 6.6 Ecosistema y referencias

La respuesta previa identificó Para, Glider, Breeze, Rekt y Anchorage Digital/Porto como referencias de uso o integración en el ecosistema. Glider resulta especialmente interesante por automatización de portafolios y subcuentas; Breeze por abstracción del rendimiento. La profundidad y estado de cada integración deben verificarse individualmente en [Built on Swig](https://built.onswig.com/) y las publicaciones de los respectivos proyectos. No usar estos nombres como prueba de que un flujo específico de nuestra app está soportado.

### 6.7 Seguridad, auditoría y madurez

El repositorio había listado una auditoría de Accretion de 2025 y una evaluación de Halborn de agosto de 2026. No se han inspeccionado aquí los informes ni su alcance. Verificar el commit auditado, hallazgos y remediaciones, programa mainnet, hash del binario y autoridad de actualización. Revisar permisos efectivos, interacciones CPI, session keys y capacidades de administración. La auditoría de un programa no cubre automáticamente nuestra integración, backend, UI o política de recuperación.

### 6.8 Preguntas abiertas de Swig

- ¿Cuál es el programa mainnet recomendado y el SDK compatible en este momento?
- ¿Qué roles permiten transferir, administrar autoridades, delegar, crear subcuentas y ejecutar instrucciones arbitrarias?
- ¿Pueden los permisos limitar gasto acumulado por activo y período, además del programa invocado?
- ¿Qué ocurre si una CPI genera un efecto indirecto no contemplado por el rol?
- ¿Cómo se revoca una session key y qué ocurre con transacciones ya firmadas o pendientes?
- ¿Cómo funciona la salida independiente del IDP, paymaster y frontend?
- ¿Qué costos reales genera crear una cuenta, añadir autoridades y realizar operaciones?
- ¿Qué cobertura y proveedores tienen las funciones de ramp, swap y yield del SDK alojado reportado anteriormente?

**Recursos:** [documentación](https://build.onswig.com/), [dashboard](https://dashboard.onswig.com/), [ecosistema](https://built.onswig.com/), [programa](https://github.com/anagrambuild/swig-wallet), [TypeScript SDK](https://github.com/anagrambuild/swig-ts).

## 7. LazorKit: wallets controladas por passkeys

### 7.1 Qué es

[LazorKit](https://www.lazorkit.com/) busca proporcionar wallets de Solana que el usuario pueda crear y operar mediante passkeys. Su enfoque es eliminar frases semilla, instalación previa de wallets y necesidad de SOL para comisiones, cuando el patrocinio está configurado.

Una passkey WebAuthn normalmente usa criptografía P-256 (secp256r1). No es una llave Ed25519 convencional de Solana. El programa correspondiente verifica la autorización y ejecuta acciones conforme a su lógica. La huella o el rostro desbloquean la credencial local; no se transmiten como la clave privada ni prueban por sí mismos que exista una recuperación independiente.

### 7.2 Stack reportado

| Componente | Tecnología |
|---|---|
| Programa | Rust; Pinocchio reportado en V2 |
| Autenticación | WebAuthn |
| Credencial | Passkey P-256 |
| Cuenta | PDA de configuración y PDA de activos según arquitectura |
| SDK web | `@lazorkit/wallet` |
| SDK móvil | `@lazorkit/wallet-mobile-adapter` |
| SDK legado | `@lazorkit/sdk-legacy` |
| Delegación | Session keys Ed25519, según versión |
| Gas | Paymaster compatible |
| Portal | Autenticación basada en navegador/portal |

Fuentes: [monorepo](https://github.com/lazor-kit/lazor-kit), [programa V2](https://github.com/lazor-kit/program-v2), [documentación](https://docs.lazorkit.com/).

La distinción de PDAs es importante: la dirección que contiene configuración no necesariamente es la que recibe activos. Enviar dinero a una dirección incorrecta puede producir fondos inaccesibles. Verificar derivación y dirección de recepción mediante SDK y estado on-chain.

### 7.3 Versiones: condición bloqueante

En la investigación anterior, la documentación de octubre de 2026 describía V1 en mainnet, V2 en devnet y mejoras de autoridades y políticas en V2 pendientes de lanzamiento en mainnet. La documentación consultada después recomendaba nuevamente V1 y SDKs concretos. No se confirmó el despliegue efectivo de V2 en producción.

Por tanto, no asignar características de V2 a V1. No seleccionar una versión de producción basándose en el roadmap. Consultar [redes y versiones](https://docs.lazorkit.com/networks), releases y programa on-chain; asociar cada requisito con una versión desplegada y auditada.

### 7.4 Expo y React Native

Comandos que recomendaba la documentación en la investigación previa, para el recorrido V1:

```bash
npm install @lazorkit/wallet-mobile-adapter@2.4.0
npm install @lazorkit/sdk-legacy@0.3.2
```

No se han ejecutado. Antes de instalarlos, comprobar si siguen siendo compatibles con las versiones de Expo, React Native, Android y el programa elegido. La integración móvil utiliza un portal abierto mediante navegador del sistema según la documentación previa. Probar app links/deep links, cancelación, retorno desde background, múltiples sesiones, recuperación y dispositivos sin biometría.

### 7.5 RP ID, dependencia y recuperación

WebAuthn vincula credenciales a un relying party ID. Una passkey creada para el dominio de un proveedor no puede utilizarse automáticamente desde un dominio independiente. LazorKit reportaba que las credenciales existentes necesitan acceder al portal asociado a su creación.

Preguntas para decidir: ¿podemos usar un dominio propio desde el primer día?, ¿qué requisitos existen para hospedar el portal?, ¿quién opera servicios auxiliares?, ¿se puede añadir una autoridad de recuperación independiente?, ¿qué sucede si cambia el dominio, desaparece el portal o el usuario pierde su gestor de credenciales?

La sincronización de passkeys por Google o Apple puede facilitar el cambio de dispositivo, pero no garantiza acceso en caso de pérdida simultánea del teléfono y la cuenta del ecosistema. Deben existir pruebas reales de recuperación.

### 7.6 Costos, riesgos y valoración

Además de gas, creación de cuentas y rent, la investigación reportó comisiones de protocolo. La documentación histórica de V2 mencionaba un máximo on-chain de 0,01 SOL para una comisión: es un límite reportado, no una tarifa efectiva ni una cotización de mainnet. No se obtuvo un presupuesto confiable a 5.000 MAU.

LazorKit es candidato de alto interés para experimentar con onboarding biométrico. Para un producto centrado en automatización financiera priorizaría Swig mientras no se aclare la situación de versiones, autoridades, portal y recuperación. Si LazorKit cumple los requisitos con menor complejidad y un mejor flujo móvil, esa prioridad debe revisarse.

**Recursos:** [SDK móvil](https://docs.lazorkit.com/react-native-sdk), [protocolo](https://docs.lazorkit.com/protocol), [redes](https://docs.lazorkit.com/networks), [repositorio de auditorías de Accretion](https://github.com/accretion-xyz/audit-reports). Verificar que el informe encontrado corresponda a la versión seleccionada.

## 8. Pollar: infraestructura de pagos para LATAM

### 8.1 Qué resuelve

[Pollar](https://www.pollar.xyz/) busca simplificar el desarrollo de productos financieros en América Latina mediante un SDK que reúne identidad, wallets, métodos de pago locales, conversiones, rutas fiat y operaciones blockchain. La diferencia con Swig o LazorKit es que su valor principal para el proyecto es el puente hacia la economía real. Una excelente wallet no sirve para un público masivo si ingresar o retirar dinero es demasiado difícil.

Pollar también presenta modalidades de wallet y autenticación. Por ello puede considerarse tanto como proveedor de ramps separado como solución integral para un MVP, sujeto a las pruebas de custodia y recuperación.

### 8.2 Estado y adopción reportados

| Indicador | Cifra reportada previamente |
|---|---:|
| Desarrolladores | 367 |
| Aplicaciones creadas | 998 |
| Aplicaciones en producción | 41 |
| Wallets | 6.826 |
| Descargas npm en 12 meses | 82.787 |

Fuente: [estadísticas públicas de Pollar](https://stats.pollar.xyz/), cifras citadas en la investigación anterior con fecha de referencia 28/11/2026. Son datos autodeclarados, no métricas auditadas. No equivalen a usuarios activos, clientes que pagan, volumen transaccionado ni fiabilidad del servicio. No se han vuelto a comprobar en esta consolidación.

### 8.3 Cobertura geográfica

| País | Método reportado | Estado anterior |
|---|---|---|
| Argentina | Transferencia bancaria | Disponible |
| Brasil | Pix | Disponible |
| Bolivia | QR bancario | Disponible |
| Perú | No confirmado | En integración |
| Chile | No confirmado | En integración |
| México | No confirmado | En integración |

No inferir disponibilidad de off-ramp, pago de cualquier QR interoperable, transferencias a cualquier CBU/CVU o entrega directa a una PDA a partir de la disponibilidad de cobros. Cada dirección de flujo (fiat → cripto y cripto → fiat), moneda, red, activo, país, método y tipo de destinatario debe validarse individualmente. El proveedor puede aplicar KYC, límites, horarios, requisitos de titularidad y restricciones geográficas.

### 8.4 Stack y patrones de arquitectura reportados

| Capa | Tecnología / integración |
|---|---|
| SDK core | `@pollar/core` |
| Componentes web | `@pollar/react` |
| Lenguaje | TypeScript |
| Redes | Stellar y Solana |
| Autenticación | OAuth, email OTP, wallets |
| Sesiones | DPoP (RFC 9449) |
| Almacenamiento móvil | Adaptador Expo SecureStore / Keychain |
| Criptografía móvil | NobleKeyManager |
| Wallets cofirmadas | Turnkey, según modalidad |
| Swaps Solana | Jupiter y Titan |
| Swaps Stellar | SDEX, Soroswap, Aquarius |
| Yield documentado | DeFindex y Blend (Stellar) |
| Ramp | API de rutas, cotizaciones y órdenes |
| KYC | Proveedores integrados |
| Herramientas para agentes | MCP Server reportado |

El patrón de adaptadores para almacenamiento, gestión de claves y firma es útil como referencia para nuestra propia arquitectura. La lista no prueba que todos los componentes estén disponibles para todas las redes, plataformas o planes. En particular, el yield documentado para Stellar no demuestra soporte de rendimiento DeFi en Solana.

### 8.5 Modelos de wallet y custodia

| Modalidad reportada | Preguntas de control |
|---|---|
| Wallet gestionada por Pollar | ¿Quién puede firmar y bloquear retiros? ¿Cómo se exporta o migra? |
| Wallet cofirmada | ¿Qué dos autoridades participan? ¿Existe salida si una deja de cooperar? |
| Self-custody | ¿Dónde vive la credencial? ¿Qué significa recuperación y exportación en este modo? |
| Wallet externa | ¿Qué métodos del SDK admiten el firmante externo? ¿Admiten una PDA y no solo una clave convencional? |

La investigación anterior identificó mecanismos de recuperación, inscripción de dispositivos, exportación y migración desde modalidades custodiales hacia Turnkey. No se debe llamar MPC a cualquier cofirma 2-de-2: pueden ser dos claves independientes o políticas de firma diferentes de un protocolo MPC. Verificar el diseño exacto en cada red; las garantías no deben extrapolarse de Stellar a Solana sin evidencia.

El soporte para wallets externas mediante Wallet Standard se describió como preview en algunas versiones. Esta es una condición de riesgo para Swig + Pollar o LazorKit + Pollar. Verificar que el SDK permita usar la cuenta externa para todos los pasos relevantes, no solo mostrar su dirección.

### 8.6 Expo y React Native

Ejemplo de inicialización conservado de la respuesta previa. Es ilustrativo, no código ejecutado ni garantizado para una versión determinada:

```typescript
import 'react-native-get-random-values';
import { PollarClient } from '@pollar/core';
import { createSecureStoreAdapter } from '@pollar/core/adapters/expo';

const storage = await createSecureStoreAdapter();
const client = new PollarClient({
  apiKey: 'pk_...', // Solo una clave expresamente publicable.
  storage,
});
```

Antes de implementar: consultar la versión npm, exports, ejemplos Expo y documentación. Verificar requisitos de polyfills, build nativo, SecureStore, deep links y autenticación. Mantener claves privadas de API y credenciales de integración exclusivamente en backend. No asumir que los componentes de `@pollar/react` funcionan en React Native; para el móvil, priorizar el SDK core y componentes propios.

### 8.7 API de ramp y firma personalizada

| Método reportado | Propósito |
|---|---|
| `getRampRoutes()` | Consultar rutas de conversión disponibles |
| `quoteRamp()` | Obtener una cotización |
| `createRampOrder()` | Crear una orden |
| `getRampOrder()` | Consultar estado |
| `pollRampOrder()` | Consultar progreso |
| `signRampLeg()` | Autorizar un paso de la orden |
| `registerRampSigningHandler()` | Incorporar un manejador de firma personalizado |

Las rutas pueden incluir un proveedor fiat, conversiones, swaps y bridges. El último método es de especial interés para integrar una smart account. No demuestra por sí mismo interoperabilidad con Swig o LazorKit. Debe confirmarse si el API permite una PDA como cuenta de destino/origen, quién es propietario de la cuenta intermedia, quién firma cada leg y qué sucede si una operación queda parcial.

### 8.8 Flujo propuesto de depósito fiat

```mermaid
sequenceDiagram
    actor U as Usuario
    participant A as App Expo
    participant B as Backend
    participant P as Pollar / proveedor fiat
    participant S as Solana
    U->>A: Agregar dinero en ARS
    A->>B: Solicitar rutas y cotización
    B->>P: Cotizar moneda, activo, red y destino
    P-->>B: Cotización, comisiones, vencimiento
    B-->>A: Importe final y condiciones
    U->>A: Confirmar operación
    A->>B: Crear orden idempotente
    B->>P: Crear orden con destinatario validado
    P-->>A: Instrucciones de pago / KYC, según API
    U->>P: Completar transferencia
    P->>S: Liquidación de la ruta, si soportada
    P-->>B: Estado de orden, webhook o consulta
    B->>S: Verificar activo, destino y monto recibido
    B-->>A: Estado conciliado de ingreso
```

Diagrama objetivo, no una descripción confirmada de un flujo existente. La entrega a una smart account es el supuesto crítico. Si el proveedor solo puede entregar a una wallet intermedia, evaluar explícitamente si ese diseño añade custodia, comisiones, dependencia y riesgo de transferencia. No ocultar esa ruta al usuario.

### 8.9 Retiro fiat y conciliación

El retiro es tan importante como el ingreso. Debe verificarse si la ruta Solana USDC → ARS existe, si permite origen smart account, qué identidad bancaria exige y cómo responde a fallos. Si hay posiciones DeFi, primero se redimen a un saldo disponible. La pantalla debe mostrar monto de salida, moneda local estimada, spread/comisiones, vigencia de cotización y estado de orden. No marcar «completado» basándose exclusivamente en un webhook ni en una firma presentada: conciliar los eventos on-chain con el estado fiat y distinguir los fondos pendientes de los disponibles.

Estados internos sugeridos (no nombres del API de Pollar): `QUOTED`, `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED`. Mapear estos estados a la semántica real del proveedor, incluyendo transiciones y eventos duplicados o fuera de orden.

### 8.10 Modelo comercial

Pollar anunciaba un modelo de créditos por uso, SDK gratuito, ausencia de suscripción mensual obligatoria y posibilidad de verificación del desarrollador como persona sin sociedad constituida inicialmente, con límites que podrían aumentar. Esto puede ser útil para una hackathon, pero no implica autorización regulatoria para ofrecer cualquier producto financiero al público.

No se obtuvo un costo efectivo por crédito ni un costo integral ARS → USDC → ARS. Solicitar cotizaciones reales, condiciones de producción, volumen, KYC, impuestos, spread, proveedor subyacente, soporte, SLAs y costo de reembolsos. Un producto con microaportes recurrentes puede ser sensible a costos fijos pequeños.

### 8.11 Marketing y UX: qué copiar como patrón, no como diseño

Pollar vende la eliminación de dificultades para construir productos financieros. En lugar de comunicar primero blockchain, tokens y wallets, destaca pagos locales, integración rápida y una experiencia conocida. Este enfoque B2B puede inspirar la comunicación B2C del proyecto:

| Concepto técnico | Lenguaje de producto propuesto |
|---|---|
| On-ramp | Agregar dinero |
| Off-ramp | Retirar a mi cuenta bancaria |
| Smart account | Mi cuenta y sus permisos |
| Session key | Autorización de ahorro automático |
| Transaction fee | Comisión de la operación |
| Yield | Rendimiento variable |
| Revocation | Pausar o cancelar autorización |

La simplificación del vocabulario no debe esconder que se utilizan stablecoins y protocolos DeFi, que los rendimientos son variables, ni los costos y riesgos asociados. No presentar USDC como un depósito bancario en dólares con cobertura o garantía que no exista.

### 8.12 Recursos

- [Sitio oficial](https://www.pollar.xyz/)
- [SDK y repositorio](https://github.com/pollar-xyz/pollar)
- [Documentación en GitHub](https://github.com/pollar-xyz/pollar-docs)
- [@pollar/core en npm](https://www.npmjs.com/package/@pollar/core)
- [@pollar/react en npm](https://www.npmjs.com/package/@pollar/react)
- [Dashboard](https://dashboard.pollar.xyz/)
- [Estadísticas](https://stats.pollar.xyz/)

## 9. Squads, Seed Vault, MWA y Kora

### 9.1 Squads Smart Account

[Squads Smart Account](https://github.com/Squads-Protocol/smart-account-program) fue identificado en la respuesta original como una opción de infraestructura de cuentas inteligentes. Es relevante por la experiencia del ecosistema Squads en seguridad y autorización on-chain. No debe confundirse automáticamente el programa de smart accounts con cada producto multisig o SDK de Squads.

Evaluar soporte de passkeys, rotación de autoridades, permisos delegados, firma móvil, CPI, rent, compatibilidad DeFi, auditorías y autoridad de actualización de la versión concreta. Puede ser una alternativa sólida, aunque la investigación previa consideró que requeriría más trabajo de UX consumer. Mantenerlo como candidato si las capacidades de Swig o LazorKit no pasan criterios de seguridad o compatibilidad.

### 9.2 Seed Vault + Seeker Connect + Mobile Wallet Adapter

Seed Vault es una infraestructura de seguridad de Solana Mobile para el manejo de llaves en dispositivos compatibles. La app no necesita extraer la llave de Seed Vault: puede solicitar firma a través de una wallet compatible con Mobile Wallet Adapter (MWA). No asumir que toda wallet instalada usa Seed Vault ni que todas las variantes de Android/iOS tienen las mismas integraciones.

Para un usuario que ya utiliza Seeker, ofrecer conexión con su wallet existente reduce fricción y evita cuentas duplicadas. Si elegimos Swig, evaluar si esa wallet puede ser una autoridad de la smart account. En ese caso, explicar que los activos pueden residir en una dirección programable distinta de la dirección de su wallet externa. Si la app usa una cuenta convencional, el usuario puede mantener la dirección existente.

El flujo debe gestionar autorización, rechazo, desconexión, reautorización, cambio de cuenta y wallet no instalada. La UI debe mostrar claramente qué cuenta está activa; no fusionar saldos de una embedded wallet y una wallet externa sin indicar procedencia. Probar en un Seeker físico antes de publicar.

Recursos: [Seeker Connect](https://github.com/solana-mobile/seeker-connect), [documentación Solana Mobile](https://docs.solanamobile.com/).

### 9.3 Kora: patrocinio de comisiones

Kora pertenece a una capa independiente. Su función es facilitar el fee sponsorship o el pago de comisiones según la configuración, no guardar fondos de usuarios. Puede utilizarse con wallets convencionales o smart accounts si el tipo de transacción y los requisitos de firma están soportados.

La aplicación debe decidir quién paga fees, qué operaciones se patrocinan, cuánto cuesta por usuario, cómo se limita el abuso y qué ocurre si el servicio de patrocinio se interrumpe. El fee payer no debe ser una autoridad de gasto de los fondos del usuario por el mero hecho de pagar gas.

Política recomendada: validar instrucciones y programas, mints, cuentas, fee payer, límites de compute, prioridad, tamaño de transacción, riesgo de creación masiva de cuentas, rate limit y presupuesto global. Simular antes de firmar cuando corresponda. Rechazar transacciones arbitrarias y no utilizar una simple allowlist de programa como garantía completa de seguridad. Separar secretos y presupuestos del patrocinador de cualquier autoridad financiera.

Comparar Kora con Swig Paymaster y el paymaster recomendado por LazorKit. Mantener una ruta alternativa de ejecución o recuperación que no dependa exclusivamente del patrocinador.

Recursos: [repositorio Kora](https://github.com/solana-foundation/kora), [Solana](https://solana.com/). Confirmar documentación y requisitos actuales antes de integrar.

## 10. Comparación y arquitecturas candidatas

### 10.1 Matriz técnica

| Criterio | Para / Privy | Swig | LazorKit | Pollar | Seed Vault / MWA |
|---|---|---|---|---|---|
| Login familiar | Principal fortaleza | IDP reportado | Passkey como núcleo | OAuth/OTP reportados | Autorización wallet existente |
| Firma | Según proveedor | Múltiples tipos de autoridad | P-256 + programa | Según modalidad | Wallet externa |
| Cuenta programable | No necesariamente | Sí | Sí | No es su foco principal | No por sí solo |
| Roles y políticas | Según producto | Amplios, verificar acciones | Dependientes de versión | No confirmados on-chain | Depende de cuenta adicional |
| Fiat LATAM | No es su función principal | SDK financiero por validar | No directamente | Principal fortaleza | No directamente |
| Móvil | SDK a probar | Expo IDP reportado | SDK Expo | Core/adaptador Expo | Android/Seeker prioritario |
| Recuperación | Proveedor + opciones de respaldo | Diseñar autoridades | Portal/RP ID + autoridad alternativa | Según modalidad | Según wallet/hardware |
| Riesgo dominante | Dependencia y configuración | Programa, roles, recuperación | Versión, portal, recuperación | Custodia, rutas y proveedores fiat | Pérdida/cambio de dispositivo |

### 10.2 Cinco combinaciones a comparar

| ID | Arquitectura | Ventaja | Riesgo / condición | Prioridad |
|---|---|---|---|---|
| A | Pollar integral | Menos integraciones si cubre login, wallet y fiat | Concentración de dependencia; custodia y recuperación | POC rápido de referencia |
| B | Para + Pollar + Kora | MVP con wallet convencional y capas separadas | Integración fiat externa; migración futura de cuenta | Alternativa de bajo esfuerzo |
| C | Swig IDP + Swig + Pollar | Cuenta programable y autenticación integrada | IDP, recuperación y PDA con ramp no probados | Primera hipótesis a investigar |
| D | Para + Swig + Pollar | Integración de firma MPC y smart account documentada | Mayor número de servicios y configuración | Alternativa prioritaria a C |
| E | LazorKit + Pollar | UX biométrica | Versión de producción, RP ID, ruta de salida y ramp | POC experimental |

Kora o el paymaster seleccionado puede añadirse a las combinaciones según compatibilidad. Seeker/MWA puede ser una entrada adicional y no tiene por qué convertirse en una wallet distinta dentro de cada arquitectura.

### 10.3 Matriz de decisión ponderada (heurística)

Las puntuaciones de 1 a 5 son apreciaciones preliminares de las respuestas anteriores, no benchmarks. Pesos: velocidad MVP 20%, UX consumer 20%, automatización 25%, independencia 15%, escalabilidad 10%, madurez verificable 10%. Resultado = suma ponderada × 2 para una escala de 0 a 10.

| Arquitectura | Velocidad | UX | Automatización | Independencia | Escala | Madurez | Total /10 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A. Pollar integral | 5 | 4 | 2 | 2 | 4 | 3 | 6,60 |
| B. Para + Pollar | 5 | 5 | 2 | 2 | 4 | 4 | 7,20 |
| C. Swig IDP + Pollar | 3 | 4 | 5 | 4 | 4 | 3 | 7,90 |
| D. Para + Swig + Pollar | 3 | 5 | 5 | 3 | 3 | 4 | 8,00 |
| E. LazorKit + Pollar | 4 | 5 | 4 | 3 | 4 | 2 | 7,70 |

D obtiene una ventaja marginal bajo estos pesos; C se propone como primera exploración por su potencial de simplificación si el IDP funciona correctamente. No convertir una diferencia subjetiva de décimas en una decisión. Seguridad, recuperación independiente, viabilidad regulatoria, disponibilidad de ramps y compatibilidad DeFi son criterios eliminatorios, no meros puntos ponderables. Una solución que no puede garantizar una salida razonable no debe ganar por ofrecer una UX más atractiva.

### 10.4 Árbol de decisión

```mermaid
flowchart TD
    A[POC de autenticación y recuperación] --> B{Swig IDP cumple requisitos?}
    B -->|Sí| C[Swig IDP + Swig]
    B -->|No| D[Probar Para como autoridad de Swig]
    C --> E{Pollar y DeFi compatibles con smart account?}
    D --> E
    E -->|Sí| F[Evaluar costos y amenazas; decidir smart account]
    E -->|No| G[Evaluar wallet convencional + Pollar]
    G --> H{Recuperación y ramps completos?}
    H -->|Sí| I[MVP convencional con ruta de migración documentada]
    H -->|No| J[Revisar proveedor o reducir alcance]
    F --> K{Seguridad y revisión aprobadas?}
    K -->|Sí| L[MVP limitado]
    K -->|No| J
```

LazorKit se evalúa en paralelo como POC de passkeys, sin asumir que V2 es apta para producción. Pollar integral se utiliza como referencia de menor complejidad, no como fallback automático si no se cumplen requisitos de custodia.

## 11. Arquitectura técnica de referencia

### 11.1 Vista de alto nivel

```mermaid
flowchart TD
    U[Usuario convencional o Seeker] --> M[App Expo / React Native]
    M --> ID[Adaptador de identidad]
    M --> W[Wallet abstraction layer]
    ID --> IDP[Swig IDP / Para / Pollar]
    W --> S[Autoridad de firma: MPC / passkey / MWA]
    S --> SA[Smart account Swig o cuenta convencional]
    M --> API[Backend API]
    API --> DB[(PostgreSQL: metadatos y órdenes)]
    API --> R[Ramp adapter]
    R --> P[Pollar]
    API --> T[Motor de transacciones]
    T --> G[Fee sponsor: Kora / paymaster]
    T --> RPC[RPC e indexación Solana]
    SA --> SOL[Solana / USDC / DeFi]
    P --> SOL
    G --> SOL
    RPC --> SOL
    API --> Q[Workers / scheduler]
    Q --> POL[Motor determinista de políticas]
    POL --> T
```

Propuesta, no descripción de servicios existentes. No todas las capas tienen que desplegarse desde el primer día. Un MVP puede empezar con la API, el adaptador de wallet, ramp, conciliación y operaciones manuales, reservando el scheduler y las autoridades delegadas para una fase posterior.

### 11.2 Adaptadores independientes del proveedor

La capa de abstracción de wallet no debe esconder las diferencias que afectan seguridad. Debe exponer capacidades, tipo de cuenta y requisitos de firma en lugar de prometer una API idéntica para todas las wallets. Un P-256 smart account, una wallet Ed25519 y una PDA no son intercambiables simplemente por implementar un `signTransaction()` común.

Interfaces conceptuales TypeScript (pseudocódigo de diseño; no son APIs de los SDK):

```typescript
type Address = string;
type AccountKind = 'ed25519' | 'smart-account';
type Capability =
  | 'sign-transaction'
  | 'rotate-authority'
  | 'delegate-policy'
  | 'revoke-authority'
  | 'independent-recovery';

interface WalletAccount {
  id: string;
  network: 'solana';
  kind: AccountKind;
  assetAddress: Address;
  authorityAddress?: Address;
  capabilities: Capability[];
}

interface WalletAdapter {
  getAccount(): Promise<WalletAccount>;
  prepareAuthorization(intent: FinancialIntent): Promise<AuthorizationRequest>;
  authorize(request: AuthorizationRequest): Promise<AuthorizedExecution>;
  getRecoveryOptions(): Promise<RecoveryOption[]>;
}

interface RampAdapter {
  getRoutes(input: RampRouteRequest): Promise<RampRoute[]>;
  quote(input: RampQuoteRequest): Promise<RampQuote>;
  createOrder(input: RampOrderRequest, idempotencyKey: string): Promise<RampOrder>;
  getOrder(id: string): Promise<RampOrder>;
}
```

Los tipos auxiliares no se definen aquí porque el objetivo es orientar el diseño, no entregar una librería compilable. `prepareAuthorization` debe preparar el mecanismo específico del proveedor y `authorize` no debe confundir aprobación de la UI con autorización criptográfica. El backend debe validar nuevamente la operación, y la cuenta on-chain debe imponer restricciones efectivas cuando exista delegación.

### 11.3 Motor de transacciones

La intención de usuario (ahorrar 10 USDC) debe convertirse en instrucciones concretas mediante un constructor determinista. Pasos sugeridos: validar estado de cuenta y saldo, resolver mint y protocolo, cotizar costos y slippage cuando corresponda, construir instrucciones, verificar destinos y permisos, simular, presentar resumen, obtener autorización, solicitar patrocinio si procede, enviar y conciliar el resultado final.

Controlar transacciones versionadas, address lookup tables, límites de tamaño y compute, vencimiento de blockhash, firmas múltiples, reintentos e idempotencia. No reutilizar automáticamente una autorización para otra operación con monto o destinatario distinto. La UI no debe marcar éxito hasta que la cadena y los sistemas externos indiquen un resultado coherente con el nivel de confirmación elegido.

### 11.4 Backend, base de datos e infraestructura

Stack candidato: TypeScript, PostgreSQL, una cola persistente y workers. No se ha decidido framework (Fastify, NestJS, Hono u otros), proveedor de hosting ni RPC. Comparar según madurez del equipo, facilidad de pruebas, operación y costos. Helius es un candidato de RPC, no una decisión cerrada.

Modelo de datos inicial:

| Entidad | Campos conceptuales | Fuente de verdad |
|---|---|---|
| users | id, estado, métodos de identidad, timestamps | Backend / IDP |
| wallet_accounts | usuario, red, tipo, dirección de activos, proveedor | On-chain + vínculo de identidad validado |
| authorities | cuenta, identificador público, rol, estado | Programa on-chain |
| financial_intents | tipo, activo, importe atómico, destino, estado | Backend; resultado on-chain |
| ramp_orders | proveedor, ruta, cotización, IDs, estado, vencimiento | Proveedor + conciliación |
| transaction_records | firma, slot, resultado, monto, fees | Solana |
| savings_goals | nombre, meta, cuenta asociada, estrategia | Backend o subcuenta según diseño |
| automation_policies | versión, límites, vigencia, referencia on-chain | Política on-chain + copia de UI |
| execution_jobs | política, vencimiento, estado, intentos | Worker/cola |
| audit_events | actor, acción, referencia, timestamp | Logs de auditoría |

Los importes monetarios deben representarse en unidades atómicas enteras o tipos decimales precisos, no en floats JavaScript. Mantener identificadores de mint, decimales y moneda explícitos. Las bases de datos e indexadores pueden mantener proyecciones de saldo, pero no deben convertirse en una contabilidad de fondos independiente sin conciliación. No almacenar material de firma de usuarios en tablas ordinarias.

### 11.5 Organización del repositorio propuesta

```text
apps/
  mobile/                  # Expo / React Native
  api/                     # Backend HTTP
  worker/                  # Conciliación y automatización
packages/
  domain/                  # Tipos financieros, reglas e invariantes
  wallet-adapters/         # Swig, Para, LazorKit, MWA (solo los elegidos)
  ramp-adapters/           # Pollar y contrato común
  solana/                  # Construcción y validación de instrucciones
  policy-engine/           # Validación determinista de automatizaciones
  ui/                      # Componentes y tokens de diseño
  config/                  # Configuración no secreta y validación de entorno
  testing/                 # Fixtures y utilidades
research/
  evidence/                # Fuentes y versiones revisadas
  pocs/                    # Experimentos aislados
  adrs/                    # Decisiones y alternativas
```

Es una sugerencia para el agente. Ajustar al tamaño del equipo y evitar un monorepo excesivamente complejo si el MVP es pequeño. Las POCs pueden vivir fuera del código de producción para reducir dependencia de experimentos descartados.

## 12. UX/UI: una fintech que abstrae Web3

### 12.1 Principios

La experiencia debe ser financiera antes que criptográfica. El usuario necesita saber qué hace con su dinero, qué riesgos asume y cómo puede recuperarlo; no necesita aprender el significado de PDA, CPI o blockhash para realizar un aporte. La marca no debe vender blockchain como sustituto de una propuesta de valor real.

Referencias de producto: Vaquita para objetivos de ahorro y presentación consumer; Pollar para lenguaje de pagos locales; LazorKit para onboarding con passkeys; Swig para autorizaciones programables. Estos patrones son referencias, no una orden de copiar la marca o la interfaz de los proyectos.

### 12.2 Journey de onboarding

| Paso | Pantalla | Complejidad abstraída | Información que no debe ocultarse |
|---|---|---|---|
| 1 | Bienvenida y beneficio | Elección de red | Naturaleza financiera del producto |
| 2 | Crear cuenta / conectar Seeker | SDK, wallet, autoridad | Método de acceso y consentimiento |
| 3 | Configurar seguridad | Creación de credenciales | Opciones de recuperación |
| 4 | Inicio con saldo | Token accounts y RPC | Activo real y saldo disponible |
| 5 | Agregar dinero | Ramp, cotización y transacción | Comisiones, tipo de cambio, límites y KYC |
| 6 | Crear objetivo | Registro o subcuenta | Si se mueve dinero realmente |
| 7 | Ahorrar / invertir | Programa DeFi | Riesgo, rendimiento variable y liquidez |
| 8 | Automatizar (opcional) | Roles y claves delegadas | Monto, frecuencia, destino, vigencia, revocación |
| 9 | Retirar | Redención + off-ramp | Monto final y tiempos sujetos a proveedor |
| 10 | Recuperar acceso | Rotación y recuperación | Quién puede intervenir y condiciones |

### 12.3 Pantallas sugeridas

**Inicio.** Saldo total con denominación clara, saldo disponible, valor en moneda de referencia, rendimientos efectivamente obtenidos, botones Agregar dinero y Retirar, objetivos y actividad reciente. Diferenciar valor en USDC de una cuenta bancaria denominada en USD. Mostrar equivalencia en ARS con fuente/fecha de cotización si se usa.

**Objetivos.** Nombre, monto objetivo, progreso, fecha opcional, saldo asociado, estrategia seleccionada. Evitar confundir una etiqueta de contabilidad de la app con segregación de fondos on-chain. Permitir transferencias manuales y explicar cuándo se invierte realmente el dinero.

**Agregar dinero.** Selección de método, monto, cotización y vencimiento, importe neto esperado, instrucciones fiat, seguimiento del estado. Si la orden falla o expira, explicar el siguiente paso, no pedir que el usuario repita el pago sin conciliación.

**Retirar.** Seleccionar destino, validar titularidad si corresponde, redimir posiciones cuando sea necesario, mostrar comisiones, liquidez y monto estimado. Confirmación explícita. Progreso y comprobante accesible.

**Seguridad.** Método de acceso, dispositivos/autoridades, recuperación, permisos delegados, revocación, exportación o acceso independiente según modelo. No mostrar una falsa opción de exportar la clave privada de una PDA.

**Actividad.** Operaciones agrupadas en términos financieros; estado, moneda, fees, monto y comprobante. Mostrar identificadores técnicos y explorador como detalle avanzado opcional.

### 12.4 Concepto de interfaz (wireframe textual)

```text
┌─────────────────────────────────┐
│ Tu dinero                     ◉ │
│ 1.245,80 USDC                   │
│ Equivalencia estimada en USD    │
│ Rendimiento acumulado +12,40    │
│                                 │
│ [ Agregar dinero ] [ Retirar ]  │
│                                 │
│ Tus objetivos                   │
│ Mi próximo viaje                │
│ 450 / 1.000 USDC  ████░░░░ 45%  │
│                                 │
│ Ahorro automático               │
│ 10 USDC por semana              │
│ [ Configurar permisos ]         │
│                                 │
│ Inicio  Objetivos  Actividad    │
└─────────────────────────────────┘
```

Concepto ilustrativo. Los montos no son datos reales ni promesas. No se ha elegido paleta, tipografía, marca o mascota en este documento. El agente de diseño puede explorar identidad visual después de decidir la propuesta de valor y validar los recorridos.

### 12.5 Experiencia para Seeker

Ofrecer un camino específico de conexión con wallet existente, sin imponer una nueva embedded wallet. Probar el número de pantallas y aprobaciones, qué aplicación muestra las firmas, retorno desde MWA, acceso mediante biometría y cambio de cuenta. Si para usar objetivos programables es necesario crear una smart account, explicar por qué y mostrar claramente dónde se depositan fondos. No prometer una firma silenciosa si las políticas de la wallet o del programa requieren aprobación.

### 12.6 Posicionamiento y marketing inicial

Hipótesis de mensaje B2C: «Ahorrá en dólares digitales y organizá tus objetivos desde una sola aplicación». Debe explicarse que se utilizan stablecoins y que el producto no es un depósito bancario tradicional. Si el concepto final es pagos o automatización, adaptar la propuesta principal a esa necesidad.

El beneficio diferencial no es «tenemos Swig», sino que el usuario puede definir reglas de ahorro y conservar control sobre ellas. El beneficio de Pollar es evitar pasos intermedios para ingresar o retirar dinero. El beneficio de passkeys es una autorización familiar. El agente debe validar mensajes mediante entrevistas, pruebas de onboarding y métricas de conversión, sin inventar demanda, CAC ni retención.

## 13. Agentes financieros y automatización

### 13.1 Separación entre razonamiento y ejecución

La IA nunca debe recibir la llave principal ni una autorización que permita transferir cualquier cantidad a cualquier destino. El modelo puede interpretar preferencias y sugerir acciones; un motor determinista debe convertir las acciones en operaciones permitidas, y las restricciones más importantes deben imponerse en la cuenta on-chain o en otra capa de autorización independiente del modelo.

Un prompt que diga «no gastes más de 10 USDC» no es una política financiera. Una allowlist de herramientas tampoco basta si alguna herramienta acepta instrucciones arbitrarias o permite cambiar destinatarios. Los límites deben verificarse con transacciones adversariales, incluidos efectos indirectos y concurrencia.

```mermaid
flowchart TD
    U[Usuario define objetivo y consentimiento] --> UI[Resumen legible de permisos]
    UI --> A[Autorización on-chain]
    A --> SW[Smart account con rol limitado]
    L[Agente propone acción] --> V[Validador determinista]
    J[Scheduler inicia ejecución] --> V
    V --> T[Constructor de transacción]
    T --> K[Firma delegada aislada]
    K --> SW
    SW --> D[Protocolo o destino autorizado]
    SW --> H[Historial, alertas y revocación]
    U --> H
```

### 13.2 Ejemplo de política conceptual

```json
{
  "policyVersion": 1,
  "purpose": "weekly-savings",
  "asset": "USDC",
  "network": "solana",
  "maxAmountPerPeriodAtomic": "10000000",
  "period": "weekly",
  "validForDays": 90,
  "allowedDestinations": ["VERIFIED_DESTINATION_PLACEHOLDER"],
  "allowedProtocols": ["VERIFIED_PROGRAM_PLACEHOLDER"],
  "allowArbitraryTransfers": false,
  "allowAuthorityManagement": false,
  "allowSelfPrivilegeEscalation": false,
  "allowRebalance": false,
  "requiresUserApprovalForChanges": true
}
```

Ejemplo de producto para un activo con seis decimales: 10 USDC = 10.000.000 unidades atómicas. No es un esquema de Swig ni una política desplegable. Confirmar mint, decimales, programas y acciones permitidas. La frecuencia debe definir inicio/fin de período, zona horaria y tratamiento de reintentos. Si Swig no puede imponer exactamente estas condiciones, reducir permisos o no activar automatización autónoma hasta contar con un diseño verificado.

### 13.3 Casos de uso por fase

| Fase | Función | Autorización |
|---|---|---|
| MVP | Sugerir cuánto ahorrar | Ninguna ejecución automática |
| MVP+ | Crear aportes manuales con resumen | Firma del usuario por operación |
| Fase 2 | Aporte periódico desde saldo USDC | Rol limitado y revocable, si soportado |
| Fase 3 | Rebalanceo entre estrategias autorizadas | Política más compleja; límites de pérdida/slippage y activos |
| Fase 4 | Asistente financiero personal | Herramientas restringidas, consentimiento y revisión regulatoria |

No asumir que una autorización sobre saldo USDC permite debitar una cuenta bancaria. Los depósitos fiat recurrentes requerirían permisos y mecanismos específicos del proveedor bancario, con consentimiento independiente.

### 13.4 Scheduler y ejecución

El worker evalúa vencimientos, saldo y estado de política. Una ejecución debe ser idempotente por usuario, política y período. Antes de enviar, comprobar que no se haya revocado la autoridad, que la estrategia siga habilitada y que el saldo esté disponible. Ante timeout, consultar cadena y reconciliar antes de reintentar. Controlar concurrencia para evitar duplicar aportes. Emitir un evento visible y conservar evidencia de la operación. Permitir pausar fácilmente; distinguir pausa del scheduler y revocación on-chain efectiva.

## 14. Seguridad, recuperación y modelo de amenazas

### 14.1 Requisitos no negociables

1. La empresa y su backend no deben tener una autoridad unilateral e ilimitada sobre los fondos del usuario.
2. La recuperación debe probarse antes de aceptar fondos reales y no depender exclusivamente de nuestra propia app.
3. Las llaves principales no se registran en bases de datos, logs, herramientas de analítica ni prompts de IA.
4. Toda autoridad delegada tiene alcance mínimo, vigencia, revocación y trazabilidad.
5. Las dependencias, programas y versiones críticas se fijan, verifican y revisan.
6. La experiencia no oculta naturaleza de los activos, riesgo de protocolo, costos, condiciones de retiro y posibles dependencias.

### 14.2 Amenazas y controles

| Amenaza | Impacto | Control propuesto / verificación |
|---|---|---|
| Pérdida del teléfono | Usuario pierde acceso | Recuperación en otro dispositivo y credencial alternativa |
| Pérdida de Google/email | Login no disponible o secuestrado | Autoridad financiera separada; mecanismos de respaldo |
| Proveedor de firma caído | Fondos temporalmente bloqueados | Ruta de salida independiente probada |
| Desaparición de nuestra app | Usuario sin interfaz | Instrucciones de salida y herramienta independiente |
| Portal/RP ID inaccesible | Passkey inutilizable | Dominio propio o autoridad alternativa, según soporte |
| Backend comprometido | Órdenes fraudulentas o robo de sesiones | Sin llave principal; validación de firmas y límites on-chain |
| Session key robada | Gasto dentro o fuera de política | Mínimos privilegios, aislamiento, revocación y límites acumulados |
| Prompt injection al agente | Intención financiera manipulada | Motor determinista, herramientas acotadas, confirmaciones |
| CPI no prevista | Bypass de límites | Pruebas adversariales, restricciones de instrucciones y destinos |
| Upgrade malicioso del programa | Reglas de custodia alteradas | Revisar autoridad de actualización, gobernanza y salida |
| Error de smart account | Fondos bloqueados o perdidos | Auditoría de versión, POC, despliegue gradual y límites |
| Fee sponsorship abusado | Pérdidas operativas | Validación, cuotas, presupuestos y claves separadas |
| Webhook falsificado | Saldo incorrecto | Autenticidad, idempotencia, conciliación con cadena y proveedor |
| Ramp incompleto | Dinero pendiente o pérdida de confianza | Máquina de estados, soporte y procedimientos de reembolso |
| Token mint incorrecto | Activo falso o equivocación | Lista verificada de mints, red y decimales |
| Caída de RPC | Estado erróneo y operaciones duplicadas | Reconciliación, reintentos controlados y fallback |
| Pérdida de paridad de stablecoin | Pérdida económica | Divulgación, evaluación de activo y estrategia de contingencia |
| Insolvencia/exploit de DeFi | Pérdida de valor o retiro imposible | Selección de protocolos, límites de exposición y transparencia |

### 14.3 Recuperación: escenarios de prueba

La recuperación no es simplemente iniciar sesión de nuevo. Definir la diferencia entre recuperar perfil, recuperar capacidad de firmar, rotar autoridades, retirar fondos y reestablecer automatizaciones. Una operación de recuperación puede necesitar mayor nivel de autenticación y notificaciones al usuario; evitar mecanismos que otorguen al soporte humano capacidad unilateral de gasto.

| Escenario | Resultado exigido antes de producción |
|---|---|
| Teléfono nuevo, cuenta Google accesible | Acceso restaurado sin duplicar cuenta por error |
| Teléfono perdido, Google/email inaccesible | Ruta alternativa previamente inscrita o política clara de limitación |
| Proveedor de firma inaccesible | Ruta de salida independiente o rechazo de arquitectura para el requisito definido |
| Backend propio apagado | Usuario puede identificar su cuenta y operar con herramienta independiente |
| Autoridad de respaldo comprometida | Mecanismo de rotación/revocación verificable |
| Session key comprometida | Revocación efectiva y exposición limitada |
| Paymaster no disponible | Camino alternativo de operación o salida sin custodia adicional |

Si no se puede garantizar recuperación para ciertos escenarios, informar de esa limitación antes de depositar dinero. No prometer recuperación universal: también existe el riesgo de pérdida simultánea de todas las credenciales válidas.

### 14.4 Auditoría y cumplimiento

Antes de producción revisar informes de auditoría, commits, versiones de programa y autoridades de actualización. Revisar también el código de integración, configuración de roles, endpoints, flujos fiat, deep links y manejo de sesiones. La auditoría del proveedor no sustituye una revisión de la app.

El uso de servicios de pago externos no elimina obligaciones legales. Obtener evaluación profesional sobre custodia, servicios de pago, KYC/AML, protección al consumidor, tratamiento de datos, marketing de rendimientos y reglas de distribución en el mercado objetivo. No inferir que operar con una cuenta de desarrollador equivale a habilitación comercial. Revisar requisitos de Solana Mobile dApp Store y, si se distribuye fuera de ella, de Google Play y App Store.

## 15. Costos y sostenibilidad

### 15.1 Modelo integral

El costo de wallet es solo una parte de los costos. Modelar por separado: suscripciones y MAU, firmas, transacciones, cuenta/rent, comisiones de protocolo, RPC, paymaster, prioridad, ramps y spread, KYC, backend, soporte, seguridad, auditoría, fraude y reembolsos.

```text
Costo mensual total =
  costo de identidad y wallet
+ costo de smart accounts / protocolo
+ comisiones patrocinadas
+ RPC e indexación
+ infraestructura backend y observabilidad
+ costos de ramp, swaps y proveedores fiat asumidos por la app
+ KYC, soporte y operación
+ amortización de ingeniería y revisiones de seguridad
```

El rent de cuentas no siempre es un gasto irreversible: depende de la capacidad de cerrar cuentas y recuperar el saldo reservado. Separar costo consumido, capital inmovilizado y costos facturados por proveedor.

### 15.2 Escenarios para cotizar

| Escenario | MAU | Operaciones on-chain/MAU/mes (supuesto) | Operaciones/mes |
|---|---:|---:|---:|
| Piloto | 100 | 8 | 800 |
| MVP | 500 | 10 | 5.000 |
| Crecimiento | 5.000 | 10 | 50.000 |
| Automatización intensiva | 5.000 | 30 | 150.000 |

Estos son supuestos ilustrativos, no actividad proyectada validada. Una operación de producto puede generar varias transacciones y firmas. El número de firmas no debe equipararse al número de aportes. Bajo un supuesto de una firma por operación, el escenario de crecimiento alcanzaría 50.000 firmas; con firmas adicionales o automatización podría superar el umbral comercial previamente reportado para Privy. Consultar la definición de firma facturable.

### 15.3 Información a solicitar a proveedores

| Proveedor | Solicitud |
|---|---|
| Para / Privy | Plan MAU, definición de usuario activo, firma facturable, recuperación, costos de sobreconsumo |
| Swig | Costo IDP, paymaster, creación de cuenta, cambios de rol, operación y soporte |
| LazorKit | Tarifas efectivas V1/V2, rent, portal, paymaster y recuperación |
| Pollar | Costos por crédito, ARS ↔ USDC, KYC, spread, mínimos y reembolsos |
| RPC | Límites por método, webhooks/indexación, disponibilidad y sobreconsumo |
| Kora | Operación gestionada o propia, fees, gasto del fee payer y límites |

La comparación debe calcular el costo de una operación financiera completa y su incidencia en un aporte pequeño. Un ahorro de USD 149 al mes en un proveedor de wallet puede ser irrelevante frente a semanas de ingeniería, auditoría o spreads fiat desfavorables. No asignar un presupuesto preciso a Swig, LazorKit ni Pollar sin datos verificables.

## 16. POCs y criterios de aceptación

Las POCs deben ejecutarse en devnet/sandbox cuando sea posible. Las rutas fiat reales pueden no tener equivalencia completa en sandbox. Si se requiere una prueba de dinero real, usar cantidades pequeñas autorizadas, cuentas de prueba y cumplir requisitos del proveedor. Nunca utilizar fondos de clientes para verificar por primera vez un flujo no validado.

| ID | Prueba | Criterio de aceptación | Evidencia esperada |
|---|---|---|---|
| P01 | Swig IDP en Expo | Crear cuenta, volver a ingresar sin duplicar dirección, cerrar sesión correctamente | Versiones, grabación, dirección pública, logs sanitizados |
| P02 | Para en Expo | Firma Solana, recuperación en otro dispositivo, ruta de salida | SDK/versión, firma de test, procedimiento |
| P03 | Swig + Para | Autorizar operación desde smart account con firmante MPC | Firma on-chain y configuración de roles |
| P04 | Swig + passkey | Inscribir, rotar y revocar autoridad según capacidades | Antes/después del estado on-chain |
| P05 | Pollar + cuenta convencional | Cotizar depósito y retiro en Argentina; completar si ruta disponible | IDs de órdenes sanitizados, cotizaciones y conciliación |
| P06 | Pollar + smart account | Recibir activo correcto y retirar desde la PDA de activos | Destino, firmante, instrucciones y transacciones |
| P07 | Swig + DeFi | Depositar y retirar en un protocolo de Solana elegido | Mints, cuentas de posición, instrucciones y balance |
| P08 | Permisos delegados | Operación permitida funciona; exceder límites, cambiar autoridad y destino no autorizado fallan | Tests positivos y negativos |
| P09 | Recuperación independiente | Operar o recuperar con nuestra app apagada y pérdida simulada de acceso primario | Runbook reproducible |
| P10 | Gas sponsorship | Usuario sin SOL puede completar flujo permitido; abuso rechazado | Costos medidos, logs y límites |
| P11 | Seeker / MWA | Conectar wallet, firmar, cancelar, regresar, cambiar cuenta | Prueba en dispositivo físico |
| P12 | LazorKit Expo | Crear wallet con versión confirmada, firmar, recuperar, verificar portal y cuenta de activos | Versión, RP ID y evidencia de red |
| P13 | Programa y auditoría | Vincular versión desplegada con código y auditoría; identificar upgrade authority | Commit, informe, program ID y evidencia de verificación |
| P14 | Fallos y conciliación | Eventos duplicados, timeout, orden vencida, reintento y saldo correcto | Tests y trazabilidad |
| P15 | UX de consumidor | Usuarios comprenden saldo, permisos, costos, riesgos y recuperación | Observaciones, tasas de éxito y problemas de prueba |

### 16.1 Orden recomendado y dependencias

```mermaid
flowchart LR
    A[Inventario de versiones y requisitos] --> B[Auth + wallet Expo]
    A --> C[Pollar: rutas y condiciones]
    A --> D[Programas y auditorías]
    B --> E[Recuperación]
    B --> F[Smart account + DeFi]
    C --> G[Pollar + smart account]
    F --> G
    F --> H[Permisos y gas]
    D --> H
    E --> I[ADR de arquitectura]
    G --> I
    H --> I
    I --> J[MVP limitado]
```

El riesgo de fiat y recuperación debe atacarse pronto; no invertir semanas en una interfaz compleja antes de comprobar que el usuario puede ingresar y retirar. Seeker y LazorKit pueden evaluarse en paralelo si se dispone de dispositivo y tiempo. No es necesario completar todos los candidatos si uno falla un requisito eliminatorio bien documentado.

### 16.2 Plantilla de resultado POC

```yaml
id: P06
status: not_run
hypothesis: Pollar permite una orden hacia una smart account de Solana
provider_versions: []
network: pending
source_links: []
acceptance_criteria: []
observed_result: null
transaction_references: []
measured_costs: null
limitations: []
security_findings: []
next_decision: pending
```

La plantilla obliga a distinguir hipótesis y resultado. No marcar una prueba como completada basándose únicamente en documentación, una captura de marketing o la compilación del SDK. No incluir datos personales, secretos ni OTP en la evidencia.

## 17. Plan de implementación y ADRs

### 17.1 Fases propuestas

| Fase | Entregable | Condición de avance |
|---|---|---|
| 0. Investigación aplicada | Fuentes, versiones, términos, cobertura, criterios de custodia | Entender riesgos y dependencias |
| 1. POCs | Login, recuperación, ramp, firma, cuenta, DeFi y Seeker | Superar pruebas eliminatorias |
| 2. ADR y arquitectura | Stack seleccionado, diagrama, modelo de amenazas y costos | Revisar hallazgos y decisiones |
| 3. MVP manual | Onboarding, saldo, depósito, objetivo, rendimiento si viable, retiro | Conciliación, seguridad y UX correctas |
| 4. Piloto limitado | Soporte, observabilidad, límites, revisión y feedback | Métricas y riesgos aceptables |
| 5. Automatización | Roles limitados, worker, revocación y permisos | Tests adversariales y revisión independiente |
| 6. Escalamiento | Optimizar costos, redundancia y distribución | Demanda validada y cumplimiento |

No se propone una fecha de lanzamiento porque faltan resultados y capacidad del equipo. La secuencia evita construir una fintech autónoma antes de validar el recorrido financiero básico.

### 17.2 ADRs que debe escribir el agente

| ADR | Pregunta | Estado inicial |
|---|---|---|
| ADR-001 | ¿Wallet convencional, smart account o híbrida? | Propuesto |
| ADR-002 | ¿Qué IDP y mecanismo de firma principal? | Propuesto |
| ADR-003 | ¿Cómo se recupera una cuenta independientemente? | Bloqueante |
| ADR-004 | ¿Qué ruta fiat y modalidad Pollar? | Bloqueante |
| ADR-005 | ¿Cómo integrar Seeker/MWA y cuentas externas? | Propuesto |
| ADR-006 | ¿Qué paymaster y política de patrocinio? | Propuesto |
| ADR-007 | ¿Qué protocolo DeFi y activos se admiten? | Pendiente |
| ADR-008 | ¿Qué permisos pueden recibir automatizaciones? | Pendiente |
| ADR-009 | ¿Qué backend, RPC, almacenamiento y observabilidad? | Propuesto |
| ADR-010 | ¿Qué obligaciones regulatorias y canales de distribución aplican? | Bloqueante para producción |

Plantilla: contexto, problema, criterios no negociables, alternativas, fuentes y versiones, POCs, decisión, consecuencias positivas/negativas, riesgos residuales, plan de reversión/migración y fecha de revisión. Mantener decisiones rechazadas con su justificación; un agente futuro no debería repetir el mismo experimento sin nueva evidencia.

### 17.3 Métricas de éxito

Medir tasa de registro completado, tiempo hasta primera operación exitosa, éxito de depósitos y retiros, fallos de firma, recuperación exitosa, tasa de órdenes conciliadas, latencia observada, costo por operación completa, comprensión de permisos, retención y recurrencia de aportes. Definir objetivos cuantitativos después de obtener una línea base. No usar descargas npm o métricas de otros proveedores como estimación de adopción de nuestro producto.

## 18. Instrucciones para el agente desarrollador

### 18.1 Contexto autocontenido para iniciar el proyecto

El producto es una fintech Consumer DeFi para LATAM, mobile-first, sobre Solana. La aplicación debe funcionar en Expo/React Native y considerar Solana Mobile Seeker como canal de distribución. El usuario final puede no tener conocimientos cripto. La meta es simplificar pagos y ahorro, con posibilidad de objetivos, rendimiento y reglas financieras automatizadas. La propuesta no está cerrada a una marca ni a un protocolo de rendimiento.

La investigación previa identificó Swig, LazorKit, Pollar, Para, Privy, Squads, Seed Vault/MWA y Kora. La arquitectura que merece prioridad es Swig IDP + Swig Smart Account + Pollar; Para + Swig + Pollar es alternativa documentada para separar firma de cuenta programable. Para + Pollar + Kora es alternativa de menor complejidad para el MVP. Pollar integral debe probarse si cubre custodia, recuperación y ramps con menor esfuerzo. LazorKit se evalúa por su experiencia passkey-native, sin asumir que V2 esté disponible en mainnet.

La principal incertidumbre es quién controla los fondos y cómo se recupera acceso si desaparece nuestra empresa o un proveedor. La segunda es si Pollar permite depósitos y retiros fiat desde/hacia smart accounts de Solana, especialmente en Argentina. La tercera es si los protocolos DeFi elegidos admiten las cuentas PDA y su modelo de firma. Resolver esas preguntas antes de consolidar el stack.

### 18.2 Mandato de trabajo

- No tomar las recomendaciones de este documento como requisitos ya aprobados ni sus cifras como precios vigentes.
- Consultar primero fuentes primarias actuales: repositorios, releases, manifests, documentación, condiciones y auditorías.
- Registrar commit, SDK, red, program ID, fecha de consulta y evidencia para cada capacidad relevante.
- Construir POCs aisladas y reproducibles; no introducir todos los SDK en la app final de forma preventiva.
- Separar identidad, cuenta de activos, autoridad de firma, recuperación, delegación, ramp, fee sponsorship y ejecución.
- Mantener el control del usuario como criterio eliminatorio; no almacenar llaves principales en backend ni otorgar a la IA autoridad ilimitada.
- Tratar integración Para–Swig como documentada previamente pero no probada aquí; tratar Pollar–smart account como hipótesis.
- No crear custodia ni criptografía propia sin necesidad demostrada y revisión experta.
- Diseñar una UX financiera sin esconder naturaleza de activos, riesgos, costos y permisos.
- Seleccionar el stack mediante ADRs con resultados observados y plan de salida/migración.

### 18.3 Prioridad de investigación

| Tecnología | Prioridad cualitativa previa | Razón |
|---|---:|---|
| Swig | 9,2/10 | Cuenta programable y automatización futura |
| Pollar | 9,0/10 | Entrada/salida de dinero y métodos locales |
| Para | 8,5/10 | Firma y autenticación para reducir ingeniería |
| Kora | 8,3/10 | Patrocinio desacoplado |
| LazorKit | 7,5/10 | UX biométrica; dudas de versión y recuperación |

Son prioridades subjetivas de exploración, no garantías de seguridad, madurez ni puntuaciones de pruebas. Privy, Squads y MWA/Seed Vault siguen siendo opciones o componentes relevantes. Si los requisitos de automatización no resultan centrales, reconsiderar esta priorización y favorecer simplicidad.

## 19. Fuentes, evidencia y preguntas abiertas

### 19.1 Inventario de fuentes primarias para revalidación

| Proyecto | Fuente | Qué verificar |
|---|---|---|
| Para | [getpara.com](https://www.getpara.com/) | MPC, autenticación, recuperación, exportación, Expo, precios |
| Privy | [privy.io](https://www.privy.io/) | Arquitectura, políticas, precios, firma y recuperación |
| Swig | [onswig.com](https://onswig.com/) | Producto y documentación |
| Swig | [build.onswig.com](https://build.onswig.com/) | Roles, acciones, session keys, paymaster y ejemplos |
| Swig | [IDP SDK](https://build.onswig.com/idp-sdk) | Auth Expo, recuperación y sesión |
| Swig | [swig-wallet](https://github.com/anagrambuild/swig-wallet) | Rust, auditorías, releases, programa y licencia |
| Swig | [swig-ts](https://github.com/anagrambuild/swig-ts) | SDK TypeScript, manifests y ejemplos |
| Swig | [Para + Swig](https://blog.onswig.com/unlock-new-developer-superpowers-on-solana-with-para-swig/) | Integración de firma con smart account |
| Swig | [Built on Swig](https://built.onswig.com/) | Referencias de productos |
| LazorKit | [docs.lazorkit.com](https://docs.lazorkit.com/) | APIs, arquitectura y portal |
| LazorKit | [Networks](https://docs.lazorkit.com/networks) | V1/V2, mainnet/devnet |
| LazorKit | [lazor-kit](https://github.com/lazor-kit/lazor-kit) | SDKs, versiones y ejemplos |
| LazorKit | [program-v2](https://github.com/lazor-kit/program-v2) | Código y estado de V2 |
| LazorKit | [React Native SDK](https://docs.lazorkit.com/react-native-sdk) | Compatibilidad Expo y deep links |
| Auditorías | [Accretion audit reports](https://github.com/accretion-xyz/audit-reports) | Alcance, versión y hallazgos aplicables |
| Pollar | [pollar.xyz](https://www.pollar.xyz/) | Cobertura, producto, precios y modalidades |
| Pollar | [pollar](https://github.com/pollar-xyz/pollar) | SDK, custodia, adaptadores y ramp |
| Pollar | [pollar-docs](https://github.com/pollar-xyz/pollar-docs) | Métodos y ejemplos |
| Pollar | [@pollar/core](https://www.npmjs.com/package/@pollar/core) | Versiones y exports |
| Pollar | [stats.pollar.xyz](https://stats.pollar.xyz/) | Métricas autodeclaradas |
| Squads | [smart-account-program](https://github.com/Squads-Protocol/smart-account-program) | Programa, capacidades y auditorías |
| Solana Mobile | [seeker-connect](https://github.com/solana-mobile/seeker-connect) | Ejemplos Expo y MWA |
| Solana Mobile | [docs.solanamobile.com](https://docs.solanamobile.com/) | Seed Vault, MWA y distribución |
| Kora | [solana-foundation/kora](https://github.com/solana-foundation/kora) | Fee sponsorship y políticas |
| Estándar | [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449) | DPoP |
| Estándar | [WebAuthn](https://www.w3.org/TR/webauthn-2/) | Passkeys, credenciales y RP ID |

Los enlaces provienen de las respuestas anteriores o son referencias generales de consulta añadidas para el agente. No todos fueron abiertos en esta consolidación. Algunos paths o nombres pueden haber cambiado. La bibliografía sirve como punto de partida, no como certificación de vigencia.

### 19.2 Matriz de evidencia y estado

| Afirmación relevante | Evidencia disponible en este documento | Estado / acción |
|---|---|---|
| Para y Swig tienen integración documentada | Enlace a publicación previamente identificada | Revisar versión y ejecutar P03 |
| Swig ofrece IDP Expo | Nombre de paquete y documentación citados previamente | Ejecutar P01, verificar recuperación |
| Swig permite roles y delegación | Repositorios/documentación de investigación previa | Verificar acciones exactas y P08 |
| Swig dispone de auditorías | Informes listados previamente | Leer informes y verificar deployment |
| LazorKit V1 y V2 tienen diferente madurez | Documentación previa con incertidumbre de mainnet | Confirmar red y versión, P12/P13 |
| Passkeys dependen de RP ID | Estándar WebAuthn y portal reportado | Verificar ruta de salida real |
| Pollar soporta transferencias en Argentina | Cobertura reportada previamente | Obtener ruta y cotización real, P05 |
| Pollar soporta PDA Swig como destino/origen | No demostrado | Hipótesis crítica, P06 |
| Pollar tiene modalidades de custodia | SDK/documentación reportados | Verificar por red y plan |
| Para/Privy tienen precios iniciales competitivos | Tarifas de investigación previa | Cotizar y revalidar límites |
| Smart wallet es más barata a escala | No demostrado con modelo completo | Medir costos y amortización |
| Automatización es el principal diferencial | Hipótesis de producto | Entrevistas, POCs, pruebas de demanda |
| El stack final es Swig + Pollar | No decidido | ADR posterior a pruebas |

### 19.3 Preguntas prioritarias aún sin respuesta

1. ¿Qué autoridad controla realmente la cuenta de activos en cada modalidad y qué tercero puede impedir o permitir una firma?
2. ¿Puede un usuario recuperar o retirar sus fondos si desaparecen la app, el IDP o el proveedor de firma?
3. ¿Qué versiones exactas de Swig y LazorKit están desplegadas y auditadas en mainnet?
4. ¿Puede Pollar entregar USDC a una PDA de activos y aceptar un retiro desde ella, con KYC y rutas disponibles en Argentina?
5. ¿Qué costos netos y límites se aplican a un depósito y retiro pequeños y a operaciones automatizadas?
6. ¿Qué protocolo DeFi elegido permite posiciones y redenciones desde la smart account sin dependencias adicionales no previstas?
7. ¿Qué restricciones on-chain pueden expresarse y comprobarse para aportes periódicos y rebalanceos, incluyendo CPI?
8. ¿Cómo será la recuperación para usuarios sin acceso al teléfono ni a Google/Apple y qué excepciones deben explicarse?
9. ¿Cuál es la UX real en Seeker físico y qué diferencias hay con Android convencional e iOS?
10. ¿Qué requisitos legales, comerciales, de privacidad y distribución se aplican al producto final?

## Conclusión

La investigación no justifica crear un sistema criptográfico propio desde cero, ni decidir por precio solamente. La oportunidad más interesante es utilizar una cuenta programable con autoridades que el usuario controle y una infraestructura fiat que haga que la experiencia sea cotidiana. Swig ofrece una dirección prometedora para esa cuenta; Pollar para conectar LATAM con Solana; Para como mecanismo alternativo de firma; LazorKit como laboratorio de experiencia passkey-native; Seed Vault/MWA para respetar las wallets existentes de Seeker; Kora o un paymaster compatible para abstraer comisiones.

La recomendación es **investigar primero Swig + Pollar y comparar Swig IDP frente a Para como autoridad**, sin seleccionar producción hasta resolver recuperación, compatibilidad fiat/DeFi, costos y seguridad. Si esa combinación resulta demasiado compleja o no supera pruebas eliminatorias, elegir una wallet convencional bien configurada para el MVP y documentar una eventual migración. Una fintech confiable que permite al usuario recuperar y retirar su dinero es preferible a una arquitectura sofisticada cuya ruta de salida no está probada.

El próximo paso concreto es ejecutar los POCs y convertir evidencia en ADRs. Este archivo reúne el contexto necesario para que un agente desarrollador inicie ese trabajo sin depender de la conversación original.
