#!/usr/bin/env bash
# Sécurise un serveur Ubuntu 24.04 neuf et installe Docker.
# À lancer en root, UNE fois, depuis une session SSH ouverte avec votre clé :
#   sudo bash setup-server.sh <nom_utilisateur_admin>
# Garde cette session ouverte jusqu'à avoir testé la connexion avec le nouvel utilisateur.
set -euo pipefail

USER_NAME="${1:-}"
[[ $EUID -eq 0 ]] || { echo "À lancer en root (sudo)."; exit 1; }
[[ -n "$USER_NAME" ]] || { echo "Usage : $0 <nom_utilisateur_admin>"; exit 1; }
[[ "$USER_NAME" != "root" ]] || { echo "Choisissez un autre nom que root."; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -y && apt-get upgrade -y
apt-get install -y ufw fail2ban unattended-upgrades ca-certificates curl

# 1. Utilisateur admin avec la clé SSH de la session courante
if ! id "$USER_NAME" &>/dev/null; then adduser --disabled-password --gecos "" "$USER_NAME"; fi
usermod -aG sudo "$USER_NAME"
echo "$USER_NAME ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$USER_NAME"; chmod 440 "/etc/sudoers.d/90-$USER_NAME"
install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" "/home/$USER_NAME/.ssh"
if [[ -s /root/.ssh/authorized_keys ]]; then
  cat /root/.ssh/authorized_keys >> "/home/$USER_NAME/.ssh/authorized_keys"
  sort -u -o "/home/$USER_NAME/.ssh/authorized_keys" "/home/$USER_NAME/.ssh/authorized_keys"
fi
chown "$USER_NAME:$USER_NAME" "/home/$USER_NAME/.ssh/authorized_keys" 2>/dev/null || true
chmod 600 "/home/$USER_NAME/.ssh/authorized_keys" 2>/dev/null || true

# 2. Durcissement SSH : seulement si une clé est bien installée (évite de se verrouiller dehors)
if [[ -s "/home/$USER_NAME/.ssh/authorized_keys" ]]; then
  cat > /etc/ssh/sshd_config.d/99-hardening.conf <<CONF
PasswordAuthentication no
PermitRootLogin no
KbdInteractiveAuthentication no
MaxAuthTries 3
CONF
  sshd -t && systemctl reload ssh
else
  echo "ATTENTION : aucune clé SSH trouvée, SSH par mot de passe laissé actif. Ajoutez une clé puis relancez."
fi

# 3. Pare-feu : SSH, HTTP, HTTPS uniquement
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

# 4. Anti-brute-force SSH et mises à jour de sécurité automatiques
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades

# 5. Docker (dépôt officiel)
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
usermod -aG docker "$USER_NAME"
systemctl enable --now docker

echo
echo "Terminé. Dans un NOUVEAU terminal, testez : ssh $USER_NAME@<IP_DU_SERVEUR>"
echo "Ne fermez cette session qu'une fois cette connexion validée."
