import { useEffect, useState } from 'react'
import { api } from '../api'
import { pregunta } from '../ui'

// Donde la huella no puede funcionar (dirección antigua o navegador sin soporte), decir por qué
export function PasskeyAviso() {
  const vieja = location.hostname.endsWith('github.io')
  return (
    <div className="card form">
      <b>Entrar con huella</b>
      {vieja ? (
        <>
          <p className="small muted">Estás en la dirección antigua de la app y aquí la huella no funciona. Abre la nueva, entra con tu contraseña e instálala desde allí.</p>
          <a className="btn primary" href="https://socorron.pages.dev/" target="_blank" rel="noopener">Abrir socorron.pages.dev</a>
        </>
      ) : (
        <p className="small muted">Este navegador no permite entrar con huella. Abre la app en Chrome o Safari.</p>
      )}
    </div>
  )
}

// Bloque en Mi perfil: entrar con la huella, la cara o el PIN del móvil
export function PasskeySettings() {
  const [list, setList] = useState() // undefined = cargando, null = apagado en Supabase
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => api.passkeyList().then(setList).catch((e) => setErr(e.message))
  useEffect(() => {
    if (api.passkeySupported()) load()
  }, [])
  if (!api.passkeySupported()) return <PasskeyAviso />
  if (list === null)
    return (
      <div className="card form">
        <b>Entrar con huella</b>
        <p className="small muted">La entrada con huella aún no está activada.</p>
      </div>
    )
  if (!list) return err ? <p className="error">{err}</p> : null

  async function run(fn) {
    setErr('')
    setBusy(true)
    try {
      await fn()
      await load()
    } catch (e) {
      setErr(e.message)
    }
    setBusy(false)
  }
  async function quitar(id) {
    if (await pregunta('¿Quitar la entrada con huella de este dispositivo?', { si: 'Quitar', peligro: true })) run(() => api.passkeyDelete(id))
  }

  return (
    <div className="card form">
      <div className="row">
        <b>Entrar con huella</b>
        <span className={'badge ' + (list.length ? 'green' : 'grey')}>{list.length ? 'Activada' : 'Desactivada'}</span>
      </div>
      <p className="small muted">Entras con la huella, la cara o el PIN del móvil, sin escribir la contraseña. La contraseña sigue funcionando.</p>
      {list.map((p) => (
        <div className="row" key={p.id}>
          <span className="small">{p.friendly_name || 'Dispositivo'} · {new Date(p.created_at).toLocaleDateString('es-ES')}</span>
          <button type="button" className="btn link" disabled={busy} onClick={() => quitar(p.id)}>Quitar</button>
        </div>
      ))}
      <button className="btn" disabled={busy} onClick={() => run(api.passkeyAdd)}>{list.length ? 'Añadir otro dispositivo' : 'Activar huella'}</button>
      {err && <p className="error">{err}</p>}
    </div>
  )
}
