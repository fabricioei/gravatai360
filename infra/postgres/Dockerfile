# PostgreSQL 16 + pgvector + PostGIS 3 (+ openssl para backups criptografados)
# Base Debian bookworm mantida pelo pgvector; PostGIS vem do repositório oficial PGDG já configurado na imagem.
# (A imagem postgis/postgis:16-3.5 usa bullseye, cujo repositório PGDG foi arquivado e não instala mais pacotes.)
FROM pgvector/pgvector:pg16-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      postgresql-16-postgis-3 postgresql-16-postgis-3-scripts openssl \
 && rm -rf /var/lib/apt/lists/*
COPY init.sql /docker-entrypoint-initdb.d/20-extensions.sql
