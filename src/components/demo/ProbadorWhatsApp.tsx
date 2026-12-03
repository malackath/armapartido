// Probador de WhatsApp del centro de control: escribe como "Vos" y muestra lo que contestaría Armá Partido.
// Ejecuta la misma lógica que el puente real (procesarEntrada en el servidor): los "Me sumo" y los pedidos son reales.
// No pasa por Meta ni manda nada a ningún teléfono, y lo dice en pantalla.
import React, { useRef, useState } from 'react';
import { demoWhatsapp, type WaMensaje } from '../../services/demoService';

type Linea = { de: 'vos' | 'app'; m: WaMensaje };

export const ProbadorWhatsApp: React.FC<{ clubId: string; onToast: (m: string) => void }> = ({ clubId, onToast }) => {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [texto, setTexto] = useState('');
  const [busy, setBusy] = useState(false);
  const fin = useRef<HTMLDivElement>(null);

  const mandar = async (p: { texto?: string; botonId?: string; titulo?: string }) => {
    if (busy) return;
    setBusy(true);
    setLineas((l) => [...l, { de: 'vos', m: { tipo: 'text', texto: p.titulo ?? p.texto ?? '' } }]);
    setTexto('');
    try {
      const r = await demoWhatsapp(clubId, { texto: p.texto, botonId: p.botonId });
      setLineas((l) => [...l, ...r.enviar.map((m) => ({ de: 'app' as const, m }))]);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'No se pudo.');
    } finally {
      setBusy(false);
      setTimeout(() => fin.current?.scrollIntoView({ block: 'nearest' }), 50);
    }
  };

  return (
    <div data-testid="probador-whatsapp">
      <p className="mb-2 text-xs text-muted">Escribís como Martín. Lo que pasa es real (reservas, avisos, decisiones); el mensaje no viaja por WhatsApp porque el puente con el número todavía no está conectado.</p>
      <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl bg-[#efeae2] p-3">
        {lineas.length === 0 && <p className="text-center text-xs text-muted">Probá "hola" o "quiero jugar hoy a las 19".</p>}
        {lineas.map((l, i) => (
          <div key={i} className={`flex ${l.de === 'vos' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-line shadow-sm ${l.de === 'vos' ? 'bg-[#d9fdd3]' : 'bg-white'}`}>
              {l.m.texto}
              {l.de === 'app' && l.m.botones?.length ? (
                <div className="mt-2 grid gap-1">
                  {l.m.botones.map((b) => (
                    <button key={b.id} type="button" disabled={busy} onClick={() => mandar({ botonId: b.id, titulo: b.titulo })} className="cursor-pointer rounded-lg border border-line py-1.5 text-center text-sm font-semibold text-brand hover:bg-mist disabled:opacity-50">
                      {b.titulo}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        <div ref={fin} />
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim()) void mandar({ texto: texto.trim() });
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribí un mensaje" aria-label="Mensaje de WhatsApp" className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm" />
        <button type="submit" disabled={busy || !texto.trim()} className="cursor-pointer rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50">Enviar</button>
      </form>
    </div>
  );
};
