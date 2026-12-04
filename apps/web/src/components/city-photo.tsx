import { CITY_PHOTOS, photoSrc, photoSrcSet, type CityPhoto } from "@/lib/city-photos";

/** Crédito curto da foto: autor, licença e link para o original. */
export function PhotoCredit({ photo, className = "" }: { photo: CityPhoto; className?: string }) {
  return (
    <span className={`text-xs text-muted-foreground ${className}`}>
      Foto:{" "}
      <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
        {photo.author}
      </a>{" "}
      / Wikimedia Commons,{" "}
      <a
        href={photo.licenseUrl}
        target="_blank"
        rel="license noopener noreferrer"
        className="underline"
      >
        {photo.license}
      </a>
    </span>
  );
}

/**
 * Foto da cidade com proporção fixa (sem salto de layout), carregamento preguiçoso por padrão
 * e crédito do autor na legenda.
 */
export function CityPhotoFigure({
  name,
  sizes,
  priority = false,
  className = "",
  imgClassName = "aspect-[4/3]",
  caption = true,
}: {
  name: keyof typeof CITY_PHOTOS;
  sizes: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
  caption?: boolean;
}) {
  const p: CityPhoto = CITY_PHOTOS[name];
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- arquivos já otimizados em /fotos */}
      <img
        src={photoSrc(p, p.widths[p.widths.length - 1]!)}
        srcSet={photoSrcSet(p)}
        sizes={sizes}
        width={p.width}
        height={p.height}
        alt={p.alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className={`w-full rounded-[1.25rem] bg-muted object-cover sm:rounded-[1.75rem] ${imgClassName}`}
      />
      {caption && (
        <figcaption className="mt-2.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{p.caption}</span>
          <PhotoCredit photo={p} />
        </figcaption>
      )}
    </figure>
  );
}
