import { useEffect, useState } from 'react'
import { api } from '../api'
import { CATEGORIAS, CATEGORIAS_URGENCIA, URGENCIA, PRECIO_URGENCIA, BONO_PCT, TEXTO_PRECIO_URGENCIA, TEXTO_TARIFAS, conIva, catNombre, catIcono, lugar, zonasDe, nombreCompleto, nombreZona } from '../config'
import { Header, Stars, PhotoPicker, Gallery, useLoad, useSession, go, Loading, Avatar, Verified, PushCard, ReportBlock, FavButton, UnreadCard } from '../ui'
import { ZoneSelect } from './auth'
import { CatIcon, Siren } from '../icons'
import { JobRow } from './jobs'
import { Redes } from './invite'
import { AddressPicker, direccionDe, textoDireccion } from './address'

export function ClientHome() {
  const { me } = useSession()
  const jobs = useLoad(() => api.listMyJobs(), [], 15000)
  const activos = (jobs.data || []).filter((j) => ['pendiente', 'abierta', 'aceptado', 'caducada'].includes(j.status))
  const favs = useLoad(() => api.listFavorites(), [])
  return (
    <>
      <Header title={`Hola, ${me.name.split(' ')[0]}`} />
      <main className="home">
        <UnreadCard />
        {activos.length > 0 && (
          <section>
            <div className="sec-head"><h2>En curso</h2>{activos.length > 2 && <a href="#/trabajos">Ver todos ({activos.length})</a>}</div>
            {activos.slice(0, 2).map((j) => <JobRow key={j.id} j={j} />)}
          </section>
        )}
        <button className="urgent-cta" onClick={() => go('/urgencia')}>
          <span className="big"><Siren size={24} strokeWidth={2.2} aria-hidden="true" /> URGENCIA</span>
          <span>Fuga, apagón, cerradura… Avisamos ya a los profesionales cercanos</span>
        </button>

        <h2>¿Qué necesitas?</h2>
        <div className="cats">
          {CATEGORIAS.map((c) => (
            <button key={c.id} className="cat" onClick={() => go(`/pros?cat=${c.id}`)}>
              <span className="ico"><CatIcon id={c.id} /></span>
              {c.nombre}
            </button>
          ))}
        </div>

        {favs.data?.length > 0 && (
          <section>
            <h2>Mis profesionales</h2>
            <div className="fav-strip">
              {favs.data.map((p) => (
                <button key={p.id} className="fav-chip" onClick={() => go(`/pro/${p.id}`)}>
                  <Avatar p={p} />
                  <span className="fav-name">{p.name.split(' ')[0]}</span>
                  <span className="fav-cat">{p.trades?.slice(0, 3).map((t) => <CatIcon key={t} id={t} size={14} />)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <PushCard text="Activa los avisos para enterarte cuando un profesional acepte o te escriba." />
      </main>
    </>
  )
}

export function ProList({ query }) {
  const { me } = useSession()
  const [cat, setCat] = useState(query.get('cat') || '')
  const [zone, setZone] = useState(me.role === 'pro' ? me.zone || '' : '')
  const pros = useLoad(() => api.listPros({ category: cat, zone }), [cat, zone])
  return (
    <>
      <Header title={cat ? catNombre(cat) : 'Profesionales'} back />
      <main>
        {cat && (
          <button className="btn primary" onClick={() => go(`/nuevo?cat=${cat}`)}>
            Pedir presupuesto a los 3 más cercanos
          </button>
        )}
        <p className="small muted center">o elige tú a un profesional concreto:</p>
        <div className="filters">
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Todos los oficios</option>
            {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <ZoneSelect value={zone} onChange={setZone} placeholder="Todas las provincias" />
        </div>
        {pros.loading && <Loading />}
        {pros.data?.length === 0 && <p className="muted center pad">No hay profesionales en esta provincia todavía. {CATEGORIAS.find((c) => c.id === cat)?.sinUrgencia ? 'Prueba otra provincia o pide presupuesto y te avisamos cuando alguien acepte.' : 'Prueba otra o usa URGENCIA.'}</p>}
        {pros.data?.map((p) => <ProCard key={p.id} p={p} />)}
      </main>
    </>
  )
}

export function ProCard({ p, action }) {
  return (
    <div className="card pro" onClick={() => go(`/pro/${p.id}`)}>
      <Avatar p={p} />
      <div className="grow">
        <b>{nombreCompleto(p)}</b> <Verified p={p} />
        <div><Stars value={p.rating} count={p.reviews_count} /></div>
        <div className="small muted pro-meta">📍 {zonasDe(p).join(", ")} · {p.trades.map((t) => <CatIcon key={t} id={t} size={14} />)}</div>
      </div>
      {p.available && <span className="dot" title="Disponible" />}
      {action}
    </div>
  )
}

// Perfil de un profesional. También es la página pública que se comparte por WhatsApp (#/p/id), visible sin cuenta.
export function ProProfile({ id }) {
  const me = useSession()?.me
  const p = useLoad(() => api.getProfile(id), [id])
  const reviews = useLoad(() => api.listReviews(id), [id])
  if (!p.data) return <><Header title="" back={!!me} />{p.loading ? <Loading /> : <p className="pad">No encontrado</p>}</>
  const x = p.data
  const mine = me?.id === x.id
  const link = `${location.origin}${location.pathname}#/p/${x.id}${mine && me.ref_code ? '?ref=' + me.ref_code : ''}`
  const shareText = `${nombreCompleto(x)} · ${x.trades.map(catNombre).join(', ')} en ${zonasDe(x).join(', ')}. Pídeme presupuesto en Socorrón:`
  const pedir = () => {
    if (me) return go(`/nuevo/${x.id}`)
    sessionStorage.setItem('after_login', `/nuevo/${x.id}`)
    go('/')
  }
  return (
    <>
      <Header title={nombreCompleto(x)} back={!!me} />
      <main>
        <div className="card">
          <div className="pro">
            <Avatar p={x} size="lg" />
            <div className="grow">
              <b>{nombreCompleto(x)}</b> <Verified p={x} />
              <div><Stars value={x.rating} count={x.reviews_count} /></div>
              <div className="small muted">📍 {zonasDe(x).map(nombreZona).join(', ')}{x.available ? ' · 🟢 Disponible' : ''}</div>
            </div>
          </div>
          <div className="tags">{x.trades.map((t) => <span key={t} className="tag"><CatIcon id={t} size={14} /> {catNombre(t)}</span>)}</div>
          <p className="small muted">Trabaja en: {zonasDe(x).join(', ')}</p>
          {x.bio && <p>{x.bio}</p>}
        </div>
        {me?.role === 'cliente' && !mine && <FavButton proId={x.id} block />}
        {mine && <ShareBox link={link} text={shareText} title={nombreCompleto(x)} />}
        {x.photos?.length > 0 && (<><h2>Trabajos realizados</h2><Gallery photos={x.photos} /></>)}
        <h2>Valoraciones</h2>
        {reviews.data?.length === 0 && <p className="muted">Aún sin valoraciones.</p>}
        {reviews.data?.map((r) => (
          <div key={r.id} className="card review">
            <Stars value={r.stars} /> {r.from_name && <span className="small muted">· {r.from_name}</span>}
            {r.comment && <p>{r.comment}</p>}
          </div>
        ))}
        {me && !mine && <ReportBlock targetId={x.id} />}
        {(!me || me.role === 'cliente') && (
          <div className="sticky-cta">
            <button className="btn primary" onClick={pedir}>Pedir presupuesto a {x.name.split(' ')[0]}</button>
          </div>
        )}
        {!me && <p className="center small muted">Socorrón · reparaciones y reformas · <a href="#/legal">Privacidad</a></p>}
      </main>
    </>
  )
}

// Nueva solicitud: a un profesional concreto (proId), a los 3 más cercanos (sin proId) o urgencia
export function NewJob({ proId, urgent, query }) {
  const { me, refresh } = useSession()
  const pro = useLoad(() => (proId ? api.getProfile(proId) : null), [proId])
  const [f, setF] = useState({ category: query?.get('cat') || '', description: '', urgency: 'flexible', photos: [], phone: '', disponible: urgent ? 'Ahora mismo' : '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const habitual = direccionDe(me.direccion)
  const [otra, setOtra] = useState(!habitual)
  const [dir, setDir] = useState(habitual) // { address, zone, town, data }
  const [guardar, setGuardar] = useState(!habitual && 'direccion' in me)
  const set = (k) => (v) => setF((f) => ({ ...f, [k]: v?.target ? v.target.value : v }))
  const lista = urgent ? CATEGORIAS_URGENCIA : CATEGORIAS
  const cats = pro.data ? lista.filter((c) => pro.data.trades.includes(c.id)) : lista
  // Precio según la hora (noche, fin de semana, festivo): lo dice el servidor; se vuelve a mirar cada minuto
  const tarifa = useLoad(() => (urgent ? api.tarifaUrgencia().catch(() => null) : null), [urgent], 60000)
  const base = urgent && f.category ? tarifa.data?.precio || PRECIO_URGENCIA[f.category] : null
  const inv = useLoad(() => (urgent ? api.misInvitaciones().catch(() => null) : null), [urgent])
  const d = inv.data
  const pct = !d ? 0 : d.bonos > 0 ? BONO_PCT * 100 : d.estrella ? 5 : 0
  const conBono = pct > 0
  const price = base && conBono ? Math.round(base * (1 - pct / 100) * 100) / 100 : base

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      if (urgent && f.description.trim().length < 20) throw new Error('Describe la avería con un poco más de detalle (qué pasa, dónde, desde cuándo).')
      if (urgent && f.photos.length === 0) throw new Error('En una urgencia hay que añadir al menos una foto de la avería.')
      if (!dir) throw new Error('Elige tu dirección de la lista y pon el número.')
      if (!f.disponible.trim()) throw new Error(urgent ? 'Indica cuándo estás disponible.' : 'Elige qué días puede pasar el profesional.')
      const { zone, town, address } = dir
      const aprox = dir.aprox || (dir.data ? direccionDe(dir.data)?.aprox : '') || ''
      if (!me.phone) {
        if (!/^[+\d][\d\s]{8,}$/.test(f.phone.trim())) throw new Error('Pon un teléfono válido para que el profesional pueda llamarte.')
        await api.updateProfile({ phone: f.phone.trim() })
        refresh()
      }
      if (otra && guardar && dir.data) await api.updateProfile({ direccion: dir.data }).then(refresh).catch(() => {})
      const j = await api.createJob(
        {
          type: urgent ? 'urgencia' : 'directa',
          category: f.category,
          description: f.description,
          zone,
          town,
          urgency: urgent ? 'urgente' : f.urgency,
          photos: f.photos,
          price,
          address,
          aprox,
          lat: dir.data?.lat ?? null,
          lon: dir.data?.lon ?? null,
          disponible: f.disponible.trim(),
        },
        proId,
      )
      if (j.offerError) sessionStorage.setItem('job_msg_' + j.id, j.offerError)
      go(`/trabajo/${j.id}`)
    } catch (e) {
      setErr(e.message)
      setBusy(false)
    }
  }

  const title = urgent ? '🚨 Urgencia' : proId ? `Solicitud a ${pro.data?.name?.split(' ')[0] || ''}` : 'Pedir presupuesto'
  return (
    <>
      <Header title={title} back />
      <main>
        <p className="muted small">
          {urgent
            ? 'Avisamos a los profesionales disponibles de tu provincia. El primero que acepta va para allá.'
            : proId
              ? 'Solo este profesional recibirá tu solicitud. Si no acepta, podrás enviarla a otros.'
              : 'La enviamos a los profesionales más adecuados de tu provincia. El primero que acepta se queda el trabajo. Si ninguno acepta, podrás enviarla a otros.'}
        </p>
        <form className="form" onSubmit={submit}>
          <label>Tipo de trabajo
            <div className="cats sm">
              {cats.map((c) => (
                <button type="button" key={c.id} className={'cat ' + (f.category === c.id ? 'on' : '')} onClick={() => set('category')(c.id)}>
                  <span className="ico"><CatIcon id={c.id} /></span>{c.nombre}
                </button>
              ))}
            </div>
          </label>
          <label>¿Qué pasa? Cuéntalo con detalle{urgent && <span className="small muted"> (obligatorio)</span>}
            <textarea rows={4} value={f.description} onChange={set('description')} required minLength={urgent ? 20 : undefined} placeholder="Ej.: pierde agua el latiguillo del lavabo, el suelo está mojado…" />
          </label>
          <label>{urgent ? <>Fotos de la avería <span className="small muted">(obligatorio, al menos 1)</span></> : 'Fotos (ayudan mucho)'}<PhotoPicker photos={f.photos} setPhotos={set('photos')} /></label>
          {!otra ? (
            <div className="field">
              <span className="field-label">Dirección</span>
              <div className="addr-sel">
                <div className="grow"><b>{habitual.address}</b><div className="small muted">Tu dirección del perfil</div></div>
                <button type="button" className="link" onClick={() => { setOtra(true); setDir(null) }}>Otra dirección</button>
              </div>
            </div>
          ) : (
            <>
              <AddressPicker onChange={setDir} />
              {'direccion' in me && (
                <label className="check"><input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} /> Guardar como mi dirección habitual</label>
              )}
              {habitual && <button type="button" className="link" onClick={() => { setOtra(false); setDir(habitual) }}>Usar mi dirección: {textoDireccion(me.direccion)}</button>}
            </>
          )}
          {!me.phone && (
            <label>Tu teléfono
              <input type="tel" value={f.phone} onChange={set('phone')} required autoComplete="tel" placeholder="Para que el profesional te llame antes de ir" />
              <small className="muted" style={{ fontWeight: 400 }}>Solo lo verá el profesional que acepte el trabajo. Se guarda en tu perfil.</small>
            </label>
          )}
          {urgent ? (
            <Disponibilidad urgent value={f.disponible} onChange={set('disponible')} />
          ) : (
            <Visita onChange={(disponible, urgency) => setF((f) => ({ ...f, disponible, urgency }))} />
          )}
          {urgent && price && (
            <div className="price">
              <span>Primera hora{tarifa.data?.noche ? ' · tarifa noche, fin de semana y festivos' : ''}</span>
              <b>{price} € + IVA</b>
              <small>{conIva(price)} € con IVA</small>
              {conBono && <small className="bono">🎁 {d.bonos > 0 ? 'Tu bono' : 'Usuario estrella'}: −{pct} % (antes {base} €)</small>}
              <small>{TEXTO_PRECIO_URGENCIA}</small>
              <small className="muted">{TEXTO_TARIFAS}</small>
            </div>
          )}
          {err && <p className="error">{err}</p>}
          <button className={'btn ' + (urgent ? 'danger' : 'primary')} disabled={busy || !f.category}>
            {busy ? 'Enviando…' : urgent ? 'Pedir profesional ya' : 'Enviar solicitud'}
          </button>
        </form>
      </main>
    </>
  )
}

// Compartir el perfil público: solo los botones de cada red (sin el panel general del móvil)
export function ShareBox({ link, text, title }) {
  return (
    <div className="card share">
      <b>Compartir mi perfil</b>
      <Redes link={link} text={text} title={title} />
    </div>
  )
}

// ¿Cuándo estás disponible? Opciones para marcar (varias) y una libre.
const OPC_URGENTE = ['Ahora mismo', 'En 1 hora', 'Esta tarde', 'Esta noche']
const OPC_NORMAL = ['Hoy', 'Mañana', 'Mañanas (8-12 h)', 'Mediodía (12-16 h)', 'Tardes (16-20 h)', 'Noches (18-22 h)', 'Lunes a viernes', 'Sábados', 'Domingos', 'Cualquier hora']
export function Disponibilidad({ urgent, value, onChange }) {
  const opciones = urgent ? OPC_URGENTE : OPC_NORMAL
  const partes = value ? value.split(' · ') : []
  const marcadas = partes.filter((p) => opciones.includes(p))
  const [otra, setOtra] = useState(partes.find((p) => !opciones.includes(p)) || '')
  const [abrirOtra, setAbrirOtra] = useState(!!otra)
  const emitir = (m, o) => onChange([...opciones.filter((x) => m.includes(x)), o.trim()].filter(Boolean).join(' · '))
  const toggle = (x) => emitir(marcadas.includes(x) ? marcadas.filter((y) => y !== x) : [...marcadas, x], otra)
  return (
    <div className="field">
      <span className="field-label">
        {urgent ? '¿Cuándo estás disponible?' : '¿Cuándo puede pasar el profesional a verlo?'} <small className="muted" style={{ fontWeight: 400 }}>(marca una o varias)</small>
      </span>
      {!urgent && <small className="muted">Para concertar la visita y darte presupuesto.</small>}
      <div className="chips">
        {opciones.map((x) => (
          <button type="button" key={x} className={'chip ' + (marcadas.includes(x) ? 'on' : '')} onClick={() => toggle(x)}>{marcadas.includes(x) ? '✓ ' : ''}{x}</button>
        ))}
        <button type="button" className={'chip ' + (abrirOtra ? 'on' : '')} onClick={() => setAbrirOtra(!abrirOtra)}>✏️ Otra</button>
      </div>
      {abrirOtra && (
        <input value={otra} maxLength={80} autoFocus placeholder="Escribe tu horario, ej.: martes y jueves a partir de las 18 h"
          onChange={(e) => { setOtra(e.target.value); emitir(marcadas, e.target.value) }} />
      )}
      {value && <small className="muted">El profesional verá: {value}</small>}
    </div>
  )
}

// Presupuesto: cuándo puede pasar el profesional. Dos ventanas (días y horario) que se abren al pulsar.
// El plazo de la solicitud sale de los días: solo hoy/mañana = 24-48 h; cualquier día = sin prisa; el resto = esta semana.
const DIAS = ['Hoy', 'Mañana', 'Esta semana', 'Lunes a viernes', 'Sábados', 'Domingos', 'Cualquier día']
const HORAS = ['Mañanas (8-12 h)', 'Mediodía (12-16 h)', 'Tardes (16-20 h)', 'Noches (18-22 h)', 'Cualquier hora']
const urgenciaDe = (dias) =>
  !dias.length || dias.includes('Cualquier día') ? 'flexible' : dias.every((d) => d === 'Hoy' || d === 'Mañana') ? 'pronto' : 'semana'

function Ventana({ titulo, resumen, abierta, onToggle, children }) {
  return (
    <div className={'ventana ' + (abierta ? 'open' : '')}>
      <button type="button" className="ventana-head" onClick={onToggle}>
        <span className="grow">
          <span className="small muted">{titulo}</span>
          <b className={resumen ? '' : 'muted'}>{resumen || 'Elegir…'}</b>
        </span>
        <span>{abierta ? '▴' : '▾'}</span>
      </button>
      {abierta && <div className="ventana-body">{children}</div>}
    </div>
  )
}

export function Visita({ onChange }) {
  const [dias, setDias] = useState([])
  const [horas, setHoras] = useState([])
  const [otra, setOtra] = useState('')
  const [abierta, setAbierta] = useState('')
  const toggle = (lista, set, x) => set(lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x])
  const diasTxt = DIAS.filter((d) => dias.includes(d)).join(', ')
  const horasTxt = [...HORAS.filter((h) => horas.includes(h)), otra.trim()].filter(Boolean).join(', ')
  const urgency = urgenciaDe(dias)
  useEffect(() => {
    onChange(diasTxt ? [diasTxt, horasTxt].filter(Boolean).join(' · ') : '', urgency)
  }, [diasTxt, horasTxt]) // eslint-disable-line
  return (
    <div className="field">
      <span className="field-label">¿Cuándo puede pasar el profesional a verlo?</span>
      <small className="muted">Para concertar la visita y darte presupuesto. Marca una o varias opciones.</small>
      <Ventana titulo="Días" resumen={diasTxt} abierta={abierta === 'd'} onToggle={() => setAbierta(abierta === 'd' ? '' : 'd')}>
        <div className="chips">
          {DIAS.map((d) => (
            <button type="button" key={d} className={'chip ' + (dias.includes(d) ? 'on' : '')} onClick={() => toggle(dias, setDias, d)}>{dias.includes(d) ? '✓ ' : ''}{d}</button>
          ))}
        </div>
        <button type="button" className="btn sm primary" onClick={() => setAbierta('h')}>Siguiente: horario</button>
      </Ventana>
      <Ventana titulo="Horario" resumen={horasTxt} abierta={abierta === 'h'} onToggle={() => setAbierta(abierta === 'h' ? '' : 'h')}>
        <div className="chips">
          {HORAS.map((h) => (
            <button type="button" key={h} className={'chip ' + (horas.includes(h) ? 'on' : '')} onClick={() => toggle(horas, setHoras, h)}>{horas.includes(h) ? '✓ ' : ''}{h}</button>
          ))}
        </div>
        <input value={otra} onChange={(e) => setOtra(e.target.value)} maxLength={80} placeholder="✏️ Otro horario, ej.: a partir de las 18 h" />
        <button type="button" className="btn sm primary" onClick={() => setAbierta('')}>Listo</button>
      </Ventana>
      {dias.length > 0 && <small className="muted">{URGENCIA.find((u) => u.id === urgency)?.nota}</small>}
    </div>
  )
}
