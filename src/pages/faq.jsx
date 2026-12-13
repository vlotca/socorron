import { useState } from 'react'
import { Header, useSession } from '../ui'
import { APP_NAME, LEGAL, MINUTOS_URGENCIA, HORAS_OFERTA, PRECIO_URGENCIA, textoCobro } from '../config'

const precio = Object.values(PRECIO_URGENCIA)[0]

// [pregunta, respuesta]
const CLIENTE = [
  [`¿Cuánto cuesta usar ${APP_NAME}?`, 'Para los clientes es gratis. Solo pagas el trabajo al profesional.'],
  ['¿Cómo pido una urgencia?', `Pulsa 🚨 URGENCIA, elige el oficio, describe la avería y añade al menos una foto (son obligatorias para que el profesional sepa a qué va). Avisamos a la vez a los profesionales disponibles de tu provincia y el primero que acepta va para allá.`],
  ['¿Cuánto cuesta una urgencia?', `${precio} € + IVA la primera hora. Incluye el desplazamiento y una hora de trabajo en tu casa (el viaje no cuenta como trabajo). Los materiales pequeños de hasta 15 € están incluidos; si hace falta más tiempo o más material, lo acordáis antes con el profesional.`],
  ['¿Y si nadie acepta mi urgencia?', `Caduca a los ${MINUTOS_URGENCIA} minutos y te avisamos. Puedes volver a lanzarla o convertirla en una solicitud de presupuesto normal.`],
  ['¿Cómo pido un presupuesto normal?', `Elige el oficio y pulsa «Pedir presupuesto». Indica qué días y a qué hora puede pasar el profesional. La solicitud llega a los profesionales más adecuados de tu provincia, que tienen ${HORAS_OFERTA} h para responder. Si nadie acepta, puedes enviarla a otros.`],
  ['¿Quién ve mi dirección y mi teléfono?', 'Tu teléfono solo lo ve el profesional que acepta tu trabajo. Antes de aceptar, los profesionales verificados ven tu dirección completa; los demás, solo la calle y la localidad.'],
  ['¿Cómo pago al profesional?', 'Por ahora le pagas directamente a él, como acordéis (efectivo, Bizum, transferencia…). Pídele factura si la necesitas.'],
  ['¿Qué pasa si el profesional no viene en el horario acordado?', 'Cuando pasa el plazo te preguntamos si fue. Si dices que no, ese profesional recibe las solicitudes después que los demás.'],
  ['¿Cómo sé que el profesional ha llegado?', 'Cuando llega a tu dirección pulsa «He llegado» y te avisamos al momento. Cuando esté contigo, pulsa «El profesional está en mi casa» en el trabajo; él también recibe el aviso.'],
  ['¿Y si no estoy en casa cuando llega?', 'El profesional debe llamarte antes de ir. Si fue y no estabas, puede indicarlo y te avisamos; si no es verdad, pulsa «Sí estaba» y lo revisamos. Con 2 ausencias en 90 días no se pueden pedir urgencias.'],
  ['¿Cómo consigo bonos de descuento?', 'Comparte tu código desde Perfil › Invita y gana. Por cada amigo que se registre con él y termine una urgencia o reciba profesionales para una solicitud, recibes un bono del 10 % para tu próxima urgencia (válido 12 meses). Se usa un bono por urgencia.'],
  ['¿Qué es un usuario estrella?', 'Quien trae 5 amigos válidos. Tiene un 5 % en todas sus urgencias (o el 10 % si usa un bono), la insignia ⭐ y sus urgencias avisan primero a los profesionales verificados y mejor valorados.'],
  ['¿Puedo guardar a un profesional que me gustó?', 'Sí. En su perfil o en el trabajo pulsa «☆ Guardar en mis profesionales» y aparecerá en «Mis profesionales» en tu pantalla de inicio, para pedirle trabajos directamente.'],
  ['No me llegan los avisos', 'Ve a Perfil y activa los avisos. En iPhone primero tienes que añadir la app a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y abrirla desde ese icono.'],
  ['¿Cómo cancelo una solicitud?', 'Ábrela en Trabajos y pulsa «Cancelar solicitud» mientras nadie la haya aceptado. Si ya está aceptada, habla con el profesional por el chat.'],
  ['Un usuario se ha portado mal', 'En su trabajo o perfil pulsa «Denunciar» (lo revisamos) o «Bloquear» (no volveréis a coincidir).'],
]

const PRO = [
  [`¿Cuánto cuesta para profesionales?`, textoCobro()],
  ['¿Cómo recibo trabajos?', 'En Perfil elige tus oficios y las provincias donde trabajas. Te llegan las solicitudes de presupuesto de esas provincias y, si tienes activado «Disponible para urgencias», también las urgencias.'],
  ['¿Cuánto tiempo tengo para responder?', `${HORAS_OFERTA} h para una solicitud y ${MINUTOS_URGENCIA} minutos para una urgencia. Si no respondes a tiempo varias veces, recibirás menos solicitudes.`],
  ['¿Qué pasa si acepto y no voy en el horario?', 'Al aceptar te comprometes a ir en el horario que eligió el cliente. Si el cliente indica que no fuiste, recibirás las solicitudes después que los demás profesionales durante un tiempo.'],
  ['¿Para qué sirve «He llegado»?', 'Al llegar a la dirección pulsa «📍 He llegado» en el trabajo. Comprobamos con tu ubicación que estás allí (hasta 2 km de la calle) y avisamos al cliente, que confirma que estás en su casa. Activa la ubicación del móvil.'],
  ['El cliente no estaba en casa', 'Llámale siempre antes de ir. Si fuiste y no había nadie, pulsa «Fui y el cliente no estaba»: queda registrado y los demás profesionales lo verán.'],
  ['¿Para qué sirve verificarme?', 'Subes tu alta de autónomo y la revisamos. Consigues la insignia de verificado, sales antes en las búsquedas, recibes antes las urgencias de clientes estrella y ves la dirección completa antes de aceptar.'],
  ['¿Qué gano invitando?', 'Por cada profesional que invites y se verifique: 30 días de prioridad y 1 mes gratis si algún día hay cuota. Por cada cliente que termine su primer trabajo: 7 días de prioridad.'],
  ['El cliente tiene un bono de descuento', `Lo verás en el trabajo. Cobras al cliente el precio con el descuento y ${APP_NAME} te compensa la diferencia.`],
  ['¿Puedo enviar un presupuesto por la app?', 'Sí. Cuando el trabajo está aceptado, pulsa «Enviar presupuesto» en el trabajo; el cliente lo acepta o lo rechaza desde la app.'],
]

export function Faq() {
  const me = useSession()?.me
  const [elegido, setRol] = useState('cliente')
  const rol = me ? (me.role === 'pro' ? 'pro' : 'cliente') : elegido
  const lista = rol === 'pro' ? PRO : CLIENTE
  return (
    <>
      <Header title="Preguntas frecuentes" back={!me} />
      <main className="faq">
        {/* Con sesión: cada uno ve solo lo suyo. Sin sesión: se puede elegir */}
        {!me && <div className="tabs">
          <button className={rol === 'cliente' ? 'on' : ''} onClick={() => setRol('cliente')}>Clientes</button>
          <button className={rol === 'pro' ? 'on' : ''} onClick={() => setRol('pro')}>Profesionales</button>
        </div>}
        {lista.map(([q, a]) => (
          <details key={q} className="card">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
        <div className="card small">
          ¿No encuentras tu respuesta? Escríbenos a <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
          <div><a href="#/legal">Privacidad y condiciones</a></div>
        </div>
      </main>
    </>
  )
}
