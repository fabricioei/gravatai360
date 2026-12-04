import { Button } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { DEFAULT_CAMPAIGN, getSetting } from "@/lib/resgate";
import { saveCampaignSettings } from "../../resgate-actions";
import { Field, RescueAdminHeader, field } from "../ui";

export const metadata = { title: "Configurações · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Settings() {
  await requirePermission("settings.manage", "/admin/resgate/configuracoes");
  const c = await getSetting("campaign", DEFAULT_CAMPAIGN);
  return (
    <div className="space-y-8">
      <RescueAdminHeader current="/admin/resgate/configuracoes" />
      <form action={saveCampaignSettings} className="grid max-w-3xl gap-5">
        <label className="flex items-start gap-3 text-sm font-medium">
          <input
            type="checkbox"
            name="published"
            defaultChecked={c.published}
            className="mt-0.5 size-5"
          />
          <span>
            Campanha visível no site
            <span className="block font-normal text-muted-foreground">
              Desligada, as páginas da campanha somem para o público (a equipe continua vendo) e
              nada novo é recebido. Links de confirmação e de revogação continuam funcionando.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            name="petitionOpen"
            defaultChecked={c.petitionOpen}
            className="size-5"
          />
          Abaixo-assinado recebendo novas assinaturas
        </label>
        <fieldset className="grid gap-4 rounded-[1.5rem] bg-muted p-5">
          <legend className="px-1 text-sm font-semibold">Foto da primeira dobra (opcional)</legend>
          <p className="text-sm text-muted-foreground">
            Só fotos reais com autorização de uso das equipes e das pessoas que aparecem. Sem foto,
            a primeira dobra fica só com texto.
          </p>
          <Field label="Endereço da foto (https)">
            <input
              name="heroImageUrl"
              type="url"
              defaultValue={c.heroImageUrl ?? ""}
              className={field}
            />
          </Field>
          <Field label="Descrição da foto (leitores de tela)">
            <input
              name="heroImageAlt"
              maxLength={200}
              defaultValue={c.heroImageAlt ?? ""}
              className={field}
            />
          </Field>
          <Field
            label="Crédito e autorização"
            hint="Ex.: Foto: CVSR-RS, uso autorizado em 05/12/2026"
          >
            <input
              name="heroImageCredit"
              maxLength={120}
              defaultValue={c.heroImageCredit ?? ""}
              className={field}
            />
          </Field>
        </fieldset>
        <fieldset className="grid gap-4 rounded-[1.5rem] bg-muted p-5">
          <legend className="px-1 text-sm font-semibold">Campanha parceira</legend>
          <Field
            label="Link"
            hint="Os apoios de lá não são somados aqui (evita contar duas vezes)."
          >
            <input
              name="partnerUrl"
              type="url"
              defaultValue={c.partnerUrl ?? ""}
              className={field}
            />
          </Field>
          <Field label="Nome exibido">
            <input
              name="partnerLabel"
              maxLength={80}
              defaultValue={c.partnerLabel ?? ""}
              className={field}
            />
          </Field>
        </fieldset>
        <div>
          <Button type="submit">Salvar configurações</Button>
        </div>
      </form>
    </div>
  );
}
