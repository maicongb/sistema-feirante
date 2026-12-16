#!/bin/sh
# Prepara um servidor Ubuntu ou Debian novo para o sistema (o "antes" do docs/operacao.md, seção 1). Roda como root.
# Três etapas, nesta ordem, e uma conferência. Cada uma pode ser repetida sem estragar nada:
#
#   sh deploy/scripts/preparar-servidor.sh preparar <usuario>
#       Atualiza o sistema; instala git, curl, gnupg, cron, ufw e as atualizações automáticas de segurança (com
#       reinício às 05:30 quando uma atualização pedir); fuso America/Sao_Paulo; cria o usuário de trabalho com a
#       mesma chave SSH do root; 2 GB de swap; Docker; firewall só com SSH, 80 e 443; pastas de backup e de log.
#   sh deploy/scripts/preparar-servidor.sh fechar-ssh <usuario>
#       SSH só com chave e sem root. Rode só DEPOIS de entrar como <usuario> numa outra janela.
#   sh deploy/scripts/preparar-servidor.sh agendar <usuario>
#       Agenda o backup (04:30) e a verificação LGPD (04:45) em /etc/cron.d/feira, com log em /var/log/feira.
#       Rode depois da primeira implantação (o .env precisa existir).
#   sh deploy/scripts/preparar-servidor.sh conferir
#       Mostra as portas abertas, o firewall, o SSH e as atualizações automáticas (gate de piloto, INC-03). Só lê.
#
# Nenhum segredo passa por aqui: o .env continua sendo criado à mão pelo docs/operacao.md, seção 1.
set -eu

DEPLOY_DIR=$(cd "$(dirname "$0")/.." && pwd)
REPO_DIR=$(cd "$DEPLOY_DIR/.." && pwd)
BACKUP_DIR=/var/backups/feira
LOG_DIR=/var/log/feira
SWAP=/swapfile

uso() {
  sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

passo() { printf '\n== %s ==\n' "$*"; }
aviso() { printf 'ATENÇÃO: %s\n' "$*" >&2; }

exigir_root() {
  [ "$(id -u)" = 0 ] || { echo "Rode como root (ou com sudo)." >&2; exit 2; }
}

exigir_usuario_valido() {
  case "${1:-}" in
    ""|root) echo "Informe o nome do usuário de trabalho (não root), por exemplo: operador" >&2; exit 2 ;;
  esac
  printf '%s' "$1" | grep -qE '^[a-z][a-z0-9_-]{0,30}$' \
    || { echo "Nome de usuário inválido: use letras minúsculas, números, - ou _, começando por letra." >&2; exit 2; }
}

casa_de() { getent passwd "$1" | cut -d: -f6; }

tem_chave() { [ -s "$(casa_de "$1")/.ssh/authorized_keys" ]; }

