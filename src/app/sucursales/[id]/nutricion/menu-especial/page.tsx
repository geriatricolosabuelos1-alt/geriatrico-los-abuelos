import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/Sidebar";
import { HojaMenuEspecial } from "@/components/HojaMenuEspecial";
import { TarjetaMenuEspecial } from "@/components/EditorMenuEspecial";
import { obtenerMenusEspeciales } from "@/app/sucursales/[id]/nutricion/menu-especial/actions";
import { hoyArgentina } from "@/lib/fechas";
import { nombrePeriodo, sumarMeses } from "@/lib/nutricion";
import type { Perfil, RolUsuario } from "@/lib/types";

type Params = { id: string };

const ROLES_EDITAN: RolUsuario[] = ["admin", "gerente_sede", "medico", "nutricionista"];

const BOTON_MES =
  "rounded-lg border border-edge px-3 py-1.5 text-xs font-medium text-ink-soft hover:border-brass hover:text-ink";

export default async function MenuEspecialPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const { id } = await params;
  const { mes } = await searchParams;
  const mesActual = hoyArgentina().slice(0, 7);
  const periodo = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : mesActual;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: perfil }, { data: sucursal }, { data: residentes }, menus] = await Promise.all([
    supabase.from("perfiles").select("id, nombre_completo, rol, sucursal_id, activo").eq("id", user!.id).single<Perfil>(),
    supabase
      .from("sucursales")
      .select("id, nombre, direccion")
      .eq("id", id)
      .single<{ id: string; nombre: string; direccion: string | null }>(),
    supabase
      .from("residentes")
      .select("id, nombre, apellido")
      .eq("sucursal_id", id)
      .eq("activo", true)
      .order("apellido")
      .returns<{ id: string; nombre: string; apellido: string }[]>(),
    obtenerMenusEspeciales(id, periodo),
  ]);

  if (!sucursal || !perfil) notFound();
  const listaResidentes = (residentes ?? []).map((r) => ({ id: r.id, nombre: `${r.apellido}, ${r.nombre}` }));

  return (
    <div className="flex min-h-screen w-full">
      <Sidebar
        perfil={perfil!}
        activo={{ tipo: "sucursal", sucursalId: id, seccion: "nutricion", subseccion: "menu-especial", area: "medicina" }}
      />
      <main className="flex-1 space-y-6 px-9 py-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brass">{sucursal!.nombre}</p>
          <h1 className="font-display text-[32px] font-semibold text-ink">Menú especial</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Adecuaciones del menú general para pacientes diabéticos y con sobrepeso/obesidad. Cada ficha se puede
            editar, asignar a los pacientes que la tienen indicada e imprimir. Cada mes tiene su ficha: se copia
            la del mes anterior o se edita.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-edge bg-card px-5 py-3">
          <a href={`/sucursales/${id}/nutricion/menu-especial?mes=${sumarMeses(periodo, -1)}`} className={BOTON_MES}>
            ← {nombrePeriodo(sumarMeses(periodo, -1))}
          </a>
          <form className="flex items-center gap-2">
            <input
              type="month"
              name="mes"
              defaultValue={periodo}
              className="rounded-lg border border-edge bg-panel-deep px-2 py-1.5 text-sm text-ink"
            />
            <button type="submit" className={BOTON_MES}>
              Ver
            </button>
          </form>
          <a href={`/sucursales/${id}/nutricion/menu-especial?mes=${sumarMeses(periodo, 1)}`} className={BOTON_MES}>
            {nombrePeriodo(sumarMeses(periodo, 1))} →
          </a>
          <p className="ml-auto text-sm font-semibold text-ink">{nombrePeriodo(periodo)}</p>
        </div>
        {menus.map((m) => (
          <TarjetaMenuEspecial
            key={`${m.tipo}-${m.periodo}-${m.updated_at}`}
            sucursalId={id}
            menu={m}
            residentes={listaResidentes}
            puedeEditar={ROLES_EDITAN.includes(perfil!.rol)}
          >
            <HojaMenuEspecial menu={m} sedeNombre={sucursal!.nombre} sedeDireccion={sucursal!.direccion} />
          </TarjetaMenuEspecial>
        ))}
      </main>
    </div>
  );
}
