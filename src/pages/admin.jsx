import { useState } from 'react'
import { api } from '../api'
import { catNombre, lugar } from '../config'
import { Header, useLoad, fecha, Loading, StatusBadge, go, pregunta } from '../ui'

export function Admin() {
  const [tab, setTab] = useState('denuncias')
  return (
    <>
      <Header title="Administración" />
      <main>
        <div className="tabs admin-tabs">
          {[
            ['denuncias', 'Denuncias'],
            ['verif', 'Verificar'],
            ['usuarios', 'Usuarios'],
            ['trabajos', 'Trabajos'],
            ['comisiones', 'Comisiones'],
            ['compartidos', 'Compartidos'],
          ].map(([id, n]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{n}</button>
          ))}
        </div>
        {tab === 'denuncias' && <Reports />}
        {tab === 'verif' && <Users onlyVerif />}
        {tab === 'usuarios' && <Users />}
        {tab === 'trabajos' && <AdminJobs />}
        {tab === 'comisiones' && <Comisiones />}
        {tab === 'compartidos' && <Compartidos />}
      </main>
    </>
  )
}

function Reports() {
  const r = useLoad(() => api.adminReports(), [])
  const [notes, setNotes] = useState({})
  if (r.loading) return <Loading />
  if (r.error) return <p className="error">{r.error}</p>
  if (!r.data.length) return <p className="muted center pad">No hay denuncias.</p>
  return r.data.map((x) => (
    <div key={x.id} className="card form">
      <div className="row">
        <b>{x.reporter_name} → {x.target_name}</b>
        <span className={'badge ' + (x.status === 'pendiente' ? 'red' : 'grey')}>{x.status}</span>
      </div>
      <div className="small muted">{fecha(x.created_at)}{x.job_id ? ' · ' : ''}{x.job_id && <a href={`#/trabajo/${x.job_id}`}>ver trabajo</a>}</div>
      <p>{x.reason}</p>
      {x.admin_note && <p className="small muted">Nota: {x.admin_note}</p>}
      <div className="row">
        <button className="btn sm" onClick={async () => { await api.adminSetBlocked(x.target_id, !x.target_blocked); r.reload() }}>
          {x.target_blocked ? 'Desbloquear a ' : 'Bloquear a '}{x.target_name}
        </button>
      </div>
      {x.status === 'pendiente' && (
        <div className="send">
          <input placeholder="Nota (qué has hecho)" value={notes[x.id] || ''} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} />
          <button className="btn primary sm" onClick={async () => { await api.adminResolve(x.id, notes[x.id] || ''); r.reload() }}>Resolver</button>
        </div>
      )}
    </div>
  ))
}

function Users({ onlyVerif }) {
  const [q, setQ] = useState('')
  const u = useLoad(() => api.adminUsers(q), [q])
  const list = (u.data || []).filter((x) => !onlyVerif || x.verif_status === 'pendiente')
  async function verDoc(path) {
    const w = window.open('', '_blank')
    const url = await api.docUrl(path)
    if (w) w.location = url
    else location.href = url
  }
  return (
    <>
      {!onlyVerif && <input placeholder="Buscar por nombre, email o localidad" value={q} onChange={(e) => setQ(e.target.value)} />}
      {u.loading && !u.data && <Loading />}
      {u.error && <p className="error">{u.error}</p>}
      {u.data && list.length === 0 && <p className="muted center pad">{onlyVerif ? 'No hay verificaciones pendientes.' : 'Sin resultados.'}</p>}
      {list.map((x) => (
        <div key={x.id} className="card form">
          <div className="row">
            <b>{x.name || '(sin nombre)'}</b>
            <span className="small muted">{x.role === 'pro' ? 'Profesional' : 'Cliente'}</span>
          </div>
          <div className="kv">{x.email} · {x.phone || 'sin teléfono'}<br />{lugar(x)} · {x.jobs} trabajos · alta {fecha(x.created_at)}</div>
          <div className="row">
            {x.blocked ? <span className="badge red">Bloqueado</span> : <span />}
            {x.verif_status !== 'none' && <span className="badge amber">Verificación: {x.verif_status}</span>}
          </div>
          {x.verif_doc && <button className="btn sm" onClick={() => verDoc(x.verif_doc)}>Ver documento</button>}
          {x.role === 'pro' && x.verif_status === 'pendiente' && (
            <div className="row">
              <button className="btn sm" onClick={async () => { await api.adminSetVerif(x.id, 'rechazado'); u.reload() }}>Rechazar</button>
              <button className="btn primary sm" onClick={async () => { await api.adminSetVerif(x.id, 'verificado'); u.reload() }}>✔ Verificar</button>
            </div>
          )}
          {x.role === 'pro' && x.verif_status === 'verificado' && (
            <button className="btn link small" onClick={async () => { await api.adminSetVerif(x.id, 'none'); u.reload() }}>Quitar verificación</button>
          )}
          <div className="row">
            {x.role === 'pro' && <button className="btn link small" onClick={() => go(`/pro/${x.id}`)}>Ver perfil</button>}
            <button className="btn sm" onClick={async () => { if (await pregunta(x.blocked ? '¿Desbloquear?' : '¿Bloquear esta cuenta? No podrá usar la app.', { si: x.blocked ? 'Desbloquear' : 'Bloquear', peligro: !x.blocked })) { await api.adminSetBlocked(x.id, !x.blocked); u.reload() } }}>
              {x.blocked ? 'Desbloquear' : 'Bloquear cuenta'}
            </button>
          </div>
        </div>
      ))}
    </>
  )
}

