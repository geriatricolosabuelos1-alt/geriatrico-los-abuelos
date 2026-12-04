"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  MENU_ESPECIAL_BASE,
  TIPOS_MENU_ESPECIAL,
  type ContenidoMenuEspecial,
  type MenuEspecial,
  type PacienteMenuEspecial,
  type TipoMenuEspecial,
} from "@/lib/menuEspecial";

const PERIODO = /^\d{4}-\d{2}$/;

type FilaMenu = {
  tipo: TipoMenuEspecial;
  periodo: string;
  contenido: ContenidoMenuEspecial;
  pacientes: PacienteMenuEspecial[];
  updated_at: string;
};

// Las dos fichas de la sede para un mes. Si ese mes todavía no se guardó, se muestra la del
// último mes anterior (para copiarla o editarla) o, si nunca se cargó, el contenido base.
export async function obtenerMenusEspeciales(sucursalId: string, periodo: string): Promise<MenuEspecial[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("menus_especiales")
    .select("tipo, periodo, contenido, pacientes, updated_at")
    .eq("sucursal_id", sucursalId)
    .lte("periodo", periodo)
    .order("periodo", { ascending: false })
    .returns<FilaMenu[]>();
  return TIPOS_MENU_ESPECIAL.map((tipo) => {
    const ultima = (data ?? []).find((m) => m.tipo === tipo);
    if (ultima?.periodo === periodo) return { ...ultima, guardado: true, origen: periodo };
    if (ultima) {
      return {
        tipo,
        periodo,
        contenido: ultima.contenido,
        pacientes: ultima.pacientes,
        updated_at: null,
        guardado: false,
        origen: ultima.periodo,
      };
    }
    return {
      tipo,
      periodo,
      contenido: MENU_ESPECIAL_BASE[tipo],
      pacientes: [],
      updated_at: null,
      guardado: false,
      origen: null,
    };
  });
}

// Guarda la ficha de ese mes (la crea si es la primera vez: así se copia la del mes anterior).
export async function guardarMenuEspecial(
  sucursalId: string,
  tipo: TipoMenuEspecial,
  periodo: string,
  contenido: ContenidoMenuEspecial,
  pacientes: PacienteMenuEspecial[],
): Promise<{ error: string | null }> {
  if (!TIPOS_MENU_ESPECIAL.includes(tipo)) return { error: "Tipo de menú inválido." };
  if (!PERIODO.test(periodo)) return { error: "Falta el mes de la ficha." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("menus_especiales")
    .upsert(
      {
        sucursal_id: sucursalId,
        tipo,
        periodo,
        contenido,
        pacientes,
        actualizado_por: user?.id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "sucursal_id,tipo,periodo" },
    )
    .select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: "No tenés permiso para modificar esta ficha." };

  revalidatePath(`/sucursales/${sucursalId}/nutricion/menu-especial`);
  return { error: null };
}
