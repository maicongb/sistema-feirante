FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# ng build + verificação do orçamento de bundle (REQ-23)
RUN npm run build

FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY cabecalhos-de-seguranca.conf /etc/nginx/snippets/cabecalhos-de-seguranca.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
