/**
 * Fotos de Gravataí com licença livre (Wikimedia Commons), usadas nas páginas públicas.
 * Cada foto leva o crédito do autor e a licença. Só paisagens e prédios: nenhuma pessoa identificável.
 * Arquivos gerados a partir do original em alta resolução, em public/fotos/: AVIF e WebP em várias larguras
 * (o navegador escolhe pelo tamanho da tela e pela densidade de pixels).
 */
export interface CityPhoto {
  /** Prefixo do arquivo em /fotos/ (sem a largura). */
  file: string;
  widths: number[];
  width: number;
  height: number;
  alt: string;
  caption: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
}

const BY_SA_3_BR = "https://creativecommons.org/licenses/by-sa/3.0/br/deed.pt_BR";

export const CITY_PHOTOS = {
  itacolomi: {
    file: "itacolomi",
    widths: [960, 1920],
    width: 1920,
    height: 671,
    alt: "Vista do alto do Morro do Itacolomi: mata em primeiro plano, a pedra do Itacolomi e os campos e bairros de Gravataí até o horizonte.",
    caption: "Vista do Morro do Itacolomi, em Gravataí.",
    author: "Danielgp",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.pt_BR",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Panor%C3%A2mica_vista_Itacolomi_Gravata%C3%AD_RS.JPG",
  },
  camara: {
    file: "camara",
    widths: [640, 1200],
    width: 1200,
    height: 900,
    alt: "Prédio amarelo da Câmara de Vereadores de Gravataí, com janelas de vidro arredondadas e uma palmeira na entrada.",
    caption: "Câmara de Vereadores de Gravataí.",
    author: "Paulo rsmenezes",
    license: "CC BY-SA 3.0 BR",
    licenseUrl: BY_SA_3_BR,
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:C%C3%A2mara_de_vereadores_de_Gravata%C3%AD_001.JPG",
  },
  ponte: {
    file: "ponte-rio-gravatai",
    widths: [640, 1200],
    width: 1200,
    height: 900,
    alt: "Estrada sobre a ponte do Rio Gravataí, com árvores dos dois lados e céu azul.",
    caption: "Ponte sobre o Rio Gravataí, na RS-118.",
    author: "Paulo rsmenezes",
    license: "CC BY-SA 3.0 BR",
    licenseUrl: BY_SA_3_BR,
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Ponte_sobre_o_Rio_Gravata%C3%AD.JPG",
  },
  praca: {
    file: "praca-borges",
    widths: [640, 1200],
    width: 1200,
    height: 900,
    alt: "Praça Borges de Medeiros, no Centro de Gravataí, com árvores grandes, carros estacionados e prédios antigos ao fundo.",
    caption: "Praça Borges de Medeiros, no Centro.",
    author: "Paulo rsmenezes",
    license: "CC BY-SA 3.0 BR",
    licenseUrl: BY_SA_3_BR,
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Pra%C3%A7a_Borges_de_Medeiros_004.JPG",
  },
} satisfies Record<string, CityPhoto>;

export type PhotoFormat = "avif" | "webp";
export const photoSrc = (p: CityPhoto, w: number, fmt: PhotoFormat = "webp") =>
  `/fotos/${p.file}-${w}.${fmt}`;
export const photoSrcSet = (p: CityPhoto, fmt: PhotoFormat = "webp") =>
  p.widths.map((w) => `${photoSrc(p, w, fmt)} ${w}w`).join(", ");
