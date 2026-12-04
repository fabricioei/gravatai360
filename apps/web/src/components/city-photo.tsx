import { CITY_PHOTOS, photoSrc, photoSrcSet, type CityPhoto } from "@/lib/city-photos";

/** Crédito curto da foto: autor, licença e link para o original. */
export function PhotoCredit({ photo, className = "" }: { photo: CityPhoto; className?: string }) {
  return (
    <span className={`text-xs ${className || "text-muted-foreground"}`}>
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

/** A foto em AVIF (menor) com WebP de reserva, em várias larguras. */
export function CityPicture({
  photo,
  sizes,
  portraitSizes = "100vw",
  priority = false,
  className = "",
  alt,
}: {
  photo: CityPhoto;
  sizes: string;
  /** Tamanho na tela estreita, para o recorte em retrato (quando a foto tem um). */
  portraitSizes?: string;
  priority?: boolean;
  className?: string;
  /** Texto alternativo; "" quando a foto é decorativa (ex.: dentro de um link com título). */
  alt?: string;
}) {
  const largest = photo.widths[photo.widths.length - 1]!;
  return (
    <picture>
      {photo.portrait && (
        <>
          <source
            media="(max-width: 39.99rem)"
            type="image/avif"
            srcSet={photoSrcSet(photo.portrait, "avif")}
            sizes={portraitSizes}
          />
          <source
            media="(max-width: 39.99rem)"
            type="image/webp"
            srcSet={photoSrcSet(photo.portrait)}
            sizes={portraitSizes}
          />
        </>
      )}
      <source type="image/avif" srcSet={photoSrcSet(photo, "avif")} sizes={sizes} />
      <img
        src={photoSrc(photo, largest)}
        srcSet={photoSrcSet(photo)}
        sizes={sizes}
        width={photo.width}
        height={photo.height}
        alt={alt ?? photo.alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding={priority ? "sync" : "async"}
        className={className}
      />
    </picture>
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
      <CityPicture
        photo={p}
        sizes={sizes}
        priority={priority}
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