function AdminJobs() {
  const j = useLoad(() => api.adminJobs(), [])
  if (j.loading) return <Loading />
  if (j.error) return <p className="error">{j.error}</p>
  return j.data.map((x) => (
    <div key={x.id} className="card">
      <div className="row">
        <b>{x.type === 'urgencia' ? '🚨 ' : ''}{catNombre(x.category)}</b>
        <StatusBadge status={x.status} />
      </div>
      <div className="kv">{x.client_name} → {x.pro_name || '—'} · {lugar(x)} · {fecha(x.created_at)}</div>
      <div className="small ellipsis">{x.description}</div>
    </div>
  ))
}

// Urgencias terminadas por profesional y mes: comisión apuntada (15 % menos bonos) y bonos a compensar
function Comisiones() {
  const c = useLoad(() => api.adminComisiones(), [])
  const eur = (n) => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
  return (
    <>
      <p className="small muted">Urgencias terminadas. Importes sin IVA. La comisión se apunta pero aún no se cobra (se activará al lanzar). Los bonos los descuenta el cliente y Socorrón se los compensa al profesional.</p>
      {c.loading && !c.data && <Loading />}
      {c.error && <p className="error">{c.error}</p>}
      {c.data && c.data.length === 0 && <p className="muted center pad">Todavía no hay urgencias terminadas.</p>}
      {(c.data || []).map((x) => (
        <div key={x.mes + x.pro_id} className="card">
          <div className="row"><b>{x.pro || '(sin nombre)'}</b><span className="small muted">{x.mes}</span></div>
          <div className="small">{x.urgencias} {x.urgencias === 1 ? 'urgencia' : 'urgencias'} · cobrado a clientes {eur(x.cobrado)}</div>
          <div className="small">Bonos a compensar al profesional: <b>{eur(x.descuentos)}</b></div>
          <div className="small">Comisión Socorrón: <b>{eur(x.comision)}</b></div>
        </div>
      ))}
    </>
  )
}

// Dónde comparte cada usuario su perfil o su invitación (clics en los botones de cada red)
function Compartidos() {
  const c = useLoad(() => api.adminCompartidos(), [])
  return (
    <>
      <p className="small muted">Veces que cada usuario ha pulsado un botón de compartir. «Perfil» = su perfil público; «Invitación» = su código.</p>
      {c.loading && !c.data && <Loading />}
      {c.error && <p className="error">{c.error}</p>}
      {c.data && c.data.length === 0 && <p className="muted center pad">Nadie ha compartido todavía.</p>}
      {(c.data || []).map((x) => (
        <div key={x.user_id} className="card">
          <div className="row"><b className="grow">{x.name || '(sin nombre)'}</b><span className="badge grey">{x.role === 'pro' ? 'Profesional' : 'Cliente'}</span></div>
          <div className="tags">
            {Object.entries(x.redes || {}).sort((a, b) => b[1] - a[1]).map(([red, n]) => <span key={red} className="tag">{red === 'enlace' ? 'Enlace copiado' : red} · {n}</span>)}
          </div>
          <div className="small muted">Perfil {x.perfil} · Invitación {x.invitacion} · último {fecha(x.ultimo)}</div>
        </div>
      ))}
    </>
  )
}
