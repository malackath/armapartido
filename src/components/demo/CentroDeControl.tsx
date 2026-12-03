// Centro de control de la demo comercial (vista previa aprobada por Ber el 03/12/2026).
// Solo dueño o plataforma, solo en un club de demo. Todo lo que muestra sale del servidor; "Virtual" = jugador de
// prueba que contesta solo. Los avisos, la reserva, el candado y los números son reales.
import React, { useEffect, useMemo, useState } from 'react';
import type { Booking, Club, Court } from '../../types/padel';
import type { DemoScenario } from '../../types/demo';
import { formatMinutes, getTodayISO } from '../../lib/padelUtils';
import {
  agenteRevisar, demoAvisoPrueba, demoCancelar, demoCargarEscenario, demoEjecutar, demoForzar, demoGuardarVirtuales, demoLatido,
  isVirtualUid, useAgentDecisions, useDemoConfig, useDemoFeed, useLiveKpis, useOpenInvites,
} from '../../services/demoService';
import { PanelEnVivo } from './PanelEnVivo';
import { ActorChip, DecisionDetalle } from './DecisionesIA';
import { ProbadorWhatsApp } from './ProbadorWhatsApp';

const SCENARIOS: { id: DemoScenario; label: string }[] = [
  { id: 'base', label: 'Base: cancha vacía en 2 a 3 h' },
  { id: 'cancelacion', label: 'Cancelación: falta uno' },
  { id: 'hora_pico', label: 'Hora pico: varios huecos' },
  { id: 'lluvia', label: 'Lluvia: canchas al aire libre vacías' },
];

const Card: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({ title, children, className = '' }) => (
  <section className={`rounded-2xl border border-line bg-white p-5 ${className}`}>
    <h2 className="mb-3 font-display text-sm font-bold tracking-wider text-brand uppercase">{title}</h2>
    {children}
  </section>
);

const btn = 'cursor-pointer rounded-xl border-2 border-brand px-3.5 py-2 text-sm font-semibold text-brand hover:bg-mist disabled:cursor-default disabled:opacity-50';
const btnMain = 'cursor-pointer rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-2 disabled:cursor-default disabled:opacity-50';
const sel = 'rounded-xl border border-line bg-surface px-3 py-2 text-sm';

