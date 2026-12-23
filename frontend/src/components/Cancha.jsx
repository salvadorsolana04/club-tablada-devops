import { nombreFicha } from '../lib/pizarra'

// Media cancha, atacando para arriba. Las fichas llegan en porcentaje; el dibujo mide 70 x 60.
const ANCHO = 70
const ALTO = 60
const RADIO = 2.5

const LINEA = { stroke: '#fff', strokeOpacity: 0.75, strokeWidth: 0.35, fill: 'none' }

function LineasRugby() {
  return (
    <g {...LINEA}>
      <path d="M0 8H70M0 30H70M0 58H70" />
      <path d="M0 13H70M0 48H70" strokeDasharray="2 2" />
      <path d="M32.2 8V3M37.8 8V3M32.2 6H37.8" strokeWidth="0.6" strokeOpacity="1" />
    </g>
  )
}

function LineasHockey() {
  return (
    <g {...LINEA}>
      <path d="M0 3H70M0 32H70M0 58H70" />
      <path d="M14 3A18.6 18.6 0 0 0 32.7 21.6H37.3A18.6 18.6 0 0 0 56 3" />
      <path d="M32.7 3V0.8H37.3V3" strokeWidth="0.6" strokeOpacity="1" />
      <circle cx="35" cy="11.2" r="0.4" fill="#fff" />
    </g>
  )
}

function Ficha({ ficha, x, y, elegida, ...eventos }) {
  const rival = ficha.startsWith('r')
  return (
    <g transform={`translate(${(x * ANCHO) / 100} ${(y * ALTO) / 100})`} {...eventos}>
      {elegida && <circle r={RADIO + 1.1} fill="none" stroke="#fde047" strokeWidth="0.7" />}
      {ficha === 'pelota' ? (
        <ellipse rx="1.9" ry="1.3" fill="#f59e0b" stroke="#451a03" strokeWidth="0.35" />
      ) : (
        <>
          <circle
            r={RADIO}
            fill={rival ? '#fff' : '#0f172a'}
            stroke={rival ? '#b91c1c' : '#fff'}
            strokeWidth="0.5"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="2.7"
            fontWeight="700"
            fill={rival ? '#b91c1c' : '#fff'}
          >
            {ficha.replace('r', '')}
          </text>
        </>
      )}
    </g>
  )
}

// recorridos: [{ficha, desde, hasta}], las flechas de hacia dónde se movió cada una.
// eventosDe: en el editor, lo que hace cada ficha al arrastrarla; sin eso, es solo un dibujo.
export default function Cancha({ deporte, fichas, recorridos = [], elegida, eventosDe, ref, ...svg }) {
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className="block w-full select-none rounded-[10px] bg-[#2f7d4f]"
      {...svg}
    >
      {deporte === 'Hockey' ? <LineasHockey /> : <LineasRugby />}
      {recorridos.map(({ ficha, desde, hasta }) => (
        <line
          key={ficha}
          x1={(desde[0] * ANCHO) / 100}
          y1={(desde[1] * ALTO) / 100}
          x2={(hasta[0] * ANCHO) / 100}
          y2={(hasta[1] * ALTO) / 100}
          stroke={ficha === 'pelota' ? '#fde047' : '#fff'}
          strokeWidth="0.45"
          strokeDasharray="1.2 0.9"
        />
      ))}
      {Object.entries(fichas)
        .sort(([a], [b]) => (a === 'pelota') - (b === 'pelota')) // la pelota, arriba de todo
        .map(([ficha, [x, y]]) => (
          <Ficha
            key={ficha}
            ficha={ficha}
            x={x}
            y={y}
            elegida={ficha === elegida}
            {...(eventosDe && {
              tabIndex: 0,
              role: 'button',
              'aria-label': `Mover ${nombreFicha(ficha)}`,
              // En las figuras y no en el grupo: ahí el navegador no le hace caso, y con el dedo se
              // movería la página en vez de la ficha.
              className: 'cursor-grab outline-none [&_*]:touch-none',
              ...eventosDe(ficha),
            })}
          />
        ))}
    </svg>
  )
}
