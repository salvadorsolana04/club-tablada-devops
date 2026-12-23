import { useEffect } from 'react'

// Instalada en el celular, la app vuelve de segundo plano sin recargarse: sin esto, a la mañana
// seguiría mostrando el día de ayer. accion tiene que ser siempre la misma función.
export default function useAlVolver(accion) {
  useEffect(() => {
    const alCambiar = () => document.visibilityState === 'visible' && accion()
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [accion])
}
