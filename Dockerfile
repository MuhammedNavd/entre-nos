# Build the API.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY services/EntreNos.Api/EntreNos.Api.csproj services/EntreNos.Api/
RUN dotnet restore services/EntreNos.Api/EntreNos.Api.csproj

COPY shared ./shared
COPY services ./services
RUN dotnet publish services/EntreNos.Api/EntreNos.Api.csproj -c Release -o /app --no-restore

# Run it.
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
ENV ASPNETCORE_URLS=http://0.0.0.0:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
COPY --from=build /app .
ENTRYPOINT ["dotnet", "EntreNos.Api.dll"]