export const CentroDeControl: React.FC<{ club: Club; courts: Court[]; bookings: Booking[]; onToast: (m: string) => void }> = ({ club, courts, bookings, onToast }) => {
  const kpis = useLiveKpis(club.id);
  const config = useDemoConfig(club.id);
  const feed = useDemoFeed(club.id);
  const today = getTodayISO();
  const decisions = useAgentDecisions(club.id, today);
  const { searches, invites } = useOpenInvites(club.id);
  const [scenario, setScenario] = useState<DemoScenario>('base');
  const [busy, setBusy] = useState('');
  const [openDecision, setOpenDecision] = useState<string | null>(null);
  const [v, setV] = useState({ acceptRate: 0.65, noAnswerRate: 0.1, delay: '15-60', leave: 180 });
  const [now, setNow] = useState(() => new Date());
  const youUid = config?.youUid;

  useEffect(() => {
    if (config?.scenario) setScenario(config.scenario);
    if (config?.virtual) {
      setV({
        acceptRate: config.virtual.acceptRate,
        noAnswerRate: config.virtual.noAnswerRate,
        delay: `${config.virtual.delaySeconds[0]}-${config.virtual.delaySeconds[1]}`,
        leave: config.virtual.leaveSeatForYouSeconds ?? 180,
      });
    }
  }, [config?.scenario, config?.virtual]);

  // Latido cada 5 s mientras la pantalla está abierta: respuestas virtuales vencidas, decisiones e indicadores.
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      setNow(new Date());
      if (document.visibilityState !== 'visible') return;
      try {
        await demoLatido(club.id);
      } catch {
        /* sin conexión: el reloj del servidor hace lo mismo cada minuto */
      }
    };
    void tick();
    const t = window.setInterval(() => alive && void tick(), 5000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [club.id]);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      onToast(ok);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'No se pudo.');
    } finally {
      setBusy('');
    }
  };

  // Estado de cada cancha en el turno del guion (o el próximo turno).
  const slotMinute = config?.target && config.target.date === today ? config.target.startMinute : null;
  const courtRows = useMemo(() => {
    const m = slotMinute ?? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 90) * 90;
    return [...courts]
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
      .map((c) => {
        const b = bookings.find((x) => x.courtId === c.id && x.date === today && x.status !== 'cancelled' && x.startMinute < m + 90 && x.endMinute > m);
        const s = searches.find((x) => x.courtId === c.id && x.date === today && x.startMinute < m + 90 && x.endMinute > m);
        const state = b?.status === 'confirmed' ? 'reservada' : s ? `la app busca ${s.seatsFilled}/${s.seatsNeeded}` : b ? 'retenida' : 'libre';
        const cls = b?.status === 'confirmed' ? 'bg-ok-bg' : s ? 'bg-fu-fill/60' : 'bg-busy/60';
        return { id: c.id, name: c.name, time: formatMinutes(m), state, cls };
      });
  }, [courts, bookings, searches, slotMinute, today, now]);

  const pendingVirtual = invites.filter((i) => isVirtualUid(i.uid));
  const dec = decisions.find((d) => d.id === openDecision);

  return (
    <div className="space-y-5" data-testid="centro-de-control">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <span className="rounded-md bg-action px-2 py-0.5 text-xs font-bold text-on-action">DEMO</span>
          <h1 className="font-display text-lg">Centro de control · {club.name}</h1>
        </div>
        <span className="text-sm text-white/80">Hora real {now.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card title="Escenario">
            <div className="flex flex-wrap gap-2">
              <select className={sel} value={scenario} onChange={(e) => setScenario(e.target.value as DemoScenario)} aria-label="Escenario">
                {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <button
                type="button"
                className={btnMain}
                disabled={!!busy}
                data-testid="cargar-escenario"
                onClick={() => run('load', () => demoCargarEscenario(club.id, scenario, config?.seed ?? 42), 'Escenario cargado.')}
              >
                {busy === 'load' ? 'Cargando…' : 'Reiniciar'}
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              Semilla {config?.seed ?? 42}{config?.loadedAt ? ` · cargado ${new Date(config.loadedAt).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false })}` : ''}. Los Jacarandás no se toca: este club es solo para la demo.
            </p>
            {config?.target && (
              <p className="mt-1 text-sm text-ink">Turno del guion: Cancha 3, {config.target.date === today ? 'hoy' : 'mañana'} {formatMinutes(config.target.startMinute)}.</p>
            )}
          </Card>

          <Card title="Agente">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${club.agent?.enabled ? 'bg-ok' : 'bg-muted'}`} />
              {club.agent?.enabled ? 'Encendido: revisa los turnos libres cada minuto' : 'Apagado'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnMain} disabled={!!busy} onClick={() => run('agent', () => agenteRevisar(club.id), 'El agente revisó los turnos libres.')}>Ejecutar ahora</button>
              <button type="button" className={btn} disabled={!!busy} onClick={() => run('clock', () => demoEjecutar(club.id, 'reloj'), 'Corrió el reloj (tandas, cierres y vencimientos).')}>Correr reloj</button>
              <button type="button" className={btn} disabled={!!busy} onClick={() => run('sweep', () => demoEjecutar(club.id, 'armado'), 'Corrió el armado de partidos.')}>Armar partidos</button>
            </div>
          </Card>

          <Card title="Jugadores virtuales">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="text-muted">Aceptan
                <select className={`${sel} mt-1 block w-full`} value={v.acceptRate} onChange={(e) => setV({ ...v, acceptRate: Number(e.target.value) })}>
                  {[0.3, 0.5, 0.65, 0.8, 0.95].map((x) => <option key={x} value={x}>{Math.round(x * 100)} %</option>)}
                </select>
              </label>
              <label className="text-muted">No contestan
                <select className={`${sel} mt-1 block w-full`} value={v.noAnswerRate} onChange={(e) => setV({ ...v, noAnswerRate: Number(e.target.value) })}>
                  {[0, 0.1, 0.2, 0.4].map((x) => <option key={x} value={x}>{Math.round(x * 100)} %</option>)}
                </select>
              </label>
              <label className="text-muted">Demoran
                <select className={`${sel} mt-1 block w-full`} value={v.delay} onChange={(e) => setV({ ...v, delay: e.target.value })}>
                  {['5-15', '15-60', '30-120', '60-300'].map((x) => <option key={x} value={x}>{x.replace('-', ' a ')} segundos</option>)}
                </select>
              </label>
              <label className="text-muted">Lugar para vos
                <select className={`${sel} mt-1 block w-full`} value={v.leave} onChange={(e) => setV({ ...v, leave: Number(e.target.value) })}>
                  {[0, 60, 180, 600].map((x) => <option key={x} value={x}>{x ? `${x / 60} min` : 'no'}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-2 text-xs text-muted">"Lugar para vos": si tenés la invitación sin contestar, los virtuales te dejan el último lugar ese tiempo. Es una regla de la simulación, no del motor.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={btn}
                disabled={!!busy}
                onClick={() => {
                  const [lo, hi] = v.delay.split('-').map(Number);
                  void run('virt', () => demoGuardarVirtuales(club.id, { acceptRate: v.acceptRate, noAnswerRate: v.noAnswerRate, delaySeconds: [lo, hi], seed: config?.seed ?? 42, leaveSeatForYouSeconds: v.leave }), 'Guardado.');
                }}
              >
                Guardar
              </button>
            </div>
            {pendingVirtual.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold tracking-wider text-muted uppercase">Forzar respuesta ({pendingVirtual.length} esperando)</p>
                <ul className="mt-2 max-h-48 space-y-1 overflow-auto">
                  {pendingVirtual.slice(0, 20).map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">{i.uid} · {i.courtName} {formatMinutes(i.startMinute)}</span>
                      <span className="flex shrink-0 gap-1">
                        <button type="button" className="cursor-pointer rounded-lg bg-ok-bg px-2 py-0.5 text-xs font-bold text-ok" onClick={() => run('f', () => demoForzar(club.id, i.id, 'accept'), 'Se sumó.')}>Sí</button>
                        <button type="button" className="cursor-pointer rounded-lg bg-busy px-2 py-0.5 text-xs font-bold text-ink" onClick={() => run('f', () => demoForzar(club.id, i.id, 'decline'), 'Dijo que no.')}>No</button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Simular">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} disabled={!!busy} data-testid="simular-cancelacion" onClick={() => run('cancel', () => demoCancelar(club.id), 'Un jugador se bajó: la app busca reemplazo.')}>Cancelación de un partido</button>
              <button type="button" className={btn} disabled={!!busy} onClick={() => run('push', () => demoAvisoPrueba(club.id), 'Aviso de prueba enviado.')}>Aviso de prueba al iPhone</button>
            </div>
          </Card>

          <Card title="Probador de WhatsApp">
            <ProbadorWhatsApp clubId={club.id} onToast={onToast} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Indicadores de hoy">
            <PanelEnVivo kpis={kpis} />
            <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="canchas-estado">
              {courtRows.map((c) => (
                <div key={c.id} className={`rounded-xl px-3 py-2 text-sm ${c.cls}`}>
                  <p className="font-semibold text-ink">{c.name}</p>
                  <p className="text-ink">{c.time} · {c.state}</p>
                </div>
              ))}
            </div>
          </Card>

          {dec && <DecisionDetalle d={dec} youUid={youUid} onClose={() => setOpenDecision(null)} />}

          <Card title="En vivo">
            {feed.length === 0 ? (
              <p className="text-sm text-muted">Sin movimientos todavía. Cargá un escenario o tocá "Ejecutar ahora".</p>
            ) : (
              <ul className="divide-y divide-line" data-testid="en-vivo">
                {feed.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 py-2.5 text-[15px]">
                    <span className="w-[72px] shrink-0 text-sm text-muted tabular-nums">{new Date(f.at).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span>
                    <ActorChip kind={f.uid && f.uid === youUid ? 'you' : f.actor} />
                    <span className="min-w-0 flex-1 text-ink">
                      {f.text}
                      {f.decisionId && (
                        <button type="button" className="ml-2 cursor-pointer text-brand underline" onClick={() => setOpenDecision(f.decisionId!)}>Ver por qué</button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-xs text-muted">"Virtual" = jugador de prueba que contesta solo (su decisión es simulada). Los avisos, las reservas, el candado contra duplicados y los números son reales.</p>
        </div>
      </div>
    </div>
  );
};
