import { useEffect, useRef, useState, useCallback, createContext, useContext } from 'react'
import { api } from './api'
import { ChevronLeft } from './icons'
import { catNombre as catNombreUI } from './config'

// ─── Sesión ───
export const SessionCtx = createContext(null)
export const useSession = () => useContext(SessionCtx)

// ─── Router por hash (#/ruta), funciona en cualquier hosting estático ───
export function useRoute() {
  const get = () => (location.hash.slice(1) || '/').split('?')
  const [r, setR] = useState(get)
  useEffect(() => {
    const f = () => {
      setR(get())
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return { path: r[0], query: new URLSearchParams(r[1] || '') }
}
export const go = (p) => (location.hash = p)

// Carga asíncrona con recarga periódica opcional
export function useLoad(fn, deps = [], every = 0) {
  const [state, set] = useState({ data: null, loading: true, error: null })
  const fnRef = useRef(fn)
  fnRef.current = fn
  const reload = useCallback(async () => {
    try {
      const data = await fnRef.current()
      set({ data, loading: false, error: null })
    } catch (e) {
      set((s) => ({ ...s, loading: false, error: e.message }))
    }
  }, [])
  useEffect(() => {
    set((s) => ({ ...s, loading: true }))
    reload()
    if (!every) return
    // Con la app en segundo plano no se consulta (ahorra batería y datos); al volver se actualiza al momento
    const t = setInterval(() => document.hidden || reload(), every)
    const vis = () => document.hidden || reload()
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', vis)
    }
  }, deps) // eslint-disable-line
  return { ...state, reload }
}

export function Header({ title, back }) {
  return (
    <header className="top">
      {back && (
        <button className="back" onClick={() => (history.length > 1 ? history.back() : go('/'))} aria-label="Volver">
          <ChevronLeft size={26} aria-hidden="true" />
        </button>
      )}
      <h1>{title}</h1>
    </header>
  )
}

export function Stars({ value, count, size }) {
  if (value == null) return <span className="muted small">Sin valoraciones</span>
  return (
    <span className={'stars ' + (size || '')}>
      {'★'.repeat(Math.round(value))}
      <span className="off">{'★'.repeat(5 - Math.round(value))}</span>
      <span className="muted small"> {value.toFixed(1)}{count != null ? ` (${count})` : ''}</span>
    </span>
  )
}

export function StarInput({ value, onChange }) {
  return (
    <div className="starinput">
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </div>
  )
}

const ESTADOS = {
  pendiente: ['Pendiente', 'amber'],
  abierta: ['Buscando profesional', 'red'],
  aceptado: ['Aceptado', 'green'],
  rechazado: ['Rechazado', 'grey'],
  terminado: ['Terminado', 'blue'],
  cancelado: ['Cancelado', 'grey'],
  caducada: ['Caducada', 'grey'],
}
export const StatusBadge = ({ status }) => <span className={'badge ' + ESTADOS[status]?.[1]}>{ESTADOS[status]?.[0] || status}</span>

export function PhotoPicker({ photos, setPhotos, max = 6 }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function add(e) {
    const files = [...e.target.files].slice(0, max - photos.length)
    e.target.value = ''
    setBusy(true)
    setErr('')
    try {
      const urls = []
      for (const f of files) urls.push(await api.uploadPhoto(f))
      setPhotos([...photos, ...urls])
    } catch (e) {
      setErr(e.message)
    }
    setBusy(false)
  }
  return (
    <div>
      <div className="photos">
        {photos.map((p, i) => (
          <div key={i} className="ph">
            <img src={p} alt="" loading="lazy" decoding="async" />
            <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        {photos.length < max && (
          <label className="ph add">
            {busy ? '…' : '📷 +'}
            <input type="file" accept="image/*" multiple onChange={add} hidden />
          </label>
        )}
      </div>
      {err && <p className="error">{err}</p>}
    </div>
  )
}

export function Gallery({ photos }) {
  const [open, setOpen] = useState(null)
  if (!photos?.length) return null
  return (
    <>
      <div className="photos">
        {photos.map((p, i) => (
          <div key={i} className="ph" onClick={() => setOpen(p)}>
            <img src={p} alt="" loading="lazy" decoding="async" />
          </div>
        ))}
      </div>
      {open && (
        <div className="lightbox" onClick={() => setOpen(null)}>
          <img src={open} alt="" />
        </div>
      )}
    </>
  )
}

export const fecha = (iso) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Mientras carga: tarjetas grises que se mueven (la pantalla no salta al llegar los datos)
export const Loading = ({ n = 3 }) => (
  <div className="skel-wrap" aria-busy="true" aria-label="Cargando">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="skel-card">
        <div className="skel skel-circle" />
        <div className="grow">
          <div className="skel skel-line" style={{ width: '60%' }} />
          <div className="skel skel-line" style={{ width: '85%' }} />
        </div>
      </div>
    ))}
  </div>
)

// ─── Avisos breves (toasts) y preguntas de confirmación con estilo de la app ───
const oyentes = new Set()
const emitir = (e) => oyentes.forEach((f) => f(e))
export const toast = (texto, tipo = 'ok') => emitir({ k: 'toast', texto, tipo })
// pregunta('¿Seguro?', { si: 'Sí, cancelar', peligro: true }) → Promise<boolean>
export const pregunta = (texto, op = {}) => new Promise((res) => emitir({ k: 'pregunta', texto, op, res }))

export function Avisos() {
  const [toasts, setToasts] = useState([])
  const [q, setQ] = useState(null)
  useEffect(() => {
    const f = (e) => {
      if (e.k === 'pregunta') return setQ(e)
      const id = Math.random()
      setToasts((t) => [...t.slice(-2), { ...e, id }])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), e.tipo === 'error' ? 5000 : 2800)
    }
    oyentes.add(f)
    return () => oyentes.delete(f)
  }, [])
  const responder = (v) => { q.res(v); setQ(null) }
  return (
    <>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={'toast ' + t.tipo}>{t.tipo === 'error' ? '⚠️ ' : '✓ '}{t.texto}</div>)}
      </div>
      {q && (
        <div className="dlg-fondo" onClick={() => responder(false)}>
          <div className="dlg" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>{q.texto}</p>
            <div className="row">
              <button className="btn grow" onClick={() => responder(false)}>{q.op.no || 'Volver'}</button>
              <button className={'btn grow ' + (q.op.peligro ? 'danger' : 'primary')} autoFocus onClick={() => responder(true)}>{q.op.si || 'Sí'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function Avatar({ p, size }) {
  return (
    <div className={'avatar ' + (size || '')}>
      {p.avatar ? <img src={p.avatar} alt="" loading="lazy" decoding="async" /> : (p.name || '?')[0]}
    </div>
  )
}

export const Verified = ({ p }) =>
  p?.verif_status === 'verificado' ? <span className="verified" title="Profesional verificado: alta de autónomo o empresa comprobada">✔ Verificado</span> : null

// Tarjeta para activar los avisos push en este móvil
export function PushCard({ text }) {
  const [state, setState] = useState('checking')
  const [err, setErr] = useState('')
  useEffect(() => {
    import('./lib/push').then(async (m) => {
      if (await m.pushActive()) return setState('on')
      if (m.isIOS() && !m.isStandalone()) return setState('ios')
      setState(m.pushSupported() ? 'off' : 'unsupported')
    })
  }, [])
  const luego = Number(localStorage.getItem('push_luego') || 0) > Date.now()
  if (state === 'on' || state === 'checking' || state === 'unsupported' || luego) return null
  const ahoraNo = () => { localStorage.setItem('push_luego', String(Date.now() + 7 * 864e5)); setState('checking') }
  async function enable() {
    setErr('')
    try {
      const m = await import('./lib/push')
      await m.enablePush()
      setState('on')
    } catch (e) {
      setErr(e.message)
    }
  }
  return (
    <div className="card push">
      <b>🔔 Avisos</b>
      {state === 'ios' ? (
        <p className="small">Para recibir avisos en iPhone: pulsa <b>Compartir</b> (□↑) › <b>Añadir a pantalla de inicio</b>, y abre Socorrón desde ese icono.</p>
      ) : (
        <>
          <p className="small">{text}</p>
          <div className="row">
            <button className="btn primary sm" onClick={enable}>Activar avisos</button>
            <button className="btn link sm" onClick={ahoraNo}>Ahora no</button>
          </div>
        </>
      )}
      {state === 'ios' && <button className="btn link sm" onClick={ahoraNo}>Ahora no</button>}
      {err && <p className="error">{err}</p>}
    </div>
  )
}

// Guardar / quitar un profesional de "Mis profesionales"
export function FavButton({ proId, block }) {
  const fav = useLoad(() => api.isFavorite(proId), [proId])
  const [busy, setBusy] = useState(false)
  if (fav.error || (fav.loading && fav.data === null)) return null
  const on = !!fav.data
  const toggle = async (e) => {
    e?.stopPropagation()
    setBusy(true)
    try {
      await api.setFavorite(proId, !on)
      fav.reload()
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className={'btn ' + (on ? 'fav on' : 'fav') + (block ? '' : ' sm')} disabled={busy} onClick={toggle}>
      {on ? '★ En mis profesionales' : '☆ Guardar en mis profesionales'}
    </button>
  )
}

// Denunciar o bloquear a otro usuario
export function ReportBlock({ targetId, jobId }) {
  const [open, setOpen] = useState(null)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState('')
  const blocked = useLoad(() => api.isBlocked(targetId), [targetId])
  async function sendReport(e) {
    e.preventDefault()
    try {
      await api.report({ target_id: targetId, job_id: jobId, reason })
      setMsg('Denuncia enviada. La revisaremos.')
      setOpen(null)
    } catch (e) {
      setMsg(e.message)
    }
  }
  async function toggleBlock() {
    if (!blocked.data && !(await pregunta('¿Bloquear a este usuario? No volveréis a coincidir en solicitudes ni urgencias.', { si: 'Bloquear', peligro: true }))) return
    await (blocked.data ? api.unblock(targetId) : api.block(targetId))
    blocked.reload()
  }
  return (
    <div className="reportblock">
      {open === 'report' ? (
        <form className="card form" onSubmit={sendReport}>
          <b>Denunciar</b>
          <textarea rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cuéntanos qué ha pasado" />
          <div className="row">
            <button type="button" className="btn link" onClick={() => setOpen(null)}>Cancelar</button>
            <button className="btn danger sm">Enviar denuncia</button>
          </div>
        </form>
      ) : (
        <div className="row center-row">
          <button className="btn link small" onClick={() => setOpen('report')}>⚠️ Denunciar</button>
          <button className="btn link small" onClick={toggleBlock}>{blocked.data ? 'Desbloquear' : '🚫 Bloquear'}</button>
        </div>
      )}
      {msg && <p className="ok center">{msg}</p>}
    </div>
  )
}

// Mensajes sin leer: aviso destacado en la pantalla de inicio
export function UnreadCard() {
  const u = useLoad(() => api.unread(), [], 15000)
  if (!u.data?.length) return null
  const total = u.data.reduce((a, x) => a + x.n, 0)
  return (
    <div className="card unread">
      <b>💬 Tienes {total} {total === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}</b>
      {u.data.map((x) => (
        <button key={x.job_id} className="unread-row" onClick={() => go(`/trabajo/${x.job_id}`)}>
          <span className="grow">
            <b>{x.otro || 'Mensaje'}</b> <span className="small muted">· {catNombreUI(x.category)}</span>
            <span className="small unread-text">{x.ultimo}</span>
          </span>
          <span className="unread-n">{x.n}</span>
        </button>
      ))}
    </div>
  )
}
