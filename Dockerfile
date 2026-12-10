# The production image: the API, and the frontend it serves, in one container.
# specs/010-production-deployment/research.md R2 explains the shape.
#
# Build it from the repository root, with the host's network, against an API
# that is already running (see the web-build stage):
#
#   docker build --network host \
#     --build-arg VOXLIB_API_ORIGIN=http://localhost:5080 \
#     --build-arg VOXLIB_SITE_ORIGIN=https://example.test \
#     --build-arg SOURCE_REVISION=<sha> .

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api-build
WORKDIR /src
COPY global.json ./
COPY backend ./backend
RUN dotnet publish backend/src/VoxLib.Api -c Release -o /out

# The frontend is a static build, but it is prerendered by reading the catalogue
# from a running API, so this stage reaches out to one. That is why the image has
# to be built with `--network host`: inside an ordinary build container,
# `localhost` is the container and the API the workflow started is not there.
# The origins are build arguments because the pages carry them (og:url, the
# sitemap), so an image is built for one environment.
FROM node:25 AS web-build
ARG VOXLIB_API_ORIGIN=http://localhost:5080
ARG VOXLIB_SITE_ORIGIN=http://localhost:5173
ENV CI=true
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile
COPY frontend frontend
RUN pnpm --filter frontend build

# `-extra` and not the plain chiseled image: it carries ICU and the time zone
# database. Without ICU the runtime falls back to invariant globalization, which
# changes culture-sensitive string handling in a Ukrainian-language application.
# There is no shell, so the release step is this same binary run with a verb.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra AS runtime
ARG SOURCE_REVISION
WORKDIR /app
COPY --from=api-build /out ./
COPY --from=web-build /src/frontend/build/client ./site
ENV Site__Root=/app/site \
    ASPNETCORE_HTTP_PORTS=8080 \
    SOURCE_REVISION=$SOURCE_REVISION
EXPOSE 8080
# The image's own non-root user.
USER $APP_UID
ENTRYPOINT ["dotnet", "VoxLib.Api.dll"]
