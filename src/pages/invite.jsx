import { useEffect, useState } from 'react'
import { api } from '../api'
import { useLoad, useSession } from '../ui'
import { APP_NAME } from '../config'

const enlaceDe = (code) => `${location.origin}${location.pathname}#/r/${code}`
const fechaCorta = (d) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })

// Invitar con código, enlace o QR. Los profesionales ganan prioridad y meses gratis.
export function InviteCard() {
  const { me } = useSession()
  const inv = useLoad(() => api.misInvitaciones(), [])
  const [qr, setQr] = useState('')
  const [verQr, setVerQr] = useState(false)
  const code = inv.data?.code
  const link = code ? enlaceDe(code) : ''
  useEffect(() => {
    if (!link || !verQr || qr) return
    import('qrcode').then((Q) => Q.toDataURL(link, { width: 600, margin: 2, errorCorrectionLevel: 'M' })).then(setQr).catch(() => {})
  }, [link, verQr]) // eslint-disable-line
  if (!code) return null
  const isPro = me.role === 'pro'
  const texto = isPro
    ? `Te invito a ${APP_NAME}, la app de reparaciones y reformas. Regístrate con mi código ${code}:`
    : `Para reparaciones en casa uso ${APP_NAME}. Regístrate con mi código ${code}:`
  const d = inv.data
  return (
    <div className="card invite">
      <b>🎁 Invita y gana</b>
      {isPro ? (
        <p className="small">
          Por cada <b>profesional</b> que se registre con tu código y se verifique: <b>30 días de prioridad</b> en las solicitudes y <b>1 mes gratis</b> si algún día hay cuota.
          Por cada <b>cliente</b> que termine su primer trabajo: <b>7 días de prioridad</b>.
        </p>
      ) : (
        <p className="small">
          Por cada amigo que se registre con tu código y termine una urgencia o reciba profesionales para una solicitud: <b>bono del 10 %</b> en tu próxima urgencia.
          Con <b>5 amigos</b> eres <b>usuario estrella ⭐</b>: 5 % en todas tus urgencias y aviso preferente a los mejores profesionales.
        </p>
      )}
      <button className="btn" onClick={() => setVerQr(!verQr)} aria-expanded={verQr}>{verQr ? 'Ocultar código y QR' : '📱 Mostrar mi código y QR'}</button>
      {verQr && <div className="invite-code" aria-label="Tu código">{code}</div>}
      {verQr && qr && (
        <div className="invite-qr">
          <img src={qr} alt={'QR con tu enlace de invitación ' + code} />
          <a className="btn sm" href={qr} download={`socorron-${code}.png`}>⬇️ Descargar QR para imprimir</a>
        </div>
      )}
      <Redes link={link} text={texto} title={APP_NAME} que="invitacion" />
      {!isPro && (
        <div className="invite-stats small">
          <span><b>{d.invitados}</b> {d.invitados === 1 ? 'invitado' : 'invitados'}</span>
          <span><b>{d.premiados ?? 0}</b> {d.premiados === 1 ? 'válido' : 'válidos'}</span>
          {d.estrella ? <span className="ok">⭐ Eres usuario estrella</span> : <span><b>{d.bonos ?? 0}</b> {d.bonos === 1 ? 'bono disponible' : 'bonos disponibles'}</span>}
        </div>
      )}
      {isPro && (
        <div className="invite-stats small">
          <span><b>{d.invitados}</b> {d.invitados === 1 ? 'invitado' : 'invitados'}</span>
          <span><b>{d.premiados}</b> {d.premiados === 1 ? 'premio' : 'premios'}</span>
          <span><b>{d.meses_gratis}</b> {d.meses_gratis === 1 ? 'mes gratis' : 'meses gratis'}</span>
          {d.prioridad_hasta && <span className="ok">⭐ Prioridad hasta el {fechaCorta(d.prioridad_hasta)}</span>}
        </div>
      )}
    </div>
  )
}

// Campo del registro: muestra quién te invita
export function RefField({ value, onChange }) {
  const [quien, setQuien] = useState(null)
  useEffect(() => {
    setQuien(null)
    const c = value.trim()
    if (!/^[A-Za-z]{4}-\d{4}$/.test(c)) return
    const t = setTimeout(() => api.refInfo(c).then((n) => setQuien(n ? `✓ Te invita ${n}` : 'Código no encontrado')).catch(() => {}), 300)
    return () => clearTimeout(t)
  }, [value])
  return (
    <label>
      Código de invitación <span className="muted small">(opcional)</span>
      <input value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} placeholder="Ej.: JAVI-4821" autoCapitalize="characters" maxLength={9} />
      {quien && <span className={'small ' + (quien.startsWith('✓') ? 'ok' : 'muted')}>{quien}</span>}
    </label>
  )
}

// Compartir el perfil público en redes. Instagram, YouTube y TikTok no permiten publicar desde un enlace:
// se copia el enlace para pegarlo en la bio, historia o descripción.
export function Redes({ link, text, title, que = 'perfil' }) {
  const [copiado, setCopiado] = useState('')
  const t = encodeURIComponent(text)
  const u = encodeURIComponent(link)
  const redes = [
    { n: 'WhatsApp', c: 'wa', href: `https://wa.me/?text=${t}%20${u}` },
    { n: 'Facebook', c: 'fb', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { n: 'X', c: 'x', href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { n: 'Email', c: 'em', href: `mailto:?subject=${encodeURIComponent(title)}&body=${t}%20${u}` },
  ]
  const copiar = async (para) => {
    api.apuntarCompartido?.(para, que)
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      prompt('Copia tu enlace:', link)
    }
    setCopiado(para)
    setTimeout(() => setCopiado(''), 6000)
  }
  return (
    <div>
      <div className="share-grid">
        {redes.map((r) => (
          <a key={r.n} className={'share-btn ' + r.c} href={r.href} target="_blank" rel="noreferrer" onClick={() => api.apuntarCompartido?.(r.n, que)}>{r.n}</a>
        ))}
        {['Instagram', 'YouTube', 'TikTok'].map((n) => (
          <button key={n} type="button" className={'share-btn ' + n.toLowerCase()} onClick={() => copiar(n)}>{n}</button>
        ))}
        <button type="button" className="share-btn copy" onClick={() => copiar('enlace')}>🔗 Copiar enlace</button>
      </div>
      {copiado && (
        <p className="ok small">
          ✓ Enlace copiado.{' '}
          {copiado === 'Instagram' && 'Pégalo en tu biografía de Instagram o en una historia con el sticker de enlace.'}
          {copiado === 'YouTube' && 'Pégalo en la descripción de tus vídeos o en los enlaces de tu canal.'}
          {copiado === 'TikTok' && 'Pégalo en tu biografía de TikTok o en la descripción de un vídeo.'}
        </p>
      )}
    </div>
  )
}
