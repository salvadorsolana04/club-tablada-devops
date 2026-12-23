# Producto: decisiones e ideas

Lo que el equipo decidió por su cuenta, para que el usuario lo revise cuando quiera, y lo que sigue.
Las decisiones que tomó el usuario están en `CLAUDE.md`.

## Decisiones del equipo

| Fecha | Decisión | Por qué |
|---|---|---|
| 23/12/2026 | Los nombres de quién va a un entrenamiento los ven solo el cuerpo técnico y el admin; los compañeros ven la cantidad | No exponer a un chico por no ir |
| 23/12/2026 | Si un entrenamiento cambia de día, las respuestas se borran; si cambia solo la hora, quedan | «Voy el martes» no es «voy el jueves» |
| 23/12/2026 | No se pide el motivo a quien no va | Puede ser un dato de salud de un menor |
| 23/12/2026 | Un entrenamiento suspendido queda a la vista, tachado | Si desaparece, parece que nunca existió |
| 23/12/2026 | Sin fecha de nacimiento cargada, a la persona se la trata como menor | Ante la duda, se muestra menos |
| 23/12/2026 | El material de juego se agrupa por partido (primero el que viene) y lo que sirve siempre va en «Para todo el año» | El jugador busca «qué preparamos para el sábado», no una carpeta |
| 23/12/2026 | Los videos son links de YouTube o Drive, y se ven adentro de la app | No hay dónde guardar archivos grandes sin contratar un servicio. El formulario avisa que quien tenga el link lo puede ver |
| 23/12/2026 | Las simulaciones se arman en una pizarra propia, paso a paso | No depende de otra app y se ve en el celular |
| 23/12/2026 | Un link personal deja de servir si se genera otro, o si la persona pasa a ser cuerpo técnico o admin | Un link mandado a quien no era se anula generando otro |
| 23/12/2026 | A Sentry no viajan el cuerpo de los pedidos ni los clics, y en `/ingresar` está apagado | Llevaban DNI, códigos de ingreso y datos de salud de menores |
| 23/12/2026 | El botón de WhatsApp manda el link personal por WhatsApp, así que Meta lo ve | Es como se lo iban a mandar igual. Sirve una vez y vence a los 7 días |
| 23/12/2026 | Si la planilla del fixture trae un partido que ya estaba en otra fecha, avisa pero no lo mueve | Puede ser la revancha |
| 23/12/2026 | Los avisos al celular usan Web Push, el estándar de los navegadores | Sin cuenta, sin costo y sin otra clave que configurar: la firma sale de la `SECRET_KEY` |
| 23/12/2026 | Un aviso dice qué pasó y cuándo, nunca datos de una persona, y no le llega a quien publicó | Se lee con el celular bloqueado |
| 23/12/2026 | Avisan: actividades, cambios de fecha, hora o lugar, suspensiones, comunicados y material de juego. No avisan: editar un plan, cargar un resultado ni subir el fixture entero | Si avisa todo, la gente los apaga |
| 23/12/2026 | Al salir de la app o cambiar la contraseña, los avisos se apagan en ese celular | Que no le lleguen a otra persona. Vale también si la cambia un admin o si la sesión vence |
| 23/12/2026 | El aviso de un comunicado muestra su título, y el formulario pide no poner nombres ni lesiones | Sin el título, el aviso no dice nada útil |
| 23/12/2026 | La sesión se renueva sola y se corta a los 30 días sin usar la app (antes, a la hora) | Con entrar todos los días a mano, no la usa nadie |
| 23/12/2026 | La pantalla de inicio es «Hoy», con lo de las divisiones de cada uno; las noticias van abajo | Lo primero que uno quiere saber es si hoy hay y a qué hora |
| 23/12/2026 | «Se hace / Se suspendió» se puede tocar solo el mismo día, y suspender pide confirmarlo | Antes todavía puede llover, y un toque sin querer le avisa a toda la división |
| 23/12/2026 | El panel de Django no se mide en Sentry (sus errores sí se informan) | Cada pantalla mandaba el nombre o el DNI de quien mostraba |
| 23/12/2026 | A quien no tiene nombre cargado los demás lo ven como «Sin nombre» | Se veía su usuario, que es el DNI |
| 23/12/2026 | Cada jugador ve si está citado para un partido; la lista entera, solo el cuerpo técnico. No se marca titular ni suplente | A un chico que no fue citado no se lo muestra delante de todos |
| 23/12/2026 | Al citado se le avisa; a quien se saca de la lista, no | Eso se habla en persona |
| 23/12/2026 | «Compartir» manda solo rival, día, hora y lugar | Lo que sale de la app no nombra a nadie |
| 23/12/2026 | «Repetir la semana» copia días, horas, lugar y hielo, pero no los planes, las notas ni el link | El plan cambia todas las semanas, y uno viejo confunde |

## Espera una respuesta del usuario o del club

- Niveles y edades de hockey (antes de mergear la migración `0007_carga_hockey`).
- Si la M13 tiene que ver los partidos del torneo prejuvenil, cargados en la M14.
- Los DNI reales de los planteles.
- Antes de desplegar, mirar en PROD qué texto tienen `deporte` y `division` en los usuarios y los
  comunicados: la migración 0004 une «m15» con M15, pero no adivina un hockey que diga solo «Primera».
- Si en Sentry ya quedaron guardados logins o visitas al panel de PROD con el DNI, borrarlos.

## Ideas que siguen

En este orden. Si algo de la lista se hace, pasa a la tabla de decisiones.

1. **En tu calendario**: suscribirse a los partidos y entrenamientos desde el calendario del celular.
2. **El año del club**: un resumen de la temporada para imprimir.
3. **Que los entrenadores carguen su plantel**: hoy lo sube solo el admin.
4. **Fotos en los comunicados y noticias**: se pierden en cada despliegue, porque Render no guarda
   archivos. Hay que elegir dónde guardarlas.

Descartado: premios o rachas de asistencia, porque exponen al que no puede ir.