preparar() {
  usuario=$1
  exigir_root
  exigir_usuario_valido "$usuario"
  command -v apt-get > /dev/null || { echo "Este script é para Ubuntu ou Debian (apt-get)." >&2; exit 2; }
  export DEBIAN_FRONTEND=noninteractive

  passo "Atualizando o sistema e instalando as ferramentas"
  apt-get update
  apt-get -y upgrade
  apt-get install -y git curl ca-certificates gnupg cron ufw unattended-upgrades openssl

  passo "Fuso horário e relógio"
  timedatectl set-timezone America/Sao_Paulo
  timedatectl set-ntp true 2> /dev/null || aviso "não consegui ligar a sincronização do relógio; confira com: timedatectl"

  passo "Usuário de trabalho: $usuario"
  if ! id "$usuario" > /dev/null 2>&1; then
    adduser --disabled-password --gecos "" "$usuario"
  fi
  usermod -aG sudo "$usuario"
  case "$(passwd -S "$usuario" | awk '{print $2}')" in
    L|NP)
      if [ -t 0 ]; then
        echo "Crie a senha de $usuario. Ela não serve para entrar pelo SSH, só para o comando sudo."
        passwd "$usuario"
      else
        aviso "$usuario está sem senha; rode depois: passwd $usuario (ela é pedida pelo sudo)"
      fi
      ;;
  esac
  casa=$(casa_de "$usuario")
  if ! tem_chave "$usuario"; then
    if [ -s /root/.ssh/authorized_keys ]; then
      install -d -m 700 -o "$usuario" -g "$usuario" "$casa/.ssh"
      install -m 600 -o "$usuario" -g "$usuario" /root/.ssh/authorized_keys "$casa/.ssh/authorized_keys"
      echo "Chave SSH do root copiada para $usuario."
    else
      aviso "o root não tem chave SSH. Ponha a sua chave pública em $casa/.ssh/authorized_keys antes de fechar o SSH."
    fi
  fi

  passo "Memória extra em disco (swap)"
  if [ -n "$(swapon --show --noheadings 2> /dev/null)" ]; then
    echo "Já existe swap."
  else
    [ -f "$SWAP" ] || fallocate -l 2G "$SWAP" 2> /dev/null || dd if=/dev/zero of="$SWAP" bs=1M count=2048
    chmod 600 "$SWAP"
    mkswap "$SWAP" > /dev/null
    swapon "$SWAP"
    grep -q "^$SWAP " /etc/fstab || echo "$SWAP none swap sw 0 0" >> /etc/fstab
    echo "Swap de 2 GB ligado."
  fi

  passo "Docker"
  if ! command -v docker > /dev/null; then
    # Instalador oficial do Docker (repositório apt da própria Docker).
    curl -fsSL https://get.docker.com -o /tmp/instalar-docker.sh
    sh /tmp/instalar-docker.sh
    rm -f /tmp/instalar-docker.sh
  fi
  systemctl enable --now docker
  usermod -aG docker "$usuario"
  versao=$(docker compose version --short 2> /dev/null | sed 's/^v//')
  maior=$(printf '%s' "$versao" | cut -d. -f1)
  menor=$(printf '%s' "$versao" | cut -d. -f2)
  if [ -z "$versao" ] || [ "${maior:-0}" -lt 2 ] || { [ "$maior" = 2 ] && [ "${menor:-0}" -lt 24 ]; }; then
    aviso "o Docker Compose precisa ser 2.24 ou mais novo (agora: ${versao:-não encontrado})."
  else
    echo "Docker Compose $versao."
  fi

  passo "Pastas do sistema, do backup e dos logs"
  install -d -m 700 -o "$usuario" -g "$usuario" "$BACKUP_DIR"
  install -d -m 750 -o "$usuario" -g "$usuario" "$LOG_DIR"
  # O repositório costuma ser clonado como root no primeiro acesso: passa a ser do usuário de trabalho.
  case "$REPO_DIR" in
    /root|/root/*) aviso "o repositório está em $REPO_DIR, que o $usuario não enxerga. Clone em /opt/feira (docs/operacao.md)." ;;
    *) chown -R "$usuario:$usuario" "$REPO_DIR" ;;
  esac

  passo "Firewall: só SSH, 80 e 443"
  ufw allow OpenSSH > /dev/null
  ufw allow 80/tcp > /dev/null
  ufw allow 443/tcp > /dev/null
  ufw --force enable > /dev/null
  ufw status

  passo "Atualizações automáticas de segurança"
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'FIM'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
FIM
  # Reinicia sozinho às 05:30 só quando uma atualização pedir (depois do backup das 04:30 e da conferência das
  # 04:45). Os contêineres voltam sozinhos (restart: unless-stopped).
  cat > /etc/apt/apt.conf.d/52feira-reinicio <<'FIM'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "05:30";
FIM
  systemctl enable --now unattended-upgrades > /dev/null 2>&1 || aviso "não consegui ligar o serviço unattended-upgrades"
  echo "Ligadas."

  cat <<FIM

Servidor preparado. Próximos passos:
  1. NUMA OUTRA JANELA, sem fechar esta, entre como $usuario:  ssh $usuario@<IP do servidor>
  2. Deu certo? Feche o SSH para root e senha:  sh $DEPLOY_DIR/scripts/preparar-servidor.sh fechar-ssh $usuario
  3. Como $usuario, crie o .env e implante (docs/operacao.md, seção 1).
  4. Depois da primeira implantação:  sudo sh $DEPLOY_DIR/scripts/preparar-servidor.sh agendar $usuario
FIM
}

fechar_ssh() {
  usuario=$1
  exigir_root
  exigir_usuario_valido "$usuario"
  id "$usuario" > /dev/null 2>&1 || { echo "O usuário $usuario não existe. Rode primeiro: preparar $usuario" >&2; exit 2; }
  tem_chave "$usuario" || {
    echo "$usuario não tem chave SSH em $(casa_de "$usuario")/.ssh/authorized_keys. Fechar agora deixaria você de fora." >&2
    exit 2
  }
  grep -qsE '^[[:space:]]*Include[[:space:]]+/etc/ssh/sshd_config\.d/' /etc/ssh/sshd_config \
    || aviso "o /etc/ssh/sshd_config não inclui a pasta sshd_config.d; confira depois com: sshd -T | grep -i -e permitroot -e password"
  conf=/etc/ssh/sshd_config.d/10-feira-seguro.conf
  # O nome começa com 10 para valer antes de arquivos do provedor (por exemplo 50-cloud-init.conf): no SSH, o primeiro
  # valor lido é o que vale.
  cat > "$conf" <<'FIM'
# Gerado por deploy/scripts/preparar-servidor.sh fechar-ssh
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
FIM
  if ! sshd -t; then
    rm -f "$conf"
    echo "A configuração do SSH não passou no teste; nada foi mudado." >&2
    exit 1
  fi
  systemctl restart ssh 2> /dev/null || systemctl restart sshd
  echo "SSH fechado: sem root e sem senha, só com chave. NÃO feche esta janela antes de entrar de novo como $usuario numa outra."
}

agendar() {
  usuario=$1
  exigir_root
  exigir_usuario_valido "$usuario"
  id "$usuario" > /dev/null 2>&1 || { echo "O usuário $usuario não existe. Rode primeiro: preparar $usuario" >&2; exit 2; }
  [ -f "$DEPLOY_DIR/.env" ] || { echo "Falta $DEPLOY_DIR/.env: faça a primeira implantação antes (docs/operacao.md)." >&2; exit 2; }
  install -d -m 750 -o "$usuario" -g "$usuario" "$LOG_DIR"
  # Horário do servidor (America/Sao_Paulo, acertado no preparar): backup depois da anonimização das 03:30 e da
  # limpeza de comprovantes das 03:45, que o backend faz sozinho.
  cat > /etc/cron.d/feira <<FIM
# Gerado por deploy/scripts/preparar-servidor.sh agendar. Ver docs/operacao.md, seção 3.
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 4 * * * $usuario cd $DEPLOY_DIR && ./scripts/backup.sh >> $LOG_DIR/backup.log 2>&1
45 4 * * * $usuario cd $DEPLOY_DIR && ./scripts/verificar-lgpd.sh >> $LOG_DIR/lgpd.log 2>&1
FIM
  chmod 644 /etc/cron.d/feira
  cat > /etc/logrotate.d/feira <<FIM
$LOG_DIR/*.log {
	weekly
	rotate 8
	compress
	missingok
	notifempty
	su $usuario $usuario
}
FIM
  echo "Agendado: backup às 04:30 e verificação LGPD às 04:45 (log em $LOG_DIR)."
}

conferir() {
  passo "Portas abertas para fora (só 22, 80 e 443)"
  ss -tlnH 2> /dev/null | awk '{print $4}' | grep -vE '^(127\.|\[::1\]|::1)' | sort -u || true
  passo "Firewall"
  ufw status 2> /dev/null || echo "ufw não encontrado"
  passo "SSH"
  sshd -T 2> /dev/null | grep -iE '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication) ' \
    || echo "não consegui ler a configuração do SSH (rode como root; o SSH está instalado?)"
  passo "Atualizações automáticas"
  apt-config dump 2> /dev/null | grep -E 'Periodic::Unattended-Upgrade|Automatic-Reboot' || echo "não configuradas"
  passo "Permissão do .env (precisa ser 600)"
  if [ -f "$DEPLOY_DIR/.env" ]; then stat -c '%a %U %n' "$DEPLOY_DIR/.env"; else echo "sem .env ainda"; fi
  passo "Relógio"
  timedatectl 2> /dev/null | grep -E 'Time zone|synchronized' || date
}

case "${1:-}" in
  preparar) preparar "${2:-}" ;;
  fechar-ssh) fechar_ssh "${2:-}" ;;
  agendar) agendar "${2:-}" ;;
  conferir) conferir ;;
  *) uso ;;
esac
