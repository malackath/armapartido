// Perfil → Ajustes → "WhatsApp" (docs/WHATSAPP.md): vincular el WhatsApp del jugador con un código de 6 dígitos,
// prender/apagar los avisos y desvincular. El estado lo escribe solo el servidor (users/{uid}/whatsapp/estado).
// Se muestra en clubes de demo mientras el puente con el número no esté conectado en producción.
import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { callArmado } from '../services/firestoreService';
import type { Club, UserProfile } from '../types/padel';

interface WaEstado { waId?: string; ultimos4?: string; enabled?: boolean; simulado?: boolean }
interface Codigo { codigo: string; link: string; expiresAt: string; numero: string }

export const WhatsAppAvisos: React.FC<{ userProfile: UserProfile; club: Club | null; onToast: (msg: string) => void }> = ({ userProfile, club, onToast }) => {
  const [estado, setEstado] = useState<WaEstado | null>(null);
  const [codigo, setCodigo] = useState<Codigo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => onSnapshot(doc(db, 'users', userProfile.uid, 'whatsapp', 'estado'), (s) => setEstado(s.exists() ? (s.data() as WaEstado) : null), () => setEstado(null)),
    [userProfile.uid]
  );
  useEffect(() => {
    if (estado?.waId) setCodigo(null);
  }, [estado?.waId]);

  if (!club?.isDemo) return null;

  const pedirCodigo = async () => {
    setBusy(true);
    try {
      setCodigo(await callArmado<Codigo>('whatsappCodigo', { clubId: club.id }, 'whatsapp'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No pudimos generar el código.');
    } finally {
      setBusy(false);
    }
  };
  const ajustar = async (accion: 'prender' | 'apagar' | 'desvincular') => {
    setBusy(true);
    try {
      await callArmado('whatsappAjustes', { accion }, 'whatsapp');
      onToast(accion === 'desvincular' ? 'Listo, desvinculamos tu WhatsApp.' : accion === 'prender' ? 'Te avisamos también por WhatsApp.' : 'Listo, no te avisamos por WhatsApp.');
    } catch {
      onToast('No pudimos guardar. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };
  const numero = (n: string) => `+${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8)}`;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6" data-testid="whatsapp-avisos">
      <h2 className="font-display text-lg font-bold text-ink">WhatsApp</h2>
      <p className="mt-1 text-sm text-muted">
        Recibí las invitaciones con botones <b>Me sumo</b> / <b>No puedo</b>, pedí partido escribiendo "quiero jugar hoy a las 19" y mirá tus partidos. Todo queda igual en la app.
      </p>

      {estado?.waId ? (
        <>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
            <span>
              <b className="block text-[14.5px] font-semibold text-ink">Avisos por WhatsApp</b>
              <small className="mt-0.5 block text-[12.5px] text-muted">
                {estado.simulado ? 'Vinculado al probador del centro de control (número de prueba).' : `Vinculado al número que termina en ${estado.ultimos4 ?? '····'}.`}
              </small>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={!!estado.enabled}
              aria-label="Avisos por WhatsApp"
              disabled={busy}
              onClick={() => ajustar(estado.enabled ? 'apagar' : 'prender')}
              className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors disabled:opacity-60 ${estado.enabled ? 'bg-brand' : 'bg-line'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${estado.enabled ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          <button type="button" disabled={busy} onClick={() => ajustar('desvincular')} className="mt-3 cursor-pointer text-sm font-semibold text-muted underline hover:text-ink disabled:opacity-60">
            Desvincular WhatsApp
          </button>
        </>
      ) : codigo ? (
        <div className="mt-4 rounded-xl border border-[#cfe9ea] bg-[#eef9f9] p-4 text-center">
          <p className="text-sm text-[#2c4f52]">Mandá este código desde tu WhatsApp a {numero(codigo.numero)}:</p>
          <p className="mt-2 font-display text-3xl font-bold tracking-[0.2em] text-ink" data-testid="whatsapp-codigo">ARMA {codigo.codigo}</p>
          <a href={codigo.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:opacity-90">
            Abrir WhatsApp con el código
          </a>
          <p className="mt-2 text-xs text-muted">Vence en 10 minutos. Cuando llegue, esta tarjeta cambia sola.</p>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={pedirCodigo} className="mt-4 inline-flex h-11 cursor-pointer items-center justify-center rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:opacity-90 disabled:opacity-60">
          Vincular mi WhatsApp
        </button>
      )}
      <p className="mt-3 text-xs text-muted">Solo te escribimos si nos escribiste en las últimas 24 horas (regla de WhatsApp). Nunca compartimos tu número.</p>
    </section>
  );
};
