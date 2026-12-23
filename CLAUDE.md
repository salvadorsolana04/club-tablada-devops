# Club La Tablada: cómo se trabaja acá

App web del club (rugby y hockey): cada persona entra con su usuario y ve lo suyo durante todo el
año. Django + DRF en `backend/`, React + Vite en `frontend/`. Nació como trabajo práctico y ahora
se desarrolla para presentarla al club. Las decisiones de producto y las ideas pendientes están en
`docs/producto.md`: leelo antes de proponer o empezar algo.

## Lo que ya decidió el usuario

- La división se comunica por un feed que escribe el cuerpo técnico. No es un chat.
- Un solo plantel y un solo feed por división, nunca por equipo: en rugby entrenan todos juntos y
  un jugador puede jugar en el A y en el B. No hay equipos C.
- Cada uno ve lo de sus divisiones. A todo el club, solo el admin.
- Los entrenadores cargan lo suyo, y cuanto menos tipeen, mejor (pegar o subir desde Excel).
- El DNI y el motivo de una lesión no los ven los compañeros. La altura y el peso de un menor,
  tampoco.

## Cómo se termina una tarea

1. La regla de negocio va en `reglas.py` o en `src/lib/`, con su test; las views y las pantallas
   quedan finas. Textos, comentarios y tests en castellano rioplatense.
2. Pasan los tests del back (SQLite y Postgres), los del front y los e2e, y `makemigrations --check`.
3. Se probó en el navegador, a 375 px y en escritorio, con cada rol que la usa.
4. La miraron `revisor-codigo` y `revisor-privacidad`, y lo que encontraron está corregido o
   anotado en `docs/producto.md` con el motivo.
5. Commit local, y las decisiones que se tomaron quedan en `docs/producto.md`.

## Quién decide

El equipo decide solo, sin preguntar: diseño, textos, modelo de datos, orden de las tareas y qué
idea sigue. Se toma la opción más simple que sirva y se anota.

Se le pregunta al usuario, y mientras tanto se sigue con otra cosa:

- lo que solo sabe el club (niveles de hockey, datos reales, qué se muestra de los menores);
- subir la rama, abrir un PR, mergear, o tocar QA y PROD;
- crear cuentas, usar un servicio externo nuevo o gastar plata;
- borrar datos o trabajo que no hizo el equipo.

Nunca: escribir la «Declaración de uso de IA», crear tags `vN.0.0`, ni aprobar PROD. Eso es del
usuario. Tampoco entran al repositorio nombres, DNI ni planillas reales.
