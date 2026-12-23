import { TITULO_CAMPO } from './estilos'

export default function Campo({ id, titulo, children }) {
  return (
    <div>
      <label htmlFor={id} className={TITULO_CAMPO}>
        {titulo}
      </label>
      {children}
    </div>
  )
}
