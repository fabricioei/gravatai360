# Regras de IPTU — formato `g360.iptu/v1`

O simulador de IPTU não traz nenhum valor de Gravataí no código. Ele usa uma regra cadastrada em
**/admin/impostos** e publicada depois de conferida na lei.

## Fluxo

1. Monte o arquivo JSON a partir da legislação vigente:
   - planta genérica de valores;
   - valores do m² de construção;
   - fatores;
   - alíquotas;
   - descontos.
2. Em /admin/impostos, envie o arquivo. O sistema valida o formato e cadastra uma nova versão como
   "Aguardando revisão".
3. Confira cada número contra a lei (o link da base legal aparece na lista). Clique em **Publicar**.
   - Publicar arquiva a versão publicada anterior do mesmo exercício.
   - Tudo fica na auditoria.
4. O simulador e a página /impostos/iptu passam a usar a versão publicada mais recente.

Permissões: cadastrar exige `content.edit`; publicar exige `content.publish`. As duas exigem MFA.

## Modelo de cálculo

```
valor venal do terreno    = área do terreno × valor do m² da zona × fatores do terreno
valor venal da construção = área construída × valor do m² do padrão × fatores da construção
valor venal               = terreno + construção
imposto                   = valor venal × alíquota do uso
final                     = max(imposto, mínimo) − desconto à vista (se houver)
```

A alíquota é aplicada de um de dois jeitos:

- `rateMode: "whole"`: a faixa em que o valor venal cai define a alíquota de todo o valor.
- `rateMode: "marginal"`: progressiva, cada parte do valor paga a alíquota da sua faixa.

Se a lei de Gravataí usar um modelo diferente (por exemplo, fatores que dependem da área), o motor precisa
ser ampliado antes de publicar. **Não force a lei a caber no formato.**

O cálculo é feito em centavos, sem ponto flutuante. O código está em `packages/shared/src/iptu.ts`.

## Estrutura

```jsonc
{
  "format": "g360.iptu/v1",
  "fiscalYear": 2027,
  "name": "IPTU 2027 — Lei Complementar nº …",
  "legalBasis": "Lei Complementar nº …/…, arts. …",
  "legalBasisUrl": "https://…", // página oficial com o texto da lei
  "effectiveFrom": "2027-01-01",
  "zones": [{ "key": "z1", "label": "Zona 1 — Centro", "landValuePerM2": "350.00" }],
  "buildingStandards": [{ "key": "medio", "label": "Médio", "valuePerM2": "1800.00" }],
  "factors": [
    {
      "key": "esquina",
      "label": "Terreno de esquina",
      "applies": "land", // land | building
      "options": [
        { "key": "nao", "label": "Não", "factor": "1" },
        { "key": "sim", "label": "Sim", "factor": "1.1" },
      ],
    },
  ],
  "rateMode": "whole", // whole | marginal
  "rates": {
    "RESIDENTIAL": [{ "upTo": "150000.00", "rate": "0.006" }, { "rate": "0.008" }],
    "NON_RESIDENTIAL": [{ "rate": "0.012" }],
    "VACANT_LAND": [{ "rate": "0.02" }],
  },
  "minimumTax": "40.00", // opcional
  "singlePaymentDiscount": "0.10", // opcional (10%)
  "notes": ["Não inclui a taxa de coleta de lixo cobrada no mesmo carnê."],
}
```

Valores monetários e alíquotas vão como texto com ponto decimal. Assim não há arredondamento ao ler o arquivo.
Só a última faixa de cada uso pode ficar sem `upTo`, e os limites precisam ser crescentes.

## Planta de valores da LC nº 16/2026 (anexo por rua)

O anexo da lei, com o preço do m² de cada trecho de rua, só é publicado em .docx no Dropbox,
com o link na página da lei no Portal de Legislação. Antes de importar, confira o formato real no VPS:

```sh
C="docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps -T worker"
# 1. Acha o link do anexo na página da lei
$C pnpm -s planta:ler "https://gravatai.cespro.com.br/visualizarDiploma.php?cdMunicipio=7545&cdDiploma=20260016&NroLei=016"
# 2. Lê o anexo (cole o link do Dropbox achado acima) e mostra as tabelas
$C pnpm -s planta:ler "<link do Dropbox>" > planta-formato.txt
```

O comando só lê: não grava nada no banco.
